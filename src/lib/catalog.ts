/**
 * The music catalogue, server side. No keys needed:
 *  - Apple Music (iTunes Search/Lookup API + Apple's chart feeds): songs, artists with every song
 *    and album, albums, charts by country.
 *  - Deezer's public API: artist photos, similar artists, and millions of playlists.
 *  - Any playlist link pasted from Spotify, Apple Music or Deezer.
 */
import type { Track } from "./model";
import { art, fromITunes, getJson, type ITunes } from "./server";

const IT = "https://itunes.apple.com";
const DZ = "https://api.deezer.com";
const HOUR = 3600;

export interface Artist { id: string; name: string; genre?: string; picture?: string; source: "am" | "dz"; because?: string }
export interface Collection { id: string; kind: "album" | "playlist"; title: string; by?: string; byId?: string; cover?: string; count?: number; year?: number; source: "am" | "dz" | "sp" | "link"; url?: string }

const plain = (x = "") =>
  x.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/* ---------------- Apple Music ---------------- */
interface ITAll extends ITunes {
  artistId?: number;
  collectionId?: number;
  collectionType?: string;
  collectionViewUrl?: string;
  artistLinkUrl?: string;
  trackCount?: number;
}

async function it(path: string, ttl = HOUR * 6) {
  const j = await getJson<{ results: ITAll[] }>(`${IT}${path}`, ttl);
  return j.results ?? [];
}

const album = (r: ITAll): Collection => ({
  id: String(r.collectionId),
  kind: "album",
  title: r.collectionName ?? "",
  by: r.artistName,
  byId: r.artistId ? String(r.artistId) : undefined,
  cover: art(r.artworkUrl100, 600),
  count: r.trackCount,
  year: r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : undefined,
  source: "am",
  url: r.collectionViewUrl?.replace("itunes.apple.com", "music.apple.com").replace(/[?&]uo=\d+/, ""),
});

/** The same song on a single, an album and a deluxe edition is one song. */
export function oneOfEach(tracks: Track[]) {
  const seen = new Set<string>();
  const NOISE = /kidz bop|karaoke|lullaby|tribute|in the style of|made famous|8 ?bit|sped up|slowed|nightcore|music box/i;
  const keep: Track[] = [], later: Track[] = [];
  for (const t of tracks) {
    const k = plain(t.title) + "|" + plain(t.artist);
    if (seen.has(k)) continue;
    seen.add(k);
    (NOISE.test(`${t.title} ${t.artist} ${t.album ?? ""}`) ? later : keep).push(t);
  }
  return [...keep, ...later];
}

/** Albums: one per title (clean and explicit versions, deluxe re-releases…), newest first. */
function oneAlbumEach(list: Collection[]) {
  const seen = new Set<string>();
  return list
    .filter((a) => {
      const k = plain(a.title.replace(/\b(deluxe|expanded|edition|version|remaster(ed)?|anniversary)\b.*$/i, ""));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

export async function searchAll(q: string, cc: string) {
  const term = encodeURIComponent(q);
  const [songs, artists, albums, playlists] = await Promise.all([
    it(`/search?term=${term}&media=music&entity=song&limit=50&country=${cc}`).then((r) => oneOfEach(r.map(fromITunes).filter(Boolean) as Track[]).slice(0, 40)).catch(() => []),
    it(`/search?term=${term}&media=music&entity=musicArtist&limit=8&country=${cc}`).catch(() => [] as ITAll[]),
    it(`/search?term=${term}&media=music&entity=album&limit=24&country=${cc}`).then((r) => oneAlbumEach(r.map(album)).slice(0, 16)).catch(() => []),
    dzPlaylists(q, 30).catch(() => [] as Collection[]),
  ]);
  const people: Artist[] = await Promise.all(
    artists
      .filter((a) => a.artistId && a.artistName)
      .slice(0, 8)
      .map(async (a) => ({ id: String(a.artistId), name: a.artistName!, genre: a.primaryGenreName, picture: await photo(a.artistName!), source: "am" as const })),
  );
  return { songs, artists: people, albums, playlists };
}

/** An artist's page: popular songs, then every song and every album on Apple Music. */
export async function artistPage(id: string, cc: string) {
  const [songsRaw, albumsRaw] = await Promise.all([
    it(`/lookup?id=${id}&entity=song&limit=200&country=${cc}&sort=recent`, HOUR * 12),
    it(`/lookup?id=${id}&entity=album&limit=200&country=${cc}`, HOUR * 12),
  ]);
  const head = songsRaw.find((r) => r.wrapperType === "artist") ?? albumsRaw.find((r) => r.wrapperType === "artist");
  const name = head?.artistName ?? songsRaw.find((r) => r.artistName)?.artistName ?? "";
  // Apple's artist lookup only lists some songs: open every album and single too, so nothing is missing
  const albumIds = [...new Set(albumsRaw.filter((r) => r.wrapperType === "collection" && r.collectionId).map((r) => String(r.collectionId)))].slice(0, 120);
  const chunks: string[][] = [];
  for (let i = 0; i < albumIds.length; i += 20) chunks.push(albumIds.slice(i, i + 20));
  const fromAlbums = (await Promise.all(chunks.map((c) => it(`/lookup?id=${c.join(",")}&entity=song&limit=200&country=${cc}`, HOUR * 24).catch(() => [] as ITAll[])))).flat();
  const all = oneOfEach(([...songsRaw, ...fromAlbums].map(fromITunes).filter(Boolean) as Track[]).filter((t) => (t.artistId === id || !t.artistId || plain(t.artist).includes(plain(name))) && !/\[mixed\]|\(mixed\)|\bmixed\b.*\/| \/ .* \/ /i.test(t.title)));
  // "popular": Apple's own search ranks an artist's songs by popularity
  let top: Track[] = [];
  try {
    const r = await it(`/search?term=${encodeURIComponent(name)}&media=music&entity=song&attribute=artistTerm&limit=60&country=${cc}`, HOUR * 12);
    top = oneOfEach((r.map(fromITunes).filter(Boolean) as Track[]).filter((t) => t.artistId === id)).slice(0, 10);
  } catch {
    /* fall back below */
  }
  if (!top.length) top = all.slice(0, 10);
  const albums = oneAlbumEach(albumsRaw.filter((r) => r.wrapperType === "collection").map(album)).sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  const [picture, similar] = await Promise.all([photo(name), similarTo(name)]);
  return {
    artist: { id, name, genre: head?.primaryGenreName, picture, source: "am" } as Artist,
    top,
    songs: all.sort((a, b) => (b.year ?? 0) - (a.year ?? 0)),
    albums: albums.filter((a) => (a.count ?? 2) > 3),
    singles: albums.filter((a) => (a.count ?? 2) <= 3),
    similar,
  };
}

/** Find an Apple Music artist by name (used when opening a similar artist from Deezer). */
export async function artistByName(name: string, cc: string) {
  const r = await it(`/search?term=${encodeURIComponent(name)}&media=music&entity=musicArtist&limit=5&country=${cc}`, HOUR * 24);
  const want = plain(name);
  const hit = r.find((a) => plain(a.artistName) === want) ?? r[0];
  return hit?.artistId ? String(hit.artistId) : null;
}

export async function albumPage(id: string, cc: string) {
  const r = await it(`/lookup?id=${id}&entity=song&limit=200&country=${cc}`, HOUR * 24);
  const head = r.find((x) => x.wrapperType === "collection");
  if (!head) throw new Error("Album not found");
  return { collection: album(head), tracks: r.map(fromITunes).filter(Boolean) as Track[] };
}

interface Feed { feed: { title?: string; results: { id: string; name: string; artistName: string; artistId?: string; artworkUrl100: string; url: string; releaseDate?: string }[] } }
async function appleFeed(cc: string, what: "songs" | "albums", n: number) {
  for (const h of ["https://rss.marketingtools.apple.com", "https://rss.applemarketingtools.com"]) {
    try {
      return await getJson<Feed>(`${h}/api/v2/${cc}/music/most-played/${n}/${what}.json`, HOUR * 3);
    } catch {
      /* the other host */
    }
  }
  throw new Error(`No Apple Music chart for ${cc}`);
}

/** Apple Music's own top songs for a country (what people there actually play). */
export async function topSongs(cc: string, n = 100) {
  const f = await appleFeed(cc, "songs", n);
  const rows = f.feed.results;
  const full: Track[] = [];
  for (let i = 0; i < rows.length; i += 100) {
    try {
      const r = await it(`/lookup?id=${rows.slice(i, i + 100).map((x) => x.id).join(",")}&entity=song&country=${cc}`, HOUR * 24);
      full.push(...(r.map(fromITunes).filter(Boolean) as Track[]));
    } catch {
      /* previews are a bonus */
    }
  }
  const by = new Map(full.map((t) => [t.appleId, t]));
  return rows.map((r) => by.get(r.id) ?? { key: `am:${r.id}`, appleId: r.id, title: r.name, artist: r.artistName, artwork: art(r.artworkUrl100), url: r.url, artistId: r.artistId });
}

export async function topAlbums(cc: string, n = 50) {
  const f = await appleFeed(cc, "albums", n);
  return f.feed.results.map((r): Collection => ({ id: r.id, kind: "album", title: r.name, by: r.artistName, byId: r.artistId, cover: art(r.artworkUrl100, 600), year: r.releaseDate ? Number(r.releaseDate.slice(0, 4)) : undefined, source: "am", url: r.url }));
}

/* ---------------- Deezer ---------------- */
interface DzTrack { id: number; title: string; duration: number; preview: string; explicit_lyrics?: boolean; artist: { id: number; name: string }; album?: { title: string; cover_medium: string; cover_big?: string } }
interface DzPlaylist { id: number; title: string; picture_medium: string; picture_big?: string; nb_tracks: number; user?: { name: string }; description?: string; fans?: number }

async function dz<T>(path: string, ttl = HOUR * 6): Promise<T> {
  const j = await getJson<T & { error?: { message?: string } }>(`${DZ}${path}`, ttl);
  if ((j as { error?: { message?: string } })?.error) throw new Error("Deezer: " + (j as { error?: { message?: string } }).error?.message);
  return j;
}

export const dzTrack = (t: DzTrack): Track => ({
  key: `dz:${t.id}`,
  title: t.title,
  artist: t.artist.name,
  album: t.album?.title,
  artwork: t.album?.cover_medium,
  preview: t.preview || undefined,
  durationMs: t.duration ? t.duration * 1000 : undefined,
  explicit: t.explicit_lyrics,
});
const dzList = (p: DzPlaylist): Collection => ({ id: String(p.id), kind: "playlist", title: p.title, by: p.user?.name, cover: p.picture_big ?? p.picture_medium, count: p.nb_tracks, source: "dz" });

export async function photo(name: string) {
  try {
    const r = await dz<{ data: { name: string; picture_big: string }[] }>(`/search/artist?q=${encodeURIComponent(name)}&limit=3`, HOUR * 48);
    const want = plain(name);
    const hit = r.data.find((a) => plain(a.name) === want) ?? r.data[0];
    return hit && !/\/artist\/\/|images\/artist\/\//.test(hit.picture_big) ? hit.picture_big : undefined;
  } catch {
    return undefined;
  }
}

async function similarTo(name: string): Promise<Artist[]> {
  try {
    const s = await dz<{ data: { id: number; name: string }[] }>(`/search/artist?q=${encodeURIComponent(name)}&limit=1`, HOUR * 48);
    if (!s.data[0]) return [];
    const r = await dz<{ data: { id: number; name: string; picture_big: string }[] }>(`/artist/${s.data[0].id}/related?limit=16`, HOUR * 48);
    return r.data.map((a) => ({ id: String(a.id), name: a.name, picture: a.picture_big, source: "dz" as const }));
  } catch {
    return [];
  }
}

/** Playlists from everywhere on Deezer (editors and millions of listeners), one copy of each. */
export async function dzPlaylists(q: string, n = 40) {
  const j = await dz<{ data: DzPlaylist[] }>(`/search/playlist?q=${encodeURIComponent(q)}&limit=${Math.min(100, n * 2)}`);
  const seen = new Set<string>();
  return j.data
    .filter((p) => {
      const k = plain(p.title) + "|" + p.picture_medium;
      if (p.nb_tracks < 8 || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, n)
    .map(dzList);
}

/** The most-followed playlists, minus sleep, study and seasonal ones, topped up with today's hits. */
export async function dzTopPlaylists() {
  const OFF = /sleep|lofi|lo-fi|study|calm|piano|relax|christmas|no[eë]l|meditat|focus|rain|white noise|baby/i;
  const [chart, hits, party, fr] = await Promise.all([
    dz<{ data: DzPlaylist[] }>(`/chart/0/playlists?limit=60`, HOUR * 6).then((j) => j.data.map(dzList)).catch(() => [] as Collection[]),
    dzPlaylists("top hits", 12).catch(() => [] as Collection[]),
    dzPlaylists("party hits", 8).catch(() => [] as Collection[]),
    dzPlaylists("hits du moment", 8).catch(() => [] as Collection[]),
  ]);
  const seen = new Set<string>();
  return [...chart, ...hits, ...party, ...fr].filter((p) => {
    if (OFF.test(p.title) || seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  }).slice(0, 36);
}

/** A Deezer playlist with all its songs (up to 500). */
export async function dzPlaylist(id: string) {
  const p = await dz<DzPlaylist & { tracks: { data: DzTrack[] } }>(`/playlist/${id}`);
  const total = Math.min(p.nb_tracks, 500);
  let tracks = p.tracks?.data ?? [];
  if (total > tracks.length) {
    const pages = [];
    for (let i = tracks.length; i < total; i += 100) pages.push(dz<{ data: DzTrack[] }>(`/playlist/${id}/tracks?index=${i}&limit=100`).then((x) => x.data).catch(() => []));
    tracks = [...tracks, ...(await Promise.all(pages)).flat()];
  }
  return { collection: { ...dzList(p), description: p.description }, tracks: tracks.map(dzTrack) };
}

async function dzAlbum(id: string) {
  const a = await dz<{ id: number; title: string; cover_big: string; nb_tracks: number; artist: { name: string }; release_date?: string; tracks: { data: DzTrack[] } }>(`/album/${id}`);
  const c: Collection = { id: String(a.id), kind: "album", title: a.title, by: a.artist?.name, cover: a.cover_big, count: a.nb_tracks, year: a.release_date ? Number(a.release_date.slice(0, 4)) : undefined, source: "dz" };
  return { collection: c, tracks: a.tracks.data.map((t) => ({ ...dzTrack(t), artwork: a.cover_big, album: a.title })) };
}

/** Title + artist only (Spotify gives no previews): fill in artwork and a preview from Deezer. */
async function fillIn(rows: { title: string; artist: string; ms?: number }[]): Promise<Track[]> {
  const out: Track[] = rows.map((r, i) => ({ key: `ln:${i}:${plain(r.title)}|${plain(r.artist)}`, title: r.title, artist: r.artist, durationMs: r.ms }));
  let next = 0;
  const work = async () => {
    while (next < Math.min(out.length, 120)) {
      const i = next++;
      const r = rows[i];
      const a = r.artist.split(",")[0].trim(), title = r.title.replace(/\(.*?\)|\[.*?\]| - .*$/g, "").trim();
      for (const q of [`artist:"${a}" track:"${title}"`, `${a} ${title}`]) {
        try {
          const j = await dz<{ data: DzTrack[] }>(`/search?q=${encodeURIComponent(q)}&limit=1`, HOUR * 48);
          const t = j.data[0];
          if (t) {
            out[i] = { ...dzTrack(t), title: r.title, artist: r.artist };
            break;
          }
        } catch {
          /* keep the plain row */
        }
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, work));
  return out;
}

/* ---------------- Links from anywhere ---------------- */
async function page(url: string) {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15", Accept: "text/html" }, redirect: "follow", next: { revalidate: HOUR }, signal: AbortSignal.timeout(10_000) } as RequestInit);
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return { html: await r.text(), url: r.url };
}

/** Open a playlist or album link from Spotify, Apple Music or Deezer. */
export async function fromLink(raw: string, cc: string) {
  let u = new URL(raw.trim());
  // short links (link.deezer.com, spotify.link…) point somewhere else
  if (/^(link\.deezer\.com|deezer\.page\.link|spotify\.link|spoti\.fi)$/.test(u.hostname)) u = new URL((await page(u.href)).url);
  const host = u.hostname.replace(/^www\./, "");

  if (host.endsWith("deezer.com")) {
    const m = u.pathname.match(/\/(playlist|album)\/(\d+)/);
    if (!m) throw new Error("That Deezer link isn't a playlist or album");
    return m[1] === "playlist" ? dzPlaylist(m[2]) : dzAlbum(m[2]);
  }

  if (host === "open.spotify.com") {
    const m = u.pathname.match(/\/(playlist|album)\/([A-Za-z0-9]+)/);
    if (!m) throw new Error("That Spotify link isn't a playlist or album");
    const { html } = await page(`https://open.spotify.com/embed/${m[1]}/${m[2]}`);
    const data = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!data) throw new Error("Spotify didn't share this playlist");
    const e = JSON.parse(data[1])?.props?.pageProps?.state?.data?.entity;
    if (!e?.trackList?.length) throw new Error("This Spotify playlist is private or empty");
    const tracks = await fillIn(e.trackList.map((t: { title: string; subtitle: string; duration?: number }) => ({ title: t.title, artist: t.subtitle.replace(/\u00a0/g, " "), ms: t.duration })));
    const cover = e.coverArt?.sources?.sort((a: { width: number }, b: { width: number }) => b.width - a.width)[0]?.url ?? e.visualIdentity?.image?.sort((a: { maxWidth: number }, b: { maxWidth: number }) => b.maxWidth - a.maxWidth)[0]?.url;
    // an album's songs all share its cover
    if (m[1] === "album" && cover) for (const t of tracks) t.artwork ??= cover;
    return { collection: { id: m[2], kind: m[1] as "playlist" | "album", title: e.name ?? e.title, by: e.subtitle ?? "Spotify", cover, count: tracks.length, source: "sp", url: u.href } as Collection, tracks };
  }

  if (host.endsWith("music.apple.com") || host.endsWith("itunes.apple.com")) {
    const al = u.pathname.match(/\/album\/[^/]*\/?(\d+)$/) ?? u.pathname.match(/\/album\/(\d+)/);
    if (al && !u.searchParams.get("i")) return albumPage(al[1], cc);
    if (/\/playlist\//.test(u.pathname)) {
      const { html } = await page(u.href);
      const ids = [...new Set([...html.matchAll(/\/song\/[^"'\/]*\/(\d{6,})/g)].map((x) => x[1]))].slice(0, 300);
      if (!ids.length) throw new Error("Apple Music didn't share this playlist");
      const title = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1]?.replace(/ (on|sur) Apple Music$/i, "") ?? "Apple Music playlist";
      const cover = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
      const tracks: Track[] = [];
      for (let i = 0; i < ids.length; i += 150) {
        const r = await it(`/lookup?id=${ids.slice(i, i + 150).join(",")}&entity=song&country=${cc}`, HOUR * 24);
        const by = new Map((r.map(fromITunes).filter(Boolean) as Track[]).map((t) => [t.appleId, t]));
        for (const id of ids.slice(i, i + 150)) if (by.get(id)) tracks.push(by.get(id)!);
      }
      return { collection: { id: u.pathname.split("/").pop()!, kind: "playlist", title: decode(title), by: "Apple Music", cover, count: tracks.length, source: "am", url: u.href } as Collection, tracks };
    }
    throw new Error("That Apple Music link isn't a playlist or album");
  }

  if (/youtube\.com|youtu\.be/.test(host)) throw new Error("YouTube playlists need a Google key, so they can't be opened here yet. Spotify, Apple Music and Deezer links work.");
  throw new Error("Paste a playlist or album link from Spotify, Apple Music or Deezer");
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"');

