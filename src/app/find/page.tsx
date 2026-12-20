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
        <Browse target={target} onSearch={(x) => setQ(x)} onArtist={setArtist} onPlaylist={setPlaylist} />
      )}
      <ArtistSheet id={artist} target={target} onClose={() => setArtist(null)} onArtist={setArtist} />
      <PlaylistSheet id={playlist} target={target} onClose={() => setPlaylist(null)} />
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

/** What to show before typing: wedding playlists, songs and artists like yours, charts. */
function Browse({ target, onSearch, onArtist, onPlaylist }: { target: string; onSearch: (q: string) => void; onArtist: (id: number) => void; onPlaylist: (id: number) => void }) {
  const { space } = useStore();
  const seg = space.segments.find((g) => g.id === target);
  const base = seg && seg.songs.length ? laneSongs(space, seg.id) : space.songs;
  const ideas = useMemo(() => {
    const mine = STARTERS.filter((s) => s.segment === target);
    return [...mine, ...STARTERS.filter((s) => s.segment !== target)].slice(0, 12);
  }, [target]);
  return (
    <div className="grid gap-10">
      <WeddingPlaylists target={target} onOpen={onPlaylist} />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid min-w-0 content-start gap-10">
          <Like songs={base} target={target} title={seg && seg.songs.length ? `Suggested for ${seg.name}` : "Suggested for you"} />
          <Charts target={target} />
        </div>
        <aside className="grid min-w-0 content-start gap-10">
          <SimilarArtists onOpen={onArtist} />
          <section>
            <h2 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Quick searches</h2>
            <div className="flex flex-wrap gap-2">
              {ideas.map((s) => (
                <button key={s.q} className="chip" onClick={() => onSearch(s.q)}>
                  <span className="h-2 w-2 rounded-full" style={{ background: LANG[s.lang].color }} />
                  {s.label}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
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

const THEMES: { label: string; q: string; for?: string[] }[] = [
  { label: "Lebanese wedding", q: "lebanese wedding", for: ["entrance", "party"] },
  { label: "Zaffe", q: "zaffe", for: ["entrance"] },
  { label: "Dabke", q: "dabke", for: ["dabke"] },
  { label: "Armenian wedding", q: "armenian wedding", for: ["dabke"] },
  { label: "Arabic hits", q: "arabic hits" },
  { label: "Soirée française", q: "soirée française", for: ["party"] },
  { label: "Mariage", q: "mariage" },
  { label: "Wedding party", q: "wedding party", for: ["party", "last"] },
  { label: "First dance", q: "first dance wedding", for: ["first-dance", "slow"] },
  { label: "Dinner jazz", q: "dinner jazz", for: ["dinner"] },
  { label: "Cocktail lounge", q: "cocktail lounge", for: ["cocktail"] },
  { label: "Ceremony", q: "wedding ceremony", for: ["ceremony"] },
  { label: "Sunday brunch", q: "sunday brunch", for: ["brunch"] },
];

function WeddingPlaylists({ target, onOpen }: { target: string; onOpen: (id: number) => void }) {
  const first = THEMES.find((t) => t.for?.includes(target)) ?? THEMES[0];
  const [theme, setTheme] = useState(first.q);
  useEffect(() => setTheme(first.q), [first.q]);
  const { data, err } = useLive<{ playlists: PL[] }>(`/api/browse?kind=playlists&q=${encodeURIComponent(theme)}&limit=16`);
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Playlists to dig through</h2>
        <div className="-mx-4 flex w-full gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:px-0">
          {THEMES.map((t) => (
            <button key={t.q} className="chip !h-8 shrink-0 !text-[13px]" data-on={theme === t.q} onClick={() => setTheme(t.q)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="py-4 text-[14.5px] text-ink-3">Playlists aren&apos;t loading right now.</p>}
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:px-0 lg:grid-cols-6 xl:grid-cols-8">
        {!data && !err && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="aspect-square w-[150px] shrink-0 md:w-auto" />)}
        {data?.playlists.map((p) => (
          <button key={p.id} onClick={() => onOpen(p.id)} className="group w-[150px] shrink-0 text-left md:w-auto">
            <span className="block aspect-square overflow-hidden rounded-[var(--radius-md)] bg-sand shadow-[var(--shadow-1)] transition-shadow group-hover:shadow-[var(--shadow-3)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
            </span>
            <span className="mt-1.5 block truncate text-[14px] font-semibold">{p.title}</span>
            <span className="num block truncate text-[12.5px] text-ink-3">{p.count} songs{p.by ? ` · ${p.by}` : ""}</span>
          </button>
        ))}
        {data && data.playlists.length === 0 && <p className="py-4 text-[14.5px] text-ink-3">No playlists for that one.</p>}
      </div>
    </section>
  );
}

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
      <h2 className="mb-2 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Artists you might like</h2>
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

function PlaylistSheet({ id, target, onClose }: { id: number | null; target: string; onClose: () => void }) {
  const { space } = useStore();
  const player = usePlayer();
  const add = useAddTrack();
  const { data, err } = useLive<{ playlist: PL & { description?: string }; tracks: Track[] }>(id ? `/api/browse?kind=playlist&id=${id}` : null);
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
    <Sheet open={id != null} onClose={onClose} wide title={data?.playlist.title ?? "Playlist"} subtitle={data ? `${data.playlist.count} songs${data.playlist.by ? ` · by ${data.playlist.by}` : ""} · Deezer` : ""}>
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
  const [cc, setCc] = useState("lb");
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
        <h2 className="mr-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Top songs this week</h2>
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
