"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { freshSpace } from "./defaults";
import { INBOX, REVIEW, uid, type Person, type Space } from "./model";

/**
 * One shared JSON document, synced through /api/space with a revision number.
 * Every change is a small function; if someone else saved first (409), we take
 * their version and replay our pending changes on top, so nobody's edit is lost.
 */
type Mutation = (s: Space) => Space;
export type SyncState = "local" | "loading" | "saved" | "saving" | "offline";
export interface Toast { id: string; text: string; tone?: "success" | "error"; action?: { label: string; run: () => void } }

interface Ctx {
  space: Space;
  ready: boolean;
  sync: SyncState;
  me: Person | undefined;
  setMe: (id: string | null) => void;
  update: (fn: Mutation, activity?: string, itemId?: string) => void;
  toasts: Toast[];
  toast: (text: string, opts?: Omit<Toast, "id" | "text">) => void;
  dismissToast: (id: string) => void;
  refresh: () => Promise<void>;
}

const C = createContext<Ctx | null>(null);
const LS = "wm.space.v1", ME = "wm.me";

export function StoreProvider({ children }: { children: ReactNode }) {
  const [space, setSpace] = useState<Space>(freshSpace);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>("loading");
  const [meId, setMeId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const rev = useRef<number>(0);
  const remote = useRef<boolean>(false);
  const pending = useRef<Mutation[]>([]);
  const flushing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spaceRef = useRef(space);
  spaceRef.current = space;

  const toast = useCallback((text: string, opts?: Omit<Toast, "id" | "text">) => {
    const id = uid();
    setToasts((t) => [...t.slice(-2), { id, text, ...opts }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts?.action ? 6500 : 3800);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/space", { cache: "no-store" });
      if (r.status === 501) {
        remote.current = false;
        setSync("local");
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { data: Space | null; rev: number };
      remote.current = true;
      if (pending.current.length) return; // our own edits are on their way
      if (j.data && j.rev !== rev.current) {
        rev.current = j.rev;
        setSpace(migrate(j.data));
      } else if (!j.data) rev.current = 0;
      setSync("saved");
    } catch {
      setSync(remote.current ? "offline" : "local");
    }
  }, []);

  // first load: local copy straight away, then the shared one
  useEffect(() => {
    try {
      const local = localStorage.getItem(LS);
      if (local) setSpace(migrate(JSON.parse(local)));
      setMeId(localStorage.getItem(ME));
    } catch {
      /* private mode */
    }
    load().finally(() => setReady(true));
  }, [load]);

  // keep in step with the others: poll while the tab is visible
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && !pending.current.length && load(), 8000);
    const v = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", v);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", v);
    };
  }, [load]);

  useEffect(() => {
    try {
      localStorage.setItem(LS, JSON.stringify(space));
    } catch {
      /* full */
    }
  }, [space]);

  const flush = useCallback(async () => {
    if (flushing.current || !remote.current || !pending.current.length) return;
    flushing.current = true;
    setSync("saving");
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const sent = pending.current.length;
        const r = await fetch("/api/space", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ data: spaceRef.current, baseRev: rev.current || null }),
        });
        if (r.ok) {
          rev.current = ((await r.json()) as { rev: number }).rev;
          pending.current = pending.current.slice(sent);
          if (!pending.current.length) break;
          continue;
        }
        if (r.status === 409) {
          const j = (await r.json()) as { data: Space | null; rev: number };
          rev.current = j.rev;
          const base = j.data ? migrate(j.data) : freshSpace();
          const next = pending.current.reduce((s, f) => safe(f, s), base);
          spaceRef.current = next;
          setSpace(next);
          continue;
        }
        throw new Error(String(r.status));
      }
      setSync(pending.current.length ? "offline" : "saved");
    } catch {
      setSync("offline");
    } finally {
      flushing.current = false;
      if (pending.current.length) timer.current = setTimeout(flush, 4000);
    }
  }, []);

  const meRef = useRef<string | null>(null);
  meRef.current = meId;

  const update = useCallback(
    (fn: Mutation, activity?: string, itemId?: string) => {
      const by = meRef.current ?? "someone";
      const full: Mutation = activity
        ? (s) => {
            const n = fn(s);
            return { ...n, activity: [{ id: uid(), at: Date.now(), by, text: activity, itemId }, ...n.activity].slice(0, 250) };
          }
        : fn;
      const next = safe(full, spaceRef.current);
      spaceRef.current = next;
      setSpace(next);
      if (!remote.current) return;
      pending.current.push(full);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 350);
    },
    [flush],
  );

  const setMe = useCallback((id: string | null) => {
    setMeId(id);
    try {
      if (id) localStorage.setItem(ME, id);
      else localStorage.removeItem(ME);
    } catch {
      /* ignore */
    }
  }, []);

  const me = space.people.find((p) => p.id === meId);
  const value = useMemo(
    () => ({ space, ready, sync, me, setMe, update, toasts, toast, dismissToast, refresh: load }),
    [space, ready, sync, me, setMe, update, toasts, toast, dismissToast, load],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

function safe(f: Mutation, s: Space) {
  try {
    return f(s);
  } catch (e) {
    console.error("change skipped", e);
    return s;
  }
}

function migrate(s: Partial<Space>): Space {
  const base = freshSpace();
  const m = { ...base, ...s, settings: { ...base.settings, ...(s.settings ?? {}) } } as Space;
  const ids = new Set([INBOX, REVIEW, ...m.segments.map((x) => x.id)]);
  // "maybe" became its own column; songs from a removed section go back to Unsorted
  m.items = m.items.map((i) => (i.status === "maybe" ? { ...i, status: "in", segment: REVIEW } : ids.has(i.segment) ? i : { ...i, segment: INBOX }));
  return m;
}

export function useStore() {
  const c = useContext(C);
  if (!c) throw new Error("useStore outside StoreProvider");
  return c;
}

/** Common edits, so pages stay short. */
export function useActions() {
  const { update, me } = useStore();
  return useMemo(
    () => ({
      patchItem: (id: string, patch: Partial<import("./model").Item>, activity?: string) =>
        update((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }), activity, id),
      vote: (id: string, v: 1 | -1 | 0) =>
        update((s) => ({
          ...s,
          items: s.items.map((i) => {
            if (i.id !== id || !me) return i;
            const votes = { ...i.votes };
            if (v === 0) delete votes[me.id];
            else votes[me.id] = v;
            return { ...i, votes };
          }),
        })),
      removeItem: (id: string, title: string) => update((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }), `removed “${title}”`),
    }),
    [update, me],
  );
}
