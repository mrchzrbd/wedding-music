/* The whole shared library is one JSON document (a "space"). */

export type Lang = "lb" | "am" | "fr" | "en" | "other";
export type Tone = "sage" | "clay" | "ochre" | "ink" | "plum" | "sky";

export const LANGS: { id: Lang; label: string; short: string; color: string }[] = [
  { id: "lb", label: "Lebanese & Arabic", short: "Lebanese", color: "#c2643c" },
  { id: "am", label: "Armenian", short: "Armenian", color: "#b7862c" },
  { id: "fr", label: "French", short: "French", color: "#4f86a3" },
  { id: "en", label: "English", short: "English", color: "#758a52" },
  { id: "other", label: "Other", short: "Other", color: "#8a7f9a" },
];
export const LANG = Object.fromEntries(LANGS.map((l) => [l.id, l])) as Record<Lang, (typeof LANGS)[number]>;
export const ENERGY = ["", "Background", "Easy", "Groove", "Dance", "Peak"] as const;

/** A song as found in Apple Music (or Deezer, until it is matched to Apple Music). */
export interface Track {
  key: string; // "am:<appleId>" or "dz:<deezerId>"
  appleId?: string;
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  preview?: string;
  url?: string;
  durationMs?: number;
  genre?: string;
  year?: number;
  explicit?: boolean;
  artistId?: string; // Apple Music artist, for the artist page
  albumId?: string; // Apple Music album
}

/** A song in the library. It can sit in any number of sections. */
export interface Song {
  id: string;
  track: Track;
  lang: Lang;
  energy: number; // 1..5
  addedBy: string;
  addedAt: number;
  votes: Record<string, 1 | -1>;
  unsure?: boolean; // the "not sure" flag
  must?: boolean;
  note?: string;
}

/** A section is a playlist: an ordered list of song ids. */
export interface Segment {
  id: string;
  name: string;
  icon: string;
  mood: string;
  start: string; // only shown on the DJ sheet
  minutes: number; // how long the moment lasts, for the fill bar
  energy: [number, number];
  songs: string[];
}

export interface Person {
  id: string;
  name: string;
  tone: Tone;
  tag?: string;
  joinedAt: number;
}

/** The avoid list: an artist (matches any of their songs) or one song. */
export interface Banned {
  id: string;
  text: string; // what was typed, or "Title – Artist"
  by: string;
  kind?: "artist" | "song";
  artist?: string;
  title?: string;
  artwork?: string;
  reason?: string;
  at?: number;
}

/** A category on a board other than Moments (a language, a genre, a decade, anything). */
export interface Rule { lang?: Lang; genres?: string[]; from?: number; to?: number }
export interface Cat { id: string; name: string; icon: string; color: string; songs: string[]; rule?: Rule; note?: string }
export type BoardKind = "moments" | "language" | "genre" | "decade" | "custom";
export interface Group { id: string; name: string; icon: string; kind: BoardKind; auto: boolean; cats: Cat[] }
export interface Activity { id: string; at: number; by: string; text: string; songId?: string }

export interface Space {
  v: 3;
  title: string;
  date: string;
  venue: string;
  people: Person[];
  songs: Song[];
  segments: Segment[]; // the Moments board
  groups: Group[]; // every other board
  banned: Banned[];
  activity: Activity[];
  settings: { country: string; momentsName?: string; targets?: Partial<Record<Lang, number>> };
}

/* ------------------------------------------------------------------ */
/*  Boards and lists                                                   */
/*  A "list" is a column on a board: a moment, a language, a genre…    */
/* ------------------------------------------------------------------ */
export const MOMENTS = "moments";
export const UNSORTED = "unsorted";
export const UNSURE = "unsure";

export interface List { id: string; name: string; icon: string; color?: string; songs: string[]; board: string; seg?: Segment; cat?: Cat }
export interface BoardInfo { id: string; name: string; icon: string; kind: BoardKind; auto: boolean; lists: List[] }

export function boards(space: Space): BoardInfo[] {
  return [
    { id: MOMENTS, name: space.settings.momentsName || "Moments", icon: "clock", kind: "moments", auto: false, lists: space.segments.map((g) => ({ id: g.id, name: g.name, icon: g.icon, songs: g.songs, board: MOMENTS, seg: g })) },
    ...space.groups.map((b) => ({ id: b.id, name: b.name, icon: b.icon, kind: b.kind, auto: b.auto, lists: b.cats.map((c) => ({ id: c.id, name: c.name, icon: c.icon, color: c.color, songs: c.songs, board: b.id, cat: c })) })),
  ];
}
export const boardById = (space: Space, id: string) => boards(space).find((b) => b.id === id) ?? boards(space)[0];
export const allLists = (space: Space) => boards(space).flatMap((b) => b.lists);
export const listById = (space: Space, id: string) => allLists(space).find((l) => l.id === id);
export const boardOfList = (space: Space, id: string) => listById(space, id)?.board ?? MOMENTS;

/** Change one list (a moment or a category), wherever it lives. */
export function mapList(s: Space, id: string, f: (songs: string[]) => string[]): Space {
  if (s.segments.some((g) => g.id === id)) return { ...s, segments: s.segments.map((g) => (g.id === id ? { ...g, songs: f(g.songs) } : g)) };
  return { ...s, groups: s.groups.map((b) => (b.cats.some((c) => c.id === id) ? { ...b, cats: b.cats.map((c) => (c.id === id ? { ...c, songs: f(c.songs) } : c)) } : b)) };
}
export function mapAllLists(s: Space, f: (songs: string[], id: string) => string[]): Space {
  return { ...s, segments: s.segments.map((g) => ({ ...g, songs: f(g.songs, g.id) })), groups: s.groups.map((b) => ({ ...b, cats: b.cats.map((c) => ({ ...c, songs: f(c.songs, c.id) })) })) };
}

export type LaneKind = "unsorted" | "unsure" | "section";
export interface Lane { id: string; name: string; icon: string; kind: LaneKind; hint: string; board: string; seg?: Segment; cat?: Cat; color?: string }

export function lanes(space: Space, boardId: string = MOMENTS): Lane[] {
  const b = boardById(space, boardId);
  const noun = b.kind === "moments" ? "a moment" : b.kind === "language" ? "a language" : b.kind === "genre" ? "a genre" : b.kind === "decade" ? "a decade" : `a ${b.name.toLowerCase()} category`;
  return [
    { id: UNSORTED, name: "Unsorted", icon: "inbox", kind: "unsorted", hint: `Songs without ${noun} yet`, board: b.id },
    // "not sure" is about the song, not how it's sorted, so it lives on Moments only
    ...(b.kind === "moments" ? [{ id: UNSURE, name: "Not sure", icon: "alert", kind: "unsure" as const, hint: "Every song flagged “not sure”, wherever it is", board: b.id }] : []),
    ...b.lists.map((l) => ({ id: l.id, name: l.name, icon: l.icon, kind: "section" as const, hint: l.seg?.mood ?? l.cat?.note ?? "", board: b.id, seg: l.seg, cat: l.cat, color: l.color })),
  ];
}

export function laneSongs(space: Space, laneId: string, boardId: string = MOMENTS): Song[] {
  if (laneId === UNSORTED) {
    const b = boardById(space, boardId);
    const placed = new Set(b.lists.flatMap((l) => l.songs));
    // on Moments, a "not sure" song with no moment already sits in Not sure: don't show it twice
    return space.songs.filter((s) => !placed.has(s.id) && !(b.kind === "moments" && s.unsure)).sort((a, b) => b.addedAt - a.addedAt);
  }
  if (laneId === UNSURE) return space.songs.filter((s) => s.unsure).sort((a, b) => b.addedAt - a.addedAt);
  const l = listById(space, laneId);
  if (!l) return [];
  const by = new Map(space.songs.map((s) => [s.id, s]));
  return l.songs.map((id) => by.get(id)).filter(Boolean) as Song[];
}

export const laneName = (space: Space, id: string) => (id === UNSORTED ? "Unsorted" : id === UNSURE ? "Not sure" : (listById(space, id)?.name ?? id));

export const sectionsOf = (space: Space, songId: string) => space.segments.filter((s) => s.songs.includes(songId));
/** Categories on the other boards (language, genre, decade, custom). */
export const tagsOf = (space: Space, songId: string) => space.groups.flatMap((b) => b.cats.filter((c) => c.songs.includes(songId)).map((c) => ({ ...c, board: b.name, kind: b.kind })));

/** Which categories a new song belongs in, by each auto board's rules. */
export function autoPlace(space: Space, song: Pick<Song, "track" | "lang">, skipBoard?: string): string[] {
  const out: string[] = [];
  for (const b of space.groups) {
    if (!b.auto || b.id === skipBoard) continue;
    const hit = b.cats.find((c) => ruleMatch(c.rule, song));
    if (hit) out.push(hit.id);
  }
  return out;
}
export function ruleMatch(r: Rule | undefined, song: Pick<Song, "track" | "lang">) {
  if (!r) return false;
  if (r.lang) return song.lang === r.lang;
  if (r.genres?.length) {
    const g = (song.track.genre ?? "").toLowerCase();
    return !!g && r.genres.some((x) => x.trim() && g.includes(x.trim().toLowerCase()));
  }
  if (r.from || r.to) {
    const y = song.track.year;
    return !!y && y >= (r.from ?? 0) && y <= (r.to ?? 9999);
  }
  return false;
}

/* ------------------------------------------------------------------ */
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const TONES: Tone[] = ["sage", "clay", "ochre", "sky", "plum", "ink"];
export const TONE_BG: Record<Tone, string> = { sage: "#5d6e41", clay: "#c2643c", ochre: "#b7862c", sky: "#4f86a3", plum: "#8a5480", ink: "#1e2219" };

const AVG_MS = 3.6 * 60_000;
export const songMs = (s: Song) => s.track.durationMs || AVG_MS;
export const totalMs = (xs: Song[]) => xs.reduce((a, s) => a + songMs(s), 0);

export function fmtDur(ms: number) {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return `${h} h ${String(m).padStart(2, "0")}`;
  return `${m}:${String(r).padStart(2, "0")}`;
}
export function fmtMin(min: number) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
}

export const score = (s: Song) => Object.values(s.votes).reduce<number>((a, b) => a + b, 0);

export function langMix(xs: Song[]) {
  const m = Object.fromEntries(LANGS.map((l) => [l.id, 0])) as Record<Lang, number>;
  xs.forEach((s) => (m[s.lang] += songMs(s)));
  return m;
}

/** Normalised text for duplicate and do-not-play checks. */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\(.*?\)|\[.*?\]/g, "")
    .replace(/ - .*(remaster|version|edit|live|mix).*$/i, "")
    .replace(/feat\..*$/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const dupKey = (t: Track) => norm(t.title) + "|" + norm(t.artist).split(" ")[0];
export const findDuplicate = (space: Space, t: Track) => space.songs.find((s) => s.track.key === t.key || dupKey(s.track) === dupKey(t));

/** Is this song on the avoid list? Artists match any of their songs. */
export function bannedMatch(space: Space, t: Pick<Track, "title" | "artist">) {
  const artist = norm(t.artist), title = norm(t.title), hay = `${title} ${artist}`;
  return space.banned.find((b) => {
    if (b.kind === "artist") {
      const a = norm(b.artist ?? b.text);
      return a.length > 1 && (artist === a || artist.split(/ (?:and|feat|x|et) /).some((p) => p.trim() === a) || artist.startsWith(a + " "));
    }
    if (b.kind === "song" && b.title) return title === norm(b.title) && (!b.artist || artist.includes(norm(b.artist).split(" ")[0]));
    const n = norm(b.text);
    return n.length > 2 && hay.includes(n);
  });
}

export function clockAdd(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (((h * 60 + m + Math.round(minutes)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * Keeps the library tidy whatever happened on the way (double taps, two phones adding the same
 * song at once, old copies merged in): one copy per song, no song twice in a list, no list
 * pointing at a song that's gone. Copies are merged, never lost: votes, flags and notes add up
 * and the merged song stays in every list either copy was in.
 */
export function cleanSpace(space: Space): Space {
  const keep = new Map<string, Song>(); // dedupe key -> kept song
  const alias = new Map<string, string>(); // dropped id -> kept id
  const songs: Song[] = [];
  const near = (a: Track, b: Track) => !a.durationMs || !b.durationMs || Math.abs(a.durationMs - b.durationMs) < 6000;
  for (const s of space.songs) {
    if (!s?.id || !s.track) continue;
    const k1 = "k:" + s.track.key;
    const k2 = "t:" + dupKey(s.track);
    const hit = keep.get(k1) ?? (keep.get(k2) && near(keep.get(k2)!.track, s.track) ? keep.get(k2) : undefined);
    if (hit && hit.id !== s.id) {
      alias.set(s.id, hit.id);
      const merged: Song = {
        ...hit,
        votes: { ...s.votes, ...hit.votes },
        unsure: hit.unsure || s.unsure || undefined,
        must: hit.must || s.must || undefined,
        note: [hit.note, s.note].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" · ") || undefined,
        addedAt: Math.min(hit.addedAt, s.addedAt),
      };
      songs[songs.indexOf(hit)] = merged;
      keep.set(k1, merged).set("k:" + hit.track.key, merged).set("t:" + dupKey(hit.track), merged);
      continue;
    }
    if (alias.has(s.id) || songs.some((x) => x.id === s.id)) continue; // same id twice
    songs.push(s);
    keep.set(k1, s);
    if (!keep.has(k2)) keep.set(k2, s);
  }
  const ids = new Set(songs.map((s) => s.id));
  const fix = (xs: string[]) => {
    const out: string[] = [];
    for (const raw of xs ?? []) {
      const id = alias.get(raw) ?? raw;
      if (ids.has(id) && !out.includes(id)) out.push(id);
    }
    return out;
  };
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
  let changed = songs.length !== space.songs.length;
  const segments = space.segments.map((g) => {
    const f = fix(g.songs);
    if (same(f, g.songs ?? [])) return g;
    changed = true;
    return { ...g, songs: f };
  });
  const groups = space.groups.map((b) => {
    let touched = false;
    const cats = b.cats.map((c) => {
      const f = fix(c.songs);
      if (same(f, c.songs ?? [])) return c;
      touched = true;
      return { ...c, songs: f };
    });
    if (!touched) return b;
    changed = true;
    return { ...b, cats };
  });
  return changed ? { ...space, songs, segments, groups } : space;
}
