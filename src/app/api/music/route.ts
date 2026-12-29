import { cached, country, fail } from "@/lib/server";
import { albumPage, artistByName, artistPage, dzPlaylist, dzPlaylists, dzTopPlaylists, fromLink, searchAll, topAlbums, topSongs } from "@/lib/catalog";

/**
 * The whole music catalogue in one place.
 *   ?kind=search&q=           songs, artists, albums and playlists
 *   ?kind=artist&id= | &name= every song and album of an artist
 *   ?kind=album&id=           an Apple Music album
 *   ?kind=playlist&id=        a Deezer playlist, all its songs
 *   ?kind=link&url=           any Spotify / Apple Music / Deezer playlist or album link
 *   ?kind=playlists&q=        playlists about anything, from everywhere
 *   ?kind=topplaylists        the most-followed playlists right now
 *   ?kind=top&cc=             Apple Music's top 100 songs in a country
 *   ?kind=topalbums&cc=       Apple Music's top albums in a country
 */
export const maxDuration = 30;

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const cc = country(u.get("cc"));
  const q = (u.get("q") ?? "").trim().slice(0, 120);
  const id = (u.get("id") ?? "").replace(/[^\d]/g, "");
  try {
    switch (u.get("kind")) {
      case "search":
        if (q.length < 2) return fail("q needed", 400);
        return cached(await searchAll(q, cc), 3600 * 6);
      case "artist": {
        const aid = id || (u.get("name") ? await artistByName(u.get("name")!, cc) : null);
        if (!aid) return fail("Artist not found on Apple Music", 404);
        return cached(await artistPage(aid, cc), 3600 * 12);
      }
      case "album":
        if (!id) return fail("id needed", 400);
        return cached(await albumPage(id, cc), 3600 * 24);
      case "playlist":
        if (!id) return fail("id needed", 400);
        return cached(await dzPlaylist(id), 3600 * 6);
      case "link": {
        const url = u.get("url") ?? "";
        if (!/^https?:\/\//.test(url)) return fail("Paste a full link, starting with https://", 400);
        return cached(await fromLink(url, cc), 3600);
      }
      case "playlists":
        if (!q) return fail("q needed", 400);
        return cached({ playlists: await dzPlaylists(q, Number(u.get("n")) || 40) }, 3600 * 12);
      case "topplaylists":
        return cached({ playlists: await dzTopPlaylists() }, 3600 * 6);
      case "top": {
        // Apple's Armenian store mostly plays Russian pop: use the biggest Armenian hits playlist instead
        if (cc === "am") {
          const [pl] = await dzPlaylists("armenian hits", 1);
          if (pl) return cached({ tracks: (await dzPlaylist(pl.id)).tracks.slice(0, 100), note: `From “${pl.title}”` }, 3600 * 6);
        }
        return cached({ tracks: await topSongs(cc, 100) }, 3600 * 3);
      }
      case "topalbums":
        return cached({ albums: await topAlbums(cc, 50) }, 3600 * 6);
      default:
        return fail("unknown kind", 400);
    }
  } catch (e) {
    return fail((e as Error).message);
  }
}
