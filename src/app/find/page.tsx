"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { FindRow, useTarget } from "@/components/music";
import { useSuggestions } from "@/components/Suggest";
import {
  ArtistCircle,
  ArtistLine,
  CATEGORIES,
  CategoryTile,
  CountryPicker,
  CoverCard,
  CoversSkeleton,
  LinkBox,
  PageTop,
  Problem,
  Row,
  RowsSkeleton,
  Shelf,
  SongList,
  TargetPicker,
  chartUrl,
  useLive,
  type Artist,
  type Collection,
} from "@/components/catalog";
import { useStore } from "@/lib/store";
import { UNSORTED, UNSURE, bannedMatch, listById, norm, score, type Track } from "@/lib/model";

type Scope = "top" | "songs" | "artists" | "albums" | "playlists";
interface Results { songs: Track[]; artists: Artist[]; albums: Collection[]; playlists: Collection[] }

/**
 * Search, like Apple Music's: one field for songs, artists, albums and playlists from everywhere,
 * and before you type, the best of what's out there. Every Add goes to the "Adding to" list.
 */
export default function Find() {
  const { space } = useStore();
  const [, setTarget] = useTarget();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [scope, setScope] = useState<Scope>("top");
  const input = useRef<HTMLInputElement>(null);

  // /find?to=dinner&q=fairuz from anywhere in the app
  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    const to = u.get("to");
    if (to && (to === UNSORTED || to === UNSURE || listById(space, to))) setTarget(to);
    if (u.get("q")) (setQ(u.get("q")!), setDq(u.get("q")!));
    else if (window.matchMedia("(min-width: 768px)").matches) input.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setDq(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setScope("top"), [dq]);

  const link = /^https?:\/\/\S+$/.test(q.trim());
  return (
    <div className="mx-auto max-w-[1400px]">
      <PageTop title="Search" right={<TargetPicker compact />} />
      <div className="sticky top-16 z-20 -mx-4 -mt-2 bg-ivory/90 px-4 pt-2 pb-3 backdrop-blur-xl md:-mx-6 md:px-6">
        <div className="flex items-center gap-3">
          <div className="relative max-w-2xl flex-1">
            <Icon name="search" size={17} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <input
              ref={input}
              className="search-field !h-11 !text-[17px]"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQ("")}
              placeholder="Artists, songs, albums, playlists"
              aria-label="Search Apple Music"
              enterKeyHint="search"
              autoCorrect="off"
            />
            {q && (
              <button className="absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-ink/25 text-white" onClick={() => (setQ(""), input.current?.focus())} aria-label="Clear">
                <Icon name="close" size={13} />
              </button>
            )}
          </div>
          {q && (
            <button className="shrink-0 text-[16px] font-medium text-sage-700 md:hidden" onClick={() => (setQ(""), input.current?.blur())}>
              Cancel
            </button>
          )}
        </div>
        {dq.length >= 2 && !link && (
          <div className="no-scrollbar -mx-4 mt-3 overflow-x-auto px-4 md:mx-0 md:px-0">
            <div className="seg" role="tablist" aria-label="Show">
              {(["top", "songs", "artists", "albums", "playlists"] as Scope[]).map((s) => (
                <button key={s} role="tab" aria-selected={scope === s} onClick={() => setScope(s)}>
                  {s === "top" ? "Top results" : s[0].toUpperCase() + s.slice(1)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {link ? (
        <button className="mt-2 flex w-full items-center gap-3 rounded-[14px] bg-white p-4 text-left shadow-[var(--shadow-1)]" onClick={() => router.push(`/playlist/link?url=${encodeURIComponent(q.trim())}`)}>
          <span className="grid h-11 w-11 place-items-center rounded-[10px] bg-sage-700/10 text-sage-800"><Icon name="link" size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">Open this playlist</span>
            <span className="block truncate text-[13.5px] text-ink-3">{q.trim()}</span>
          </span>
          <Icon name="chevronRight" size={18} className="text-ink-3" />
        </button>
      ) : dq.length >= 2 ? (
        <SearchResults q={dq} scope={scope} setScope={setScope} />
      ) : (
        <Browse />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
function SearchResults({ q, scope, setScope }: { q: string; scope: Scope; setScope: (s: Scope) => void }) {
  const { space } = useStore();
  const { data, err } = useLive<Results>(`/api/music?kind=search&q=${encodeURIComponent(q)}&cc=${space.settings.country}`);
  if (err) return <Problem text="Search isn't answering right now. Try again in a moment." />;
  if (!data) return <RowsSkeleton n={8} />;
  const nothing = !data.songs.length && !data.artists.length && !data.albums.length && !data.playlists.length;
  if (nothing) return <p className="py-16 text-center text-ink-3">No results for “{q}”. Check the spelling or try fewer words.</p>;
  const best = data.artists.find((a) => norm(a.name) === norm(q)) ?? (norm(data.artists[0]?.name ?? "").startsWith(norm(q)) ? data.artists[0] : undefined);

  if (scope === "songs") return <SongList tracks={data.songs} />;
  if (scope === "artists") return <div className="hairlist max-w-3xl">{data.artists.map((a) => <ArtistLine key={a.id} a={a} />)}</div>;
  if (scope === "albums" || scope === "playlists") {
    const list = scope === "albums" ? data.albums : data.playlists;
    return (
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-5 pt-1 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {list.map((c) => <CoverCard key={c.id} c={c} wide />)}
        {list.length === 0 && <p className="col-span-full py-10 text-center text-ink-3">No {scope} for “{q}”.</p>}
      </div>
    );
  }
  return (
    <div className="grid gap-8 pt-1">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-10">
        {best && (
          <section>
            <h2 className="shelf-title mb-2">Top result</h2>
            <Link href={`/artist/${best.id}`} className="flex items-center gap-4 rounded-[16px] bg-white p-4 shadow-[var(--shadow-1)] transition-shadow hover:shadow-[var(--shadow-2)]">
              <span className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {best.picture ? <img src={best.picture} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[32px] font-bold text-ink-3">{best.name[0]}</span>}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[22px] font-bold">{best.name}</span>
                <span className="block text-[14px] text-ink-3">Artist{best.genre ? ` · ${best.genre}` : ""}</span>
                <span className="mt-2 inline-flex items-center gap-1 text-[14px] font-semibold text-sage-700">All songs and albums <Icon name="chevronRight" size={15} /></span>
              </span>
            </Link>
          </section>
        )}
        <section className={best ? "" : "lg:col-span-2"}>
          <div className="mb-1 flex items-baseline justify-between">
            <h2 className="shelf-title">Songs</h2>
            {data.songs.length > 6 && <button className="text-[15px] font-medium text-sage-700" onClick={() => setScope("songs")}>See all</button>}
          </div>
          <SongList tracks={data.songs} limit={6} />
        </section>
      </div>
      {data.artists.length > 0 && (
        <Shelf title="Artists">
          <Row>{data.artists.map((a) => <ArtistCircle key={a.id} a={a} />)}</Row>
        </Shelf>
      )}
      {data.albums.length > 0 && (
        <Shelf title="Albums">
          <Row>{data.albums.map((c) => <CoverCard key={c.id} c={c} />)}</Row>
        </Shelf>
      )}
      {data.playlists.length > 0 && (
        <Shelf title="Playlists" href={`/playlists?q=${encodeURIComponent(q)}`}>
          <Row>{data.playlists.slice(0, 16).map((c) => <CoverCard key={c.id} c={c} />)}</Row>
        </Shelf>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/** Before you type: made for you, the charts, playlists, topics. */
function Browse() {
  const { space } = useStore();
  const [cc, setCc] = useState("fr");
  const top = useLive<{ tracks: Track[]; note?: string }>(chartUrl(cc));
  const albums = useLive<{ albums: Collection[] }>(`/api/music?kind=topalbums&cc=${cc === "world" || cc === "am" ? "fr" : cc}`);
  const lists = useLive<{ playlists: Collection[] }>(`/api/music?kind=topplaylists`);
  const wedding = useLive<{ playlists: Collection[] }>(`/api/music?kind=playlists&q=wedding&n=20`);
  return (
    <div className="grid gap-9 pt-1">
      {space.songs.length > 0 && <ForYou />}

      <Shelf title="Top songs" href={`/charts?cc=${cc}`} note={top.data?.note}>
        <div className="mb-2"><CountryPicker cc={cc} onChange={setCc} /></div>
        {top.err && <Problem text="Charts aren't loading right now." />}
        {!top.data && !top.err && <RowsSkeleton n={5} />}
        {top.data && <SongList tracks={top.data.tracks} numbered limit={10} columns />}
      </Shelf>

      <Shelf title="Top albums" href={`/charts?cc=${cc === "world" || cc === "am" ? "fr" : cc}`}>
        {albums.data ? <Row>{albums.data.albums.map((c) => <CoverCard key={c.id} c={c} />)}</Row> : <CoversSkeleton />}
      </Shelf>

      <Shelf title="Wedding playlists" href="/playlists?c=wedding">
        {wedding.data ? <Row>{wedding.data.playlists.map((c) => <CoverCard key={c.id} c={c} />)}</Row> : <CoversSkeleton />}
      </Shelf>

      <Shelf title="Most followed playlists" href="/playlists">
        {lists.data ? <Row>{lists.data.playlists.map((c) => <CoverCard key={c.id} c={c} />)}</Row> : <CoversSkeleton />}
      </Shelf>

      <Shelf title="Browse playlists by topic" href="/playlists">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {CATEGORIES.slice(0, 12).map((c) => <CategoryTile key={c.id} c={c} href={`/playlists?c=${c.id}`} />)}
        </div>
      </Shelf>

      <Shelf title="Have a playlist somewhere else?">
        <LinkBox />
        <p className="mt-2 text-[13px] text-ink-3">Open any Spotify, Apple Music or Deezer playlist or album here, then add its songs.</p>
      </Shelf>
    </div>
  );
}

function ForYou() {
  const { space } = useStore();
  const [target] = useTarget();
  const { data, busy, seeds, run } = useSuggestions(space.songs);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const inLib = new Set(space.songs.map((s) => norm(s.track.title) + "|" + norm(s.track.artist)));
  const list = (data ?? []).filter((x) => !hidden.has(x.track.key) && !inLib.has(norm(x.track.title) + "|" + norm(x.track.artist)) && !bannedMatch(space, x.track)).slice(0, 8);
  const names = useMemo(() => {
    const n = new Map<string, number>();
    space.songs.forEach((s) => n.set(s.track.artist, (n.get(s.track.artist) ?? 0) + 1 + Math.max(0, score(s))));
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([a]) => a);
  }, [space.songs]);
  const similar = useLive<{ artists: { id: number; name: string; picture: string; because?: string }[] }>(names.length ? `/api/browse?kind=similar&names=${encodeURIComponent(names.join("|"))}` : null);
  const artists = (similar.data?.artists ?? []).filter((a) => !space.banned.some((b) => b.kind === "artist" && norm(b.artist ?? "") === norm(a.name)));
  if (!seeds.length) return null;
  return (
    <>
      <Shelf
        title="Made for your list"
        note="Picked from every song you've added"
        action={
          <button className="inline-flex shrink-0 items-center gap-1 text-[15px] font-medium text-sage-700 disabled:opacity-50" onClick={() => (setHidden(new Set()), run())} disabled={busy}>
            {busy ? <span className="spinner" /> : <Icon name="undo" size={14} />} Refresh
          </button>
        }
      >
        {busy && !data ? (
          <RowsSkeleton n={4} />
        ) : list.length === 0 ? (
          <p className="py-3 text-[14.5px] text-ink-3">Nothing new right now. Add a few more songs, then refresh.</p>
        ) : (
          <ol className="hairlist lg:grid lg:grid-cols-2 lg:gap-x-8 lg:[box-shadow:none]">
            {list.map((s) => (
              <li key={s.track.key} className="group relative">
                <FindRow track={s.track} queue={list.map((x) => x.track)} target={target} lang={s.lang} sub={<p className="truncate text-[12.5px] text-ink-3">{s.because[0]}</p>} />
                <button className="absolute top-1/2 right-[78px] hidden h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-ink/5 hover:text-ink md:group-hover:grid" aria-label="Not for us" title="Not for us" onClick={() => setHidden((h) => new Set(h).add(s.track.key))}>
                  <Icon name="close" size={15} />
                </button>
              </li>
            ))}
          </ol>
        )}
      </Shelf>
      {artists.length > 0 && (
        <Shelf title="Artists you might like">
          <Row>{artists.slice(0, 14).map((a) => <ArtistCircle key={a.id} a={{ id: String(a.id), name: a.name, picture: a.picture, source: "dz", because: a.because }} />)}</Row>
        </Shelf>
      )}
    </>
  );
}
