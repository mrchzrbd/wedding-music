"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { Menu, MenuItem, Sheet, cx } from "@/components/ui";
import { FindRow, useAddTrack, useTarget } from "@/components/music";
import { useSuggestions } from "@/components/Suggest";
import { Skeleton } from "@/components/skeleton";
import { useAvoid, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { useAppleSearch } from "@/lib/useAppleSearch";
import { guessLang } from "@/lib/lang";
import { CHARTS, STARTERS } from "@/lib/defaults";
import { LANG, UNSORTED, UNSURE, bannedMatch, findDuplicate, laneName, laneSongs, listById, norm, score, type Track } from "@/lib/model";

/**
 * Find songs: one place to search and discover, like the Search tab of a music app.
 * Pick where songs go once ("Adding to"), then every Add is one tap.
 */
export default function Find() {
  const { space } = useStore();
  const [target, setTarget] = useTarget();
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { res, err, busy } = useAppleSearch(q, space.settings.country);
  const [artist, setArtist] = useState<number | null>(null);
  const [playlist, setPlaylist] = useState<number | null>(null);
  const [album, setAlbum] = useState<number | null>(null);
  const [genre, setGenre] = useState<{ id: number; name: string } | null>(null);

  // /find?to=dinner&q=fairuz from anywhere in the app
  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    const to = u.get("to");
    if (to && (to === UNSORTED || to === UNSURE || listById(space, to))) setTarget(to);
    if (u.get("q")) setQ(u.get("q")!);
    else input.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const searching = q.trim().length >= 2;
  return (
    <div>
      <div className="sticky top-16 z-20 -mx-4 bg-paper/95 px-4 pt-1 pb-3 backdrop-blur-md md:-mx-6 md:px-6">
        <div className="relative max-w-3xl">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
          <input
            ref={input}
            className="field !h-13 !rounded-full !pl-11 !pr-11 text-[16.5px] shadow-[var(--shadow-1)]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQ("")}
            placeholder="Songs, artists or playlists"
            aria-label="Search Apple Music"
            enterKeyHint="search"
          />
          {busy ? (
            <span className="spinner absolute top-1/2 right-4 -translate-y-1/2 text-ink-3" />
          ) : q ? (
            <button className="icon-btn absolute top-1/2 right-2 h-9 w-9 -translate-y-1/2" onClick={() => (setQ(""), input.current?.focus())} aria-label="Clear">
              <Icon name="close" size={16} />
            </button>
          ) : null}
        </div>
        <TargetPicker target={target} onChange={setTarget} />
      </div>

      {searching ? (
        <div className="mt-1 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <section className="min-w-0">
            <h2 className="mb-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Songs on Apple Music</h2>
            {err && <p className="rounded-[var(--radius-md)] bg-brick-50 px-4 py-3 text-[14.5px] text-brick">Apple Music didn&apos;t answer. Try again in a moment.</p>}
            {!res && !err && <Rows />}
            {res && res.length === 0 && <p className="py-10 text-center text-ink-3">No songs for “{q}”. Check the spelling, or try the artist&apos;s name.</p>}
            {res && res.length > 0 && (
              <div className="-mx-2 grid">
                {res.map((t) => (
                  <FindRow key={t.key} track={t} queue={res} target={target} lang={guessLang(t)} />
                ))}
              </div>
            )}
          </section>
          <aside className="grid min-w-0 content-start gap-8">
            <ArtistResults q={q} onOpen={setArtist} />
            <PlaylistResults q={q} onOpen={setPlaylist} />
          </aside>
        </div>
      ) : (
        <Browse target={target} onSearch={(x) => setQ(x)} onArtist={setArtist} onPlaylist={setPlaylist} onAlbum={setAlbum} onGenre={setGenre} />
      )}
      <ArtistSheet id={artist} target={target} onClose={() => setArtist(null)} onArtist={setArtist} />
      <PlaylistSheet id={playlist} target={target} onClose={() => setPlaylist(null)} />
      <PlaylistSheet id={album} kind="album" target={target} onClose={() => setAlbum(null)} />
      <GenreSheet genre={genre} target={target} onClose={() => setGenre(null)} onPlaylist={setPlaylist} />
    </div>
  );
}

function TargetPicker({ target, onChange }: { target: string; onChange: (t: string) => void }) {
  const { space } = useStore();
  const name = laneName(space, target);
  return (
    <div className="mt-2.5 flex items-center gap-2 text-[14px]">
      <span className="text-ink-3">Adding to</span>
      <Menu
        align="left"
        trigger={(open) => (
          <button onClick={open} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 font-semibold text-ivory" aria-haspopup="menu">
            {name}
            <Icon name="chevronDown" size={15} />
          </button>
        )}
      >
        {(close) => (
          <div className="max-h-[60vh] overflow-y-auto">
            <MenuItem icon="inbox" on={target === UNSORTED} onClick={() => (onChange(UNSORTED), close())}>
              Unsorted (decide later)
            </MenuItem>
            <MenuItem icon="alert" on={target === UNSURE} onClick={() => (onChange(UNSURE), close())}>
              Not sure
            </MenuItem>
            <p className="eyebrow mt-1 border-t border-line px-3.5 pt-2 pb-1 !text-[11px]">Moments</p>
            {space.segments.map((g) => (
              <MenuItem key={g.id} icon={g.icon as IconName} on={target === g.id} onClick={() => (onChange(g.id), close())}>
                {g.name}
              </MenuItem>
            ))}
          </div>
        )}
      </Menu>
      <span className="hidden text-[13px] text-ink-3 sm:inline">· language, genre and decade are filled in for you</span>
    </div>
  );
}

/** What to show before typing, like Apple Music's Browse: For you, top songs, new releases, playlists, genres. */
function Browse({ target, onArtist, onPlaylist, onAlbum, onGenre }: { target: string; onSearch: (q: string) => void; onArtist: (id: number) => void; onPlaylist: (id: number) => void; onAlbum: (id: number) => void; onGenre: (g: { id: number; name: string }) => void }) {
  const { space } = useStore();
  return (
    <div className="grid gap-12">
      {space.songs.length > 0 && (
        <section>
          <h2 className="display mb-3 text-[26px]">For you</h2>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
            <Like songs={space.songs} target={target} title="Songs that fit your list" />
            <SimilarArtists onOpen={onArtist} />
          </div>
        </section>
      )}
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Charts target={target} />
        <Genres onOpen={onGenre} />
      </div>
      <Covers title="New and popular albums" url="/api/browse?kind=releases" pick={(j: { albums: PL[] }) => j.albums} onOpen={onAlbum} />
      <Covers title="Popular playlists" url="/api/browse?kind=hotplaylists" pick={(j: { playlists: PL[] }) => j.playlists} onOpen={onPlaylist} />
    </div>
  );
}

function Covers<J>({ title, url, pick, onOpen }: { title: string; url: string; pick: (j: J) => PL[]; onOpen: (id: number) => void }) {
  const { data, err } = useLive<J>(url);
  const items = data ? pick(data) : null;
  if (err) return null;
  return (
    <section>
      <h2 className="display mb-3 text-[26px]">{title}</h2>
      <div className="-mx-4 flex gap-3 no-scrollbar overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:px-0 lg:grid-cols-6 xl:grid-cols-8">
        {!items && Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-square w-[150px] shrink-0 md:w-auto" />)}
        {items?.slice(0, 16).map((p) => (
          <button key={p.id} onClick={() => onOpen(p.id)} className="group w-[150px] shrink-0 text-left md:w-auto">
            <span className="block aspect-square overflow-hidden rounded-[var(--radius-md)] bg-sand shadow-[var(--shadow-1)] transition-shadow group-hover:shadow-[var(--shadow-3)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            </span>
            <span className="mt-1.5 block truncate text-[14px] font-semibold">{p.title}</span>
            <span className="block truncate text-[12.5px] text-ink-3">{p.by ?? (p.count ? `${p.count} songs` : "")}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

const GENRE_TONES = ["#c2643c", "#758a52", "#4f86a3", "#b7862c", "#8a5480", "#a8432f", "#24485a", "#5d6e41"];
function Genres({ onOpen }: { onOpen: (g: { id: number; name: string }) => void }) {
  const { data } = useLive<{ genres: { id: number; name: string; picture: string }[] }>("/api/browse?kind=genres");
  return (
    <section>
      <h2 className="display mb-3 text-[26px]">Browse by genre</h2>
      <div className="grid grid-cols-2 gap-2">
        {!data && Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-16" />)}
        {data?.genres.slice(0, 16).map((g, i) => (
          <button key={g.id} onClick={() => onOpen(g)} className="relative h-16 overflow-hidden rounded-[var(--radius-md)] px-3 text-left text-[14.5px] font-semibold text-white transition-transform hover:scale-[1.02]" style={{ background: GENRE_TONES[i % GENRE_TONES.length] }}>
            <span className="relative z-10">{g.name}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.picture} alt="" loading="lazy" className="absolute -right-3 -bottom-3 h-16 w-16 rotate-[18deg] rounded-[8px] object-cover opacity-80 shadow-[var(--shadow-2)]" />
          </button>
        ))}
      </div>
    </section>
  );
}

function GenreSheet({ genre, target, onClose, onPlaylist }: { genre: { id: number; name: string } | null; target: string; onClose: () => void; onPlaylist: (id: number) => void }) {
  const { data, err } = useLive<{ tracks: Track[]; playlists: PL[] }>(genre ? `/api/browse?kind=genre&id=${genre.id}` : null);
  return (
    <Sheet open={!!genre} onClose={onClose} wide title={genre?.name ?? ""} subtitle="Top songs and playlists right now">
      {err && <p className="text-ink-3">This genre isn&apos;t loading right now.</p>}
      {!data && !err && <Rows />}
      {data && (
        <div className="grid gap-6">
          {data.playlists.length > 0 && (
            <div className="-mx-1 flex gap-3 no-scrollbar overflow-x-auto px-1 pb-1">
              {data.playlists.slice(0, 10).map((p) => (
                <button key={p.id} onClick={() => onPlaylist(p.id)} className="w-[120px] shrink-0 text-left">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.cover} alt="" loading="lazy" className="aspect-square w-full rounded-[var(--radius-md)] bg-sand object-cover shadow-[var(--shadow-1)]" />
                  <span className="mt-1 block truncate text-[13px] font-semibold">{p.title}</span>
                </button>
              ))}
            </div>
          )}
          <div className="-mx-2 grid">
            {data.tracks.map((t) => (
              <FindRow key={t.key} track={t} queue={data.tracks} target={target} lang={guessLang(t)} small />
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------------ */
/*  Live data from /api/browse                                         */
/* ------------------------------------------------------------------ */
const memo = new Map<string, unknown>();
function useLive<T>(url: string | null) {
  const [data, setData] = useState<T | null>(url ? ((memo.get(url) as T) ?? null) : null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (!url) return setData(null);
    if (memo.has(url)) return setData(memo.get(url) as T);
    let off = false;
    setData(null);
    setErr(false);
    fetch(url)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        memo.set(url, j);
        if (!off) setData(j);
      })
      .catch(() => !off && setErr(true));
    return () => {
      off = true;
    };
  }, [url]);
  return { data, err };
}
interface PL { id: number; title: string; cover: string; count: number; by?: string }
interface AR { id: number; name: string; picture: string; fans?: number; because?: string }

function SimilarArtists({ onOpen }: { onOpen: (id: number) => void }) {
  const { space } = useStore();
  const top = useMemo(() => {
    const n = new Map<string, number>();
    space.songs.forEach((s) => n.set(s.track.artist, (n.get(s.track.artist) ?? 0) + 1 + Math.max(0, score(s))));
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a]) => a);
  }, [space.songs]);
  const { data } = useLive<{ artists: AR[] }>(top.length ? `/api/browse?kind=similar&names=${encodeURIComponent(top.join("|"))}` : null);
  const list = (data?.artists ?? []).filter((a) => !space.banned.some((b) => b.kind === "artist" && norm(b.artist ?? "") === norm(a.name)));
  if (!top.length) return null;
  return (
    <section>
      <h2 className="mb-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Artists you might like</h2>
      {!data ? <Rows n={3} /> : <ArtistList artists={list.slice(0, 8)} onOpen={onOpen} />}
    </section>
  );
}

function ArtistList({ artists, onOpen }: { artists: AR[]; onOpen: (id: number) => void }) {
  return (
    <ul className="-mx-2 grid">
      {artists.map((a) => (
        <li key={a.id}>
          <button onClick={() => onOpen(a.id)} className="flex w-full items-center gap-3 rounded-[var(--radius-md)] px-2 py-1.5 text-left hover:bg-white/70">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.picture} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-full bg-sand object-cover" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{a.name}</span>
              <span className="block truncate text-[12.5px] text-ink-3">{a.because ? `Like ${a.because}` : a.fans ? `${a.fans.toLocaleString("en-GB")} fans` : "Artist"}</span>
            </span>
            <Icon name="chevronRight" size={16} className="text-ink-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function ArtistResults({ q, onOpen }: { q: string; onOpen: (id: number) => void }) {
  const [term, setTerm] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 350);
    return () => clearTimeout(t);
  }, [q]);
  const { data } = useLive<{ artists: AR[] }>(term.trim().length >= 2 ? `/api/browse?kind=artists&q=${encodeURIComponent(term.trim())}` : null);
  if (data && !data.artists.length) return null;
  return (
    <section>
      <h2 className="mb-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Artists</h2>
      {!data ? <Rows n={2} /> : <ArtistList artists={data.artists.slice(0, 4)} onOpen={onOpen} />}
    </section>
  );
}

function PlaylistResults({ q, onOpen }: { q: string; onOpen: (id: number) => void }) {
  const [term, setTerm] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 350);
    return () => clearTimeout(t);
  }, [q]);
  const { data } = useLive<{ playlists: PL[] }>(term.trim().length >= 2 ? `/api/browse?kind=playlists&q=${encodeURIComponent(term.trim())}&limit=8` : null);
  if (data && !data.playlists.length) return null;
  return (
    <section>
      <h2 className="mb-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Playlists</h2>
      {!data ? (
        <Rows n={3} />
      ) : (
        <ul className="-mx-2 grid">
          {data.playlists.slice(0, 6).map((p) => (
            <li key={p.id}>
              <button onClick={() => onOpen(p.id)} className="flex w-full items-center gap-3 rounded-[var(--radius-md)] px-2 py-1.5 text-left hover:bg-white/70">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.cover} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-[8px] bg-sand object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{p.title}</span>
                  <span className="num block truncate text-[12.5px] text-ink-3">{p.count} songs{p.by ? ` · ${p.by}` : ""}</span>
                </span>
                <Icon name="chevronRight" size={16} className="text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PlaylistSheet({ id, target, onClose, kind = "playlist" }: { id: number | null; target: string; onClose: () => void; kind?: "playlist" | "album" }) {
  const { space } = useStore();
  const player = usePlayer();
  const add = useAddTrack();
  const { data, err } = useLive<{ playlist: PL & { description?: string }; tracks: Track[] }>(id ? `/api/browse?kind=${kind}&id=${id}` : null);
  const [adding, setAdding] = useState<{ done: number; of: number } | null>(null);
  const tracks = (data?.tracks ?? []).filter((t) => !bannedMatch(space, t));
  const fresh = tracks.filter((t) => !findDuplicate(space, t));
  const addAll = async () => {
    setAdding({ done: 0, of: fresh.length });
    for (let i = 0; i < fresh.length; i++) {
      await add(fresh[i], target, { quiet: true });
      setAdding({ done: i + 1, of: fresh.length });
    }
    setAdding(null);
  };
  return (
    <Sheet open={id != null} onClose={onClose} wide title={data?.playlist.title ?? "Playlist"} subtitle={data ? `${kind === "album" ? "Album" : "Playlist"} · ${data.playlist.count} songs${data.playlist.by ? ` · ${kind === "album" ? "" : "by "}${data.playlist.by}` : ""}` : ""}>
      {err && <p className="text-ink-3">This playlist isn&apos;t loading right now.</p>}
      {!data && !err && <Rows />}
      {data && (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button className="btn btn-secondary btn-sm" onClick={() => player.play(tracks, 0, data.playlist.title)} disabled={!tracks.length}>
              <Icon name="play" size={14} className="fill-current" /> Play previews
            </button>
            <button className="btn btn-primary btn-sm" onClick={addAll} disabled={!!adding || !fresh.length}>
              {adding ? <span className="spinner" /> : <Icon name="plus" size={15} />}
              {adding ? `Adding ${adding.done}/${adding.of}…` : fresh.length ? `Add all ${fresh.length} to ${laneName(space, target)}` : "All added"}
            </button>
            <span className="text-[13px] text-ink-3">Or add the ones you like below.</span>
          </div>
          <div className="-mx-2 grid">
            {tracks.map((t) => (
              <FindRow key={t.key} track={t} queue={tracks} target={target} lang={guessLang(t)} small />
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

function ArtistSheet({ id, target, onClose, onArtist }: { id: number | null; target: string; onClose: () => void; onArtist: (id: number) => void }) {
  const avoid = useAvoid();
  const { space } = useStore();
  const { data, err } = useLive<{ artist: AR; top: Track[]; related: AR[] }>(id ? `/api/browse?kind=artist&id=${id}` : null);
  const banned = data ? space.banned.some((b) => b.kind === "artist" && norm(b.artist ?? "") === norm(data.artist.name)) : false;
  return (
    <Sheet open={id != null} onClose={onClose} wide title={data?.artist.name ?? "Artist"} subtitle={data?.artist.fans ? `${data.artist.fans.toLocaleString("en-GB")} fans on Deezer` : ""}>
      {err && <p className="text-ink-3">This artist isn&apos;t loading right now.</p>}
      {!data && !err && <Rows />}
      {data && (
        <div className="grid gap-6">
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.artist.picture} alt="" className="h-20 w-20 rounded-full bg-sand object-cover shadow-[var(--shadow-2)]" />
            {!banned && (
              <button className="btn btn-ghost btn-sm" onClick={() => avoid.add({ kind: "artist", artist: data.artist.name, text: data.artist.name, artwork: data.artist.picture })}>
                <Icon name="ban" size={15} /> Avoid this artist
              </button>
            )}
          </div>
          <section>
            <h3 className="mb-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Top songs</h3>
            <div className="-mx-2 grid">
              {data.top.map((t) => (
                <FindRow key={t.key} track={t} queue={data.top} target={target} lang={guessLang(t)} small />
              ))}
            </div>
          </section>
          {data.related.length > 0 && (
            <section>
              <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Similar artists</h3>
              <div className="flex flex-wrap gap-2">
                {data.related.map((a) => (
                  <button key={a.id} className="chip !pl-1" onClick={() => onArtist(a.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.picture} alt="" className="h-7 w-7 rounded-full object-cover" />
                    {a.name}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Like({ songs, target, title }: { songs: ReturnType<typeof laneSongs>; target: string; title: string }) {
  const { space } = useStore();
  const { data, busy, seeds, run } = useSuggestions(songs);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const inLib = new Set(space.songs.map((s) => norm(s.track.title) + "|" + norm(s.track.artist)));
  const list = (data ?? []).filter((x) => !hidden.has(x.track.key) && !inLib.has(norm(x.track.title) + "|" + norm(x.track.artist)) && !bannedMatch(space, x.track)).slice(0, 10);
  if (!seeds.length) return null;
  return (
    <section>
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold tracking-wide text-ink-3 uppercase">{title}</h2>
        <button className="btn btn-ghost btn-sm !h-8" onClick={() => (setHidden(new Set()), run())} disabled={busy}>
          {busy ? <span className="spinner" /> : <Icon name="undo" size={14} />} More
        </button>
      </div>
      {busy && !data ? (
        <Rows n={4} />
      ) : list.length === 0 ? (
        <p className="py-4 text-[14.5px] text-ink-3">Nothing new right now. Add a few more songs, then tap More.</p>
      ) : (
        <div className="-mx-2 grid">
          {list.map((s) => (
            <div key={s.track.key} className="group relative">
              <FindRow track={s.track} queue={list.map((x) => x.track)} target={target} lang={s.lang} sub={<p className="truncate text-[12.5px] text-sage-700">{s.because[0]}</p>} />
              <button className="absolute top-1/2 right-[92px] hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-ink/5 hover:text-ink group-hover:grid" aria-label="Not for us" title="Not for us" onClick={() => setHidden((h) => new Set(h).add(s.track.key))}>
                <Icon name="close" size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Charts({ target }: { target: string }) {
  const [cc, setCc] = useState("fr");
  const [rows, setRows] = useState<Track[] | null>(null);
  const [err, setErr] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let off = false;
    setRows(null);
    setErr(false);
    fetch(cc === "world" ? "/api/browse?kind=chart" : `/api/charts?cc=${cc}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error();
        if (!off) setRows(j.tracks);
      })
      .catch(() => !off && setErr(true));
    return () => {
      off = true;
    };
  }, [cc]);
  const shown = rows ? (all ? rows : rows.slice(0, 10)) : null;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="display mr-2 text-[26px]">Top songs</h2>
        {[...CHARTS, { cc: "world", label: "Worldwide" }].map((c) => (
          <button key={c.cc} className={cx("chip !h-8 !text-[13px]")} data-on={cc === c.cc} onClick={() => (setCc(c.cc), setAll(false))}>
            {c.label}
          </button>
        ))}
      </div>
      {err && <p className="py-4 text-[14.5px] text-ink-3">Charts aren&apos;t loading right now.</p>}
      {!shown && !err && <Rows n={5} />}
      {shown && (
        <>
          <ol className="-mx-2 grid xl:grid-cols-2 xl:gap-x-6">
            {shown.map((t, i) => (
              <li key={t.key} className="flex items-center">
                <span className="num w-6 shrink-0 text-right text-[13px] font-semibold text-ink-3">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <FindRow track={t} queue={rows!} target={target} lang={guessLang(t)} />
                </div>
              </li>
            ))}
          </ol>
          {!all && rows && rows.length > 10 && (
            <button className="btn btn-ghost btn-sm mt-1" onClick={() => setAll(true)}>
              Show all {rows.length}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function Rows({ n = 6 }: { n?: number }) {
  return (
    <div className="grid gap-1">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2 py-1.5">
          <Skeleton className="h-12 w-12" />
          <div className="flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-1.5 h-3 w-1/3" />
          </div>
          <Skeleton className="h-10 w-20 !rounded-full" />
        </div>
      ))}
    </div>
  );
}
