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

export interface Banned { id: string; text: string; by: string }
export interface Activity { id: string; at: number; by: string; text: string; songId?: string }

export interface Space {
  v: 2;
  title: string;
  date: string;
  venue: string;
  people: Person[];
  songs: Song[];
  segments: Segment[];
  banned: Banned[];
  activity: Activity[];
  settings: { country: string };
}

/* ------------------------------------------------------------------ */
/*  Lanes: the two working buckets, then the sections                  */
/* ------------------------------------------------------------------ */
export const UNSORTED = "unsorted";
export const UNSURE = "unsure";
export type LaneKind = "unsorted" | "unsure" | "section";
export interface Lane { id: string; name: string; icon: string; kind: LaneKind; hint: string; seg?: Segment }

export function lanes(space: Space): Lane[] {
  return [
    { id: UNSORTED, name: "Unsorted", icon: "inbox", kind: "unsorted", hint: "Songs that aren't in any section yet" },
    { id: UNSURE, name: "Not sure", icon: "alert", kind: "unsure", hint: "Every song flagged “not sure”, wherever it is" },
    ...space.segments.map((s) => ({ id: s.id, name: s.name, icon: s.icon, kind: "section" as const, hint: s.mood, seg: s })),
  ];
}

export function laneSongs(space: Space, laneId: string): Song[] {
  if (laneId === UNSORTED) {
    const placed = new Set(space.segments.flatMap((s) => s.songs));
    return space.songs.filter((s) => !placed.has(s.id)).sort((a, b) => b.addedAt - a.addedAt);
  }
  if (laneId === UNSURE) return space.songs.filter((s) => s.unsure).sort((a, b) => b.addedAt - a.addedAt);
  const seg = space.segments.find((s) => s.id === laneId);
  if (!seg) return [];
  const by = new Map(space.songs.map((s) => [s.id, s]));
  return seg.songs.map((id) => by.get(id)).filter(Boolean) as Song[];
}

export const laneName = (space: Space, id: string) =>
  id === UNSORTED ? "Unsorted" : id === UNSURE ? "Not sure" : (space.segments.find((s) => s.id === id)?.name ?? id);

export const sectionsOf = (space: Space, songId: string) => space.segments.filter((s) => s.songs.includes(songId));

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

export function bannedMatch(space: Space, t: Track) {
  const hay = norm(`${t.title} ${t.artist}`);
  return space.banned.find((b) => {
    const n = norm(b.text);
    return n.length > 2 && hay.includes(n);
  });
}

export function clockAdd(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (((h * 60 + m + Math.round(minutes)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
