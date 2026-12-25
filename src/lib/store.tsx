"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { defaultGroups, freshSpace } from "./defaults";
import { UNSORTED, UNSURE, allLists, cleanSpace, autoPlace, findDuplicate, laneName, listById, mapAllLists, mapList, uid, type Banned, type Person, type Song, type Space } from "./model";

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
const LS = "wm.space.v1", ME = "wm.me", SYNCED = "wm.synced";

export function StoreProvider({ children }: { children: ReactNode }) {
  const [space, setSpace] = useState<Space>(freshSpace);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>("loading");
  const [meId, setMeId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const rev = useRef<number>(0);
  const joined = useRef(false);
  const flushRef = useRef<() => void>(() => {});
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
      // first time this device meets the shared library: bring along anything added here before sharing was on
      if (!joined.current) {
        joined.current = true;
        let synced = false;
        try {
          synced = !!localStorage.getItem(SYNCED);
          localStorage.setItem(SYNCED, "1");
        } catch {
          /* ignore */
        }
        const mine = spaceRef.current;
        if (!synced && (mine.songs.length || mine.people.length || mine.banned.length)) {
          const local = mine;
          rev.current = j.rev ?? 0;
          const join: Mutation = (s) => mergeLocal(s, local);
          const base = j.data ? migrate(j.data) : local;
          const next = j.data ? join(base) : base;
          spaceRef.current = next;
          setSpace(next);
          pending.current.push(j.data ? join : (x) => x);
          setTimeout(() => flushRef.current(), 50);
          return;
        }
      }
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
      if (local) {
        const m = migrate(JSON.parse(local));
        spaceRef.current = m; // so the first sync sees this device's songs
        setSpace(m);
      }
      const who = localStorage.getItem(ME);
      setMeId(who);
      // a returning device opens straight away on its last copy; the shared one follows in a moment
      if (local && who && localStorage.getItem(SYNCED)) setReady(true);
    } catch {
      /* private mode */
    }
    load().finally(() => setReady(true));
  }, [load]);

  // keep in step with the others: poll while the tab is visible
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && !pending.current.length && load(), 4000);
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

  flushRef.current = flush;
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
    return cleanSpace(f(s));
  } catch (e) {
    console.error("change skipped", e);
    return s;
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function migrate(raw: any): Space {
  return cleanSpace(upgrade(raw));
}

function upgrade(raw: any): Space {
  const base = freshSpace();
  if (!raw || typeof raw !== "object") return base;
  if (raw.v === 3) return { ...base, ...raw, groups: raw.groups ?? base.groups, settings: { ...base.settings, ...(raw.settings ?? {}) } } as Space;
  if (raw.v === 2) return withGroups({ ...base, ...raw, v: 3, settings: { ...base.settings, ...(raw.settings ?? {}) } } as Space);
  // v1 had one "item" per song with a single segment; turn it into a library + playlists
  const items: any[] = Array.isArray(raw.items) ? raw.items : [];
  const segs: any[] = Array.isArray(raw.segments) && raw.segments.length ? raw.segments : base.segments;
  return withGroups({
    ...base,
    title: raw.title ?? base.title,
    date: raw.date ?? base.date,
    venue: raw.venue ?? base.venue,
    people: (raw.people ?? []).map((p: any) => ({ id: p.id, name: p.name, tone: p.tone, tag: p.tag, joinedAt: p.joinedAt })),
    songs: items.map((i) => ({ id: i.id, track: i.track, lang: i.lang, energy: i.energy, addedBy: i.addedBy, addedAt: i.addedAt, votes: i.votes ?? {}, must: i.must, note: i.note, unsure: i.status === "maybe" || i.status === "proposed" || i.segment === "_review" })),
    segments: segs.map((g) => ({ ...g, songs: items.filter((i) => i.segment === g.id).map((i) => i.id) })),
    banned: raw.banned ?? [],
    activity: raw.activity ?? [],
  });
}

/** Add what this device had on its own (people, songs and where they were filed) into the shared library. */
function mergeLocal(remote: Space, local: Space): Space {
  let n: Space = {
    ...remote,
    people: [...remote.people, ...local.people.filter((p) => !remote.people.some((x) => x.id === p.id))],
    banned: [...remote.banned, ...local.banned.filter((b) => !remote.banned.some((x) => x.id === b.id))],
  };
  const localLists = allLists(local);
  for (const song of local.songs) {
    if (n.songs.some((x) => x.id === song.id) || findDuplicate(n, song.track)) continue;
    n = { ...n, songs: [...n.songs, song] };
    for (const l of localLists) if (l.songs.includes(song.id) && listById(n, l.id)) n = mapList(n, l.id, (xs) => [...xs, song.id]);
  }
  return n;
}

/** Older libraries had no Language/Genre/Decade boards: build them and sort every song in. */
function withGroups(s: Space): Space {
  let n: Space = { ...s, groups: defaultGroups() };
  for (const song of n.songs) for (const id of autoPlace(n, song)) n = mapList(n, id, (xs) => [...xs, song.id]);
  return n;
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
      update((s) => {
        let n: Space = { ...s, songs: s.songs.map((x) => (x.id === id ? { ...x, ...p } : x)) };
        // changing the language moves the song on the Languages board too
        if (p.lang)
          n = { ...n, groups: n.groups.map((b) => (b.kind !== "language" ? b : { ...b, cats: b.cats.map((c) => (!c.rule?.lang ? c : c.rule.lang === p.lang ? (c.songs.includes(id) ? c : { ...c, songs: [...c.songs, id] }) : { ...c, songs: c.songs.filter((x) => x !== id) })) })) };
        return n;
      }, activity, id);
    const insert = (xs: string[], id: string, before?: string) => {
      const rest = xs.filter((x) => x !== id);
      const at = before ? rest.indexOf(before) : -1;
      return at >= 0 ? [...rest.slice(0, at), id, ...rest.slice(at)] : [...rest, id];
    };
    /** Putting a song in a language category also changes its language. */
    const langOf = (s: Space, listId: string) => listById(s, listId)?.cat?.rule?.lang;
    const addTo = (id: string, list: string, before?: string) =>
      update((s) => {
        const n = mapList(s, list, (xs) => insert(xs, id, before));
        const l = langOf(s, list);
        return l ? { ...n, songs: n.songs.map((x) => (x.id === id ? { ...x, lang: l } : x)) } : n;
      });
    const removeFrom = (id: string, list: string) => update((s) => mapList(s, list, (xs) => xs.filter((x) => x !== id)));
    const del = (id: string) => {
      const song = space.songs.find((x) => x.id === id);
      if (!song) return;
      const where: [string, number][] = [];
      mapAllLists(space, (xs, lid) => (xs.includes(id) && where.push([lid, xs.indexOf(id)]), xs));
      update((s) => mapAllLists({ ...s, songs: s.songs.filter((x) => x.id !== id) }, (xs) => xs.filter((x) => x !== id)), `removed “${song.track.title}”`);
      toast(`Removed “${song.track.title}”`, {
        action: {
          label: "Undo",
          run: () =>
            update((s) =>
              mapAllLists({ ...s, songs: s.songs.some((x) => x.id === id) ? s.songs : [...s.songs, song] }, (xs, lid) => {
                const w = where.find(([g]) => g === lid);
                if (!w || xs.includes(id)) return xs;
                return [...xs.slice(0, w[1]), id, ...xs.slice(w[1])];
              }),
            ),
        },
      });
    };
    /**
     * Drop a song onto a lane, the way the boards and the review mode do it:
     * Unsorted takes it out of `from`; Not sure flags it; a list adds it
     * (and moves it out of `from` when it came from another list).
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
        (s) => {
          let n = mapList(s, to, (xs) => insert(xs, id, before));
          if (from && from !== to && from !== UNSORTED && from !== UNSURE) n = mapList(n, from, (xs) => xs.filter((x) => x !== id));
          const l = langOf(s, to);
          return { ...n, songs: n.songs.map((x) => (x.id !== id ? x : { ...x, unsure: from === UNSURE ? false : x.unsure, lang: l ?? x.lang })) };
        },
        from === to ? undefined : `put “${song.track.title}” in ${name(to)}`,
        id,
      );
    };
    const reorder = (list: string, ids: string[]) => update((s) => mapList(s, list, () => ids.filter((x) => s.songs.some((y) => y.id === x))));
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

/** The avoid list: artists and songs nobody wants to hear. */
export function useAvoid() {
  const { update, me, toast } = useStore();
  return useMemo(() => {
    const add = (b: Omit<Banned, "id" | "by" | "at">) => {
      const item: Banned = { ...b, id: uid(), by: me?.id ?? "someone", at: Date.now() };
      update((s) => ({ ...s, banned: [item, ...s.banned] }), `added ${b.kind === "artist" ? b.artist : `“${b.title ?? b.text}”`} to the avoid list`);
      toast(`${b.kind === "artist" ? b.artist : `“${b.title ?? b.text}”`} is on the avoid list`, { action: { label: "Undo", run: () => update((s) => ({ ...s, banned: s.banned.filter((x) => x.id !== item.id) })) } });
    };
    const patch = (id: string, p: Partial<Banned>) => update((s) => ({ ...s, banned: s.banned.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
    const remove = (id: string) => update((s) => ({ ...s, banned: s.banned.filter((x) => x.id !== id) }));
    return { add, patch, remove };
  }, [update, me, toast]);
}
