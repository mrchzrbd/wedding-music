import { appleIdFromUrl, cached, country, fail, itunesLookup, itunesSearch } from "@/lib/server";
import type { Track } from "@/lib/model";

const plain = (x: string) =>
  x.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// kids' covers, karaoke, lullaby and "tribute" versions bury the real song
const NOISE = /kidz bop|karaoke|lullaby|tribute|in the style of|made famous|cover version|instrumental version|8 ?bit|sped up|slowed|nightcore|piano version|music box/i;

/** One row per song: the same title by the same artist on another album is the same song for us. */
function tidy(tracks: Track[]) {
  const seen = new Set<string>();
  const out: Track[] = [];
  const later: Track[] = [];
  for (const t of tracks) {
    const k = plain(t.title) + "|" + plain(t.artist);
    if (seen.has(k)) continue;
    seen.add(k);
    (NOISE.test(`${t.title} ${t.artist} ${t.album ?? ""}`) ? later : out).push(t);
  }
  return [...out, ...later];
}

/** Apple Music catalogue search. Also accepts a pasted Apple Music song link. */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 200);
  const cc = country(sp.get("cc"));
  if (!q) return fail("q is required", 400);
  try {
    const id = appleIdFromUrl(q);
    const tracks = id ? await itunesLookup([id], cc) : tidy(await itunesSearch(q, cc, 40)).slice(0, 30);
    return cached({ tracks }, 3600 * 6);
  } catch (e) {
    return fail(String(e));
  }
}
