"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { freshSpace } from "./defaults";
import { UNSORTED, UNSURE, laneName, uid, type Person, type Song, type Space } from "./model";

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
            return { ...n, activity: [{ id: uid(), at: Date.now(), by, text: activity, songId: itemId }, ...n.activity].slice(0, 250) };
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

/* eslint-disable @typescript-eslint/no-explicit-any */
function migrate(raw: any): Space {
  const base = freshSpace();
  if (!raw || typeof raw !== "object") return base;
  if (raw.v === 2) return { ...base, ...raw, settings: { ...base.settings, ...(raw.settings ?? {}) } } as Space;
  // v1 had one "item" per song with a single segment; turn it into a library + playlists
  const items: any[] = Array.isArray(raw.items) ? raw.items : [];
  const segs: any[] = Array.isArray(raw.segments) && raw.segments.length ? raw.segments : base.segments;
  return {
    ...base,
    title: raw.title ?? base.title,
    date: raw.date ?? base.date,
    venue: raw.venue ?? base.venue,
    people: (raw.people ?? []).map((p: any) => ({ id: p.id, name: p.name, tone: p.tone, tag: p.tag, joinedAt: p.joinedAt })),
    songs: items.map((i) => ({ id: i.id, track: i.track, lang: i.lang, energy: i.energy, addedBy: i.addedBy, addedAt: i.addedAt, votes: i.votes ?? {}, must: i.must, note: i.note, unsure: i.status === "maybe" || i.status === "proposed" || i.segment === "_review" })),
    segments: segs.map((g) => ({ ...g, songs: items.filter((i) => i.segment === g.id).map((i) => i.id) })),
    banned: raw.banned ?? [],
    activity: raw.activity ?? [],
  };
}

export function useStore() {
  const c = useContext(C);
  if (!c) throw new Error("useStore outside StoreProvider");
  return c;
}

/** Every edit to the library, in one place. */
export function useActions() {
  const { update, me, toast, space } = useStore();
  return useMemo(() => {
    const name = (id: string) => laneName(space, id);
    const patch = (id: string, p: Partial<Song>, activity?: string) =>
      update((s) => ({ ...s, songs: s.songs.map((x) => (x.id === id ? { ...x, ...p } : x)) }), activity, id);
    const addTo = (id: string, seg: string, before?: string) =>
      update((s) => ({
        ...s,
        segments: s.segments.map((g) => {
          if (g.id !== seg) return g;
          const rest = g.songs.filter((x) => x !== id);
          const at = before ? rest.indexOf(before) : -1;
          return { ...g, songs: at >= 0 ? [...rest.slice(0, at), id, ...rest.slice(at)] : [...rest, id] };
        }),
      }));
    const removeFrom = (id: string, seg: string) =>
      update((s) => ({ ...s, segments: s.segments.map((g) => (g.id === seg ? { ...g, songs: g.songs.filter((x) => x !== id) } : g)) }));
    const del = (id: string) => {
      const song = space.songs.find((x) => x.id === id);
      if (!song) return;
      const where = space.segments.filter((g) => g.songs.includes(id)).map((g) => [g.id, g.songs.indexOf(id)] as const);
      update((s) => ({ ...s, songs: s.songs.filter((x) => x.id !== id), segments: s.segments.map((g) => ({ ...g, songs: g.songs.filter((x) => x !== id) })) }), `removed “${song.track.title}”`);
      toast(`Removed “${song.track.title}”`, {
        action: {
          label: "Undo",
          run: () =>
            update((s) => ({
              ...s,
              songs: s.songs.some((x) => x.id === id) ? s.songs : [...s.songs, song],
              segments: s.segments.map((g) => {
                const w = where.find(([gid]) => gid === g.id);
                if (!w || g.songs.includes(id)) return g;
                return { ...g, songs: [...g.songs.slice(0, w[1]), id, ...g.songs.slice(w[1])] };
              }),
            })),
        },
      });
    };
    /**
     * Drop a song onto a lane, the way the board and the review mode do it:
     * Unsorted takes it out of `from`; Not sure flags it; a section adds it
     * (and moves it out of `from` when it came from another section).
     */
    const drop = (id: string, to: string, from?: string, before?: string) => {
      const song = space.songs.find((x) => x.id === id);
      if (!song) return;
      if (to === UNSURE) return patch(id, { unsure: true }, `flagged “${song.track.title}” as not sure`);
      if (to === UNSORTED) {
        if (from && from !== UNSORTED && from !== UNSURE) removeFrom(id, from);
        return;
      }
      update(
        (s) => ({
          ...s,
          songs: from === UNSURE ? s.songs.map((x) => (x.id === id ? { ...x, unsure: false } : x)) : s.songs,
          segments: s.segments.map((g) => {
            if (g.id === to) {
              const rest = g.songs.filter((x) => x !== id);
              const at = before ? rest.indexOf(before) : -1;
              return { ...g, songs: at >= 0 ? [...rest.slice(0, at), id, ...rest.slice(at)] : [...rest, id] };
            }
            if (from && g.id === from && from !== to) return { ...g, songs: g.songs.filter((x) => x !== id) };
            return g;
          }),
        }),
        from === to ? undefined : `put “${song.track.title}” in ${name(to)}`,
        id,
      );
    };
    const reorder = (seg: string, ids: string[]) => update((s) => ({ ...s, segments: s.segments.map((g) => (g.id === seg ? { ...g, songs: ids.filter((x) => s.songs.some((y) => y.id === x)) } : g)) }));
    const vote = (id: string, v: 1 | -1 | 0) =>
      update((s) => ({
        ...s,
        songs: s.songs.map((x) => {
          if (x.id !== id || !me) return x;
          const votes = { ...x.votes };
          if (v === 0) delete votes[me.id];
          else votes[me.id] = v;
          return { ...x, votes };
        }),
      }));
    return { patch, addTo, removeFrom, del, drop, reorder, vote };
  }, [update, me, toast, space]);
}
