import { cached, fail, getJson } from "@/lib/server";
import { norm, type Track } from "@/lib/model";

/**
 * Live music to browse, from Deezer's public API (no key): playlists, artists,
 * an artist's top songs and look-alikes, and the global chart. Songs added from
 * here are matched to Apple Music when they're added.
 *
 *   ?kind=playlists&q=lebanese wedding     playlist search
 *   ?kind=playlist&id=123                  one playlist with its songs
 *   ?kind=artists&q=fairuz                 artist search
 *   ?kind=artist&id=123                    top songs + similar artists
 *   ?kind=similar&names=Fairuz|Stromae     artists like the ones you have
 *   ?kind=chart                            what's hot worldwide right now
 *   ?kind=releases | album&id | genres | genre&id | hotplaylists
 */
export const maxDuration = 20;

const DZ = "https://api.deezer.com";
const HOUR = 3600;

interface DzTrack { id: number; title: string; duration: number; preview: string; explicit_lyrics?: boolean; artist: { id: number; name: string }; album?: { title: string; cover_medium: string } }
interface DzArtist { id: number; name: string; picture_medium: string; nb_fan?: number }
interface DzPlaylist { id: number; title: string; picture_medium: string; nb_tracks: number; user?: { name: string }; fans?: number; description?: string }

async function dz<T>(path: string, ttl = HOUR * 6): Promise<T> {
  const j = await getJson<T & { error?: { message?: string } }>(`${DZ}${path}`, ttl);
  if (j && (j as { error?: unknown }).error) throw new Error("Deezer: " + ((j as { error?: { message?: string } }).error?.message ?? "error"));
  return j;
}

const track = (t: DzTrack): Track => ({
  key: `dz:${t.id}`,
  title: t.title,
  artist: t.artist.name,
  album: t.album?.title,
  artwork: t.album?.cover_medium,
  preview: t.preview || undefined,
  durationMs: t.duration ? t.duration * 1000 : undefined,
  explicit: t.explicit_lyrics,
});
const artist = (a: DzArtist) => ({ id: a.id, name: a.name, picture: a.picture_medium, fans: a.nb_fan });
const playlist = (p: DzPlaylist) => ({ id: p.id, title: p.title, cover: p.picture_medium, count: p.nb_tracks, by: p.user?.name });

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const kind = u.get("kind");
  const q = (u.get("q") ?? "").trim().slice(0, 100);
  const id = (u.get("id") ?? "").replace(/\D/g, "");
  try {
    switch (kind) {
      case "playlists": {
        if (!q) return fail("q needed", 400);
        const j = await dz<{ data: DzPlaylist[] }>(`/search/playlist?q=${encodeURIComponent(q)}&limit=${Math.min(40, (Number(u.get("limit")) || 12) * 2)}`);
        // people copy the same playlist; keep one of each
        const seen = new Set<string>();
        const list = j.data.filter((p) => {
          const k = norm(p.title) + "|" + p.picture_medium;
          if (p.nb_tracks < 8 || seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        return cached({ playlists: list.map(playlist) }, HOUR * 6);
      }
      case "playlist": {
        if (!id) return fail("id needed", 400);
        const j = await dz<DzPlaylist & { tracks: { data: DzTrack[] } }>(`/playlist/${id}`);
        return cached({ playlist: { ...playlist(j), description: j.description }, tracks: (j.tracks?.data ?? []).slice(0, 150).map(track) }, HOUR * 6);
      }
      case "artists": {
        if (!q) return fail("q needed", 400);
        const j = await dz<{ data: DzArtist[] }>(`/search/artist?q=${encodeURIComponent(q)}&limit=6`);
        return cached({ artists: j.data.map(artist) }, HOUR * 12);
      }
      case "artist": {
        if (!id) return fail("id needed", 400);
        const [a, top, rel] = await Promise.all([dz<DzArtist>(`/artist/${id}`), dz<{ data: DzTrack[] }>(`/artist/${id}/top?limit=20`), dz<{ data: DzArtist[] }>(`/artist/${id}/related?limit=12`).catch(() => ({ data: [] }))]);
        return cached({ artist: artist(a), top: top.data.map(track), related: rel.data.map(artist) }, HOUR * 12);
      }
      case "similar": {
        const names = (u.get("names") ?? "").split("|").map((x) => x.trim()).filter(Boolean).slice(0, 5);
        const have = new Set(names.map(norm));
        const seen = new Map<number, { a: ReturnType<typeof artist>; n: number; because: string }>();
        await Promise.all(
          names.map(async (name) => {
            try {
              const s = await dz<{ data: DzArtist[] }>(`/search/artist?q=${encodeURIComponent(name)}&limit=1`, HOUR * 24);
              const hit = s.data[0];
              if (!hit) return;
              const r = await dz<{ data: DzArtist[] }>(`/artist/${hit.id}/related?limit=10`, HOUR * 24);
              r.data.forEach((x, i) => {
                if (have.has(norm(x.name))) return;
                const c = seen.get(x.id);
                if (c) c.n += 1.5 - i * 0.05;
                else seen.set(x.id, { a: artist(x), n: 1 - i * 0.05, because: name });
              });
            } catch {
              /* skip this one */
            }
          }),
        );
        const artists = [...seen.values()].sort((a, b) => b.n - a.n).slice(0, 12).map((x) => ({ ...x.a, because: x.because }));
        return cached({ artists }, HOUR * 12);
      }
      case "releases": {
        type A = { data: { id: number; title: string; cover_medium: string; artist: { name: string }; release_date?: string }[] };
        let j = await dz<A>(`/editorial/0/releases?limit=24`, HOUR * 6).catch(() => ({ data: [] }) as A);
        // the editorial feed is sometimes empty: fall back to the top albums chart
        if (!j.data?.length) j = await dz<A>(`/chart/0/albums?limit=24`, HOUR * 6);
        return cached({ albums: j.data.map((a) => ({ id: a.id, title: a.title, cover: a.cover_medium, by: a.artist?.name, date: a.release_date })) }, HOUR * 6);
      }
      case "album": {
        if (!id) return fail("id needed", 400);
        const a = await dz<{ id: number; title: string; cover_medium: string; nb_tracks: number; artist: { name: string }; release_date?: string; tracks: { data: DzTrack[] } }>(`/album/${id}`);
        const tracks = a.tracks.data.map((t) => ({ ...track(t), artwork: t.album?.cover_medium ?? a.cover_medium, album: a.title }));
        return cached({ playlist: { id: a.id, title: a.title, cover: a.cover_medium, count: a.nb_tracks, by: a.artist?.name }, tracks }, HOUR * 12);
      }
      case "genres": {
        const j = await dz<{ data: { id: number; name: string; picture_medium: string }[] }>(`/genre`, HOUR * 24);
        return cached({ genres: j.data.filter((g) => g.id !== 0).map((g) => ({ id: g.id, name: g.name, picture: g.picture_medium })) }, HOUR * 24);
      }
      case "genre": {
        if (!id) return fail("id needed", 400);
        const [t, p] = await Promise.all([dz<{ data: DzTrack[] }>(`/chart/${id}/tracks?limit=40`, HOUR * 3), dz<{ data: DzPlaylist[] }>(`/chart/${id}/playlists?limit=12`, HOUR * 6).catch(() => ({ data: [] }))]);
        return cached({ tracks: t.data.map(track), playlists: p.data.map(playlist) }, HOUR * 3);
      }
      case "hotplaylists": {
        const j = await dz<{ data: DzPlaylist[] }>(`/chart/0/playlists?limit=16`, HOUR * 6);
        return cached({ playlists: j.data.map(playlist) }, HOUR * 6);
      }
      case "chart": {
        const j = await dz<{ data: DzTrack[] }>(`/chart/0/tracks?limit=30`, HOUR * 3);
        return cached({ tracks: j.data.map(track) }, HOUR * 3);
      }
      default:
        return fail("unknown kind", 400);
    }
  } catch (e) {
    return fail((e as Error).message);
  }
}
