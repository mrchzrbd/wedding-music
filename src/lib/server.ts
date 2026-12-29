import { NextResponse } from "next/server";
import type { Track } from "./model";

export const UA = "WeddingMusic/0.1 (private planning tool)";

export function cached(data: unknown, seconds: number) {
  return NextResponse.json(data, {
    headers: { "Cache-Control": `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 4}` },
  });
}
export function fail(msg: string, status = 502) {
  return NextResponse.json({ error: msg }, { status });
}

export async function getJson<T>(url: string, revalidate: number, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { "User-Agent": UA, Accept: "application/json", ...(init?.headers ?? {}) },
    next: { revalidate },
    signal: init?.signal ?? AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json() as Promise<T>;
}

/* ---------- Apple Music catalogue through the public iTunes Search API (no key) ---------- */
export interface ITunes {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  releaseDate?: string;
  trackExplicitness?: string;
  artistId?: number;
  collectionId?: number;
}

export const art = (u?: string, px = 300) => u?.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, `/${px}x${px}bb.jpg`);

export function fromITunes(r: ITunes): Track | null {
  if (!r.trackId || !r.trackName || !r.artistName) return null;
  if (r.kind && r.kind !== "song") return null;
  return {
    key: `am:${r.trackId}`,
    appleId: String(r.trackId),
    title: r.trackName,
    artist: r.artistName,
    album: r.collectionName,
    artwork: art(r.artworkUrl100),
    preview: r.previewUrl,
    url: r.trackViewUrl?.replace("itunes.apple.com", "music.apple.com").replace(/&uo=\d+/, ""),
    durationMs: r.trackTimeMillis,
    genre: r.primaryGenreName,
    year: r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : undefined,
    explicit: r.trackExplicitness === "explicit",
    artistId: r.artistId ? String(r.artistId) : undefined,
    albumId: r.collectionId ? String(r.collectionId) : undefined,
  };
}

export const country = (v: string | null) => (v && /^[a-z]{2}$/.test(v) ? v : "fr");

export async function itunesSearch(term: string, cc: string, limit = 25) {
  const u = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}&country=${cc}`;
  const j = await getJson<{ results: ITunes[] }>(u, 3600 * 6);
  return j.results.map(fromITunes).filter(Boolean) as Track[];
}

export async function itunesLookup(ids: string[], cc: string) {
  if (!ids.length) return [];
  const u = `https://itunes.apple.com/lookup?id=${ids.join(",")}&entity=song&country=${cc}`;
  const j = await getJson<{ results: ITunes[] }>(u, 3600 * 24);
  return j.results.map(fromITunes).filter(Boolean) as Track[];
}

/** Song id from any Apple Music link: …/album/name/123?i=456 or …/song/name/456 */
export function appleIdFromUrl(s: string) {
  try {
    const u = new URL(s.trim());
    if (!/(music|itunes)\.apple\.com$/.test(u.hostname)) return null;
    const i = u.searchParams.get("i");
    if (i && /^\d+$/.test(i)) return i;
    const m = u.pathname.match(/\/song\/[^/]*\/?(\d+)$/) ?? u.pathname.match(/\/song\/(\d+)$/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
