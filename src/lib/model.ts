/* The whole shared plan is one JSON document (a "space"). */

export type Lang = "lb" | "am" | "fr" | "en" | "other";
export type Status = "in" | "maybe" | "proposed";
export type Role = "owner" | "editor" | "guest";
export type Tone = "sage" | "clay" | "ochre" | "ink" | "plum" | "sky";

export const LANGS: { id: Lang; label: string; short: string; color: string }[] = [
  { id: "lb", label: "Lebanese & Arabic", short: "Lebanese", color: "#c2643c" },
  { id: "am", label: "Armenian", short: "Armenian", color: "#b7862c" },
  { id: "fr", label: "French", short: "French", color: "#4f86a3" },
  { id: "en", label: "English", short: "English", color: "#758a52" },
  { id: "other", label: "Other", short: "Other", color: "#8a7f9a" },
];
export const LANG = Object.fromEntries(LANGS.map((l) => [l.id, l])) as Record<Lang, (typeof LANGS)[number]>;

export const STATUS: Record<Status, { label: string; hint: string }> = {
  in: { label: "In the set", hint: "Agreed, the DJ gets it" },
  maybe: { label: "Maybe", hint: "Still deciding" },
  proposed: { label: "Proposed", hint: "Waiting for a yes from the team" },
};

/** Two working buckets that sit before the real sections. */
export const INBOX = "_inbox";
export const REVIEW = "_review";
export interface Lane { id: string; name: string; icon: string; kind: "inbox" | "review" | "section"; hint: string; seg?: Segment }
export function lanes(space: Space): Lane[] {
  return [
    { id: INBOX, name: "Unsorted", icon: "inbox", kind: "inbox", hint: "New songs land here until someone gives them a section" },
    { id: REVIEW, name: "Not sure", icon: "alert", kind: "review", hint: "Songs to listen to again and decide on" },
    ...space.segments.map((s) => ({ id: s.id, name: s.name, icon: s.icon, kind: "section" as const, hint: s.mood, seg: s })),
  ];
}
export const laneName = (space: Space, id: string) => (id === INBOX ? "Unsorted" : id === REVIEW ? "Not sure" : space.segments.find((s) => s.id === id)?.name ?? "Unsorted");

export const ENERGY = ["", "Background", "Easy", "Groove", "Dance", "Peak"] as const;

/** A song as found in Apple Music (or Deezer, until it is matched to Apple Music). */
export interface Track {
  key: string; // "am:<appleId>" or "dz:<deezerId>"
  appleId?: string;
  title: string;
  artist: string;
  album?: string;
  artwork?: string; // ~300px
  preview?: string; // 30 s clip
  url?: string; // open in Apple Music
  durationMs?: number;
  genre?: string;
  year?: number;
  explicit?: boolean;
}

export interface Item {
  id: string;
  track: Track;
  segment: string;
  status: Status;
  lang: Lang;
  energy: number; // 1..5
  addedBy: string;
  addedAt: number;
  votes: Record<string, 1 | -1>;
  note?: string; // for the DJ: "start at 0:45", "fade at the chorus"
  must?: boolean; // must-play
}

export interface Segment {
  id: string;
  name: string;
  start: string; // "20:15"
  minutes: number; // how long the moment lasts
  energy: [number, number];
  mood: string;
  icon: string; // an Icon name
}

export interface Person {
  id: string;
  name: string;
  role: Role;
  tone: Tone;
  tag?: string; // "Maid of honor", "Bride"…
  joinedAt: number;
}

export interface Banned {
  id: string;
  text: string; // a song or an artist
  reason?: string;
  by: string;
}

export interface Activity {
  id: string;
  at: number;
  by: string;
  text: string;
  itemId?: string;
}

export interface Space {
  v: 1;
  title: string;
  date: string; // wedding day, YYYY-MM-DD
  venue: string;
  people: Person[];
  segments: Segment[];
  items: Item[];
  banned: Banned[];
  activity: Activity[];
  settings: { newRole: Role; country: string };
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const TONES: Tone[] = ["sage", "clay", "ochre", "sky", "plum", "ink"];
export const TONE_BG: Record<Tone, string> = {
  sage: "#5d6e41",
  clay: "#c2643c",
  ochre: "#b7862c",
  sky: "#4f86a3",
  plum: "#8a5480",
  ink: "#1e2219",
};

/* ------------------------------------------------------------------ */
/*  Derived numbers                                                    */
/* ------------------------------------------------------------------ */
const AVG_MS = 3.6 * 60_000;
export const itemMs = (i: Item) => i.track.durationMs || AVG_MS;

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

export function score(i: Item) {
  return Object.values(i.votes).reduce<number>((a, b) => a + b, 0);
}

export function segmentStats(space: Space, segId: string) {
  const seg = space.segments.find((s) => s.id === segId);
  const items = space.items.filter((i) => i.segment === segId);
  const inSet = items.filter((i) => i.status === "in");
  const ms = inSet.reduce((a, i) => a + itemMs(i), 0);
  const target = (seg?.minutes ?? 0) * 60_000;
  const langs = Object.fromEntries(LANGS.map((l) => [l.id, 0])) as Record<Lang, number>;
  inSet.forEach((i) => (langs[i.lang] += itemMs(i)));
  return {
    items,
    inSet,
    maybe: items.filter((i) => i.status === "maybe").length,
    proposed: items.filter((i) => i.status === "proposed").length,
    ms,
    target,
    fill: target ? Math.min(1, ms / target) : 0,
    over: target ? ms - target : 0,
    langs,
  };
}

export function ordered(space: Space, segId: string) {
  return space.items.filter((i) => i.segment === segId);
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

export function findDuplicate(space: Space, t: Track) {
  const k = norm(t.title) + "|" + norm(t.artist).split(" ")[0];
  return space.items.find((i) => i.track.key === t.key || norm(i.track.title) + "|" + norm(i.track.artist).split(" ")[0] === k);
}

export function bannedMatch(space: Space, t: Track) {
  const hay = norm(`${t.title} ${t.artist}`);
  return space.banned.find((b) => {
    const n = norm(b.text);
    return n.length > 2 && (hay.includes(n) || n.includes(norm(t.title)) && norm(t.title).length > 3);
  });
}

/** Add minutes to "HH:MM", wrapping past midnight. */
export function clockAdd(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = (((h * 60 + m + Math.round(minutes)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function can(p: Person | undefined, what: "edit" | "admin") {
  if (!p) return false;
  if (what === "admin") return p.role === "owner";
  return p.role !== "guest";
}
