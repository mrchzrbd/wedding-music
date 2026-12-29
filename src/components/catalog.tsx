"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Menu, MenuItem, cx } from "./ui";
import { FindRow, useAddTrack, useTarget } from "./music";
import { Skeleton } from "./skeleton";
import { useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { guessLang } from "@/lib/lang";
import { UNSORTED, UNSURE, findDuplicate, laneName, norm, type Track } from "@/lib/model";

/* ------------------------------------------------------------------ */
/*  Data                                                               */
/* ------------------------------------------------------------------ */
export interface Artist { id: string; name: string; genre?: string; picture?: string; source: "am" | "dz"; because?: string }
export interface Collection { id: string; kind: "album" | "playlist"; title: string; by?: string; byId?: string; cover?: string; count?: number; year?: number; source: "am" | "dz" | "sp" | "link"; url?: string; description?: string }

const memo = new Map<string, unknown>();
/** Fetch once per session, show the last answer straight away when coming back. */
export function useLive<T>(url: string | null) {
  const [state, setState] = useState<{ url: string | null; data: T | null; err: string | null }>(() => ({ url, data: url ? ((memo.get(url) as T) ?? null) : null, err: null }));
  useEffect(() => {
    if (!url) return setState({ url, data: null, err: null });
    if (memo.has(url)) return setState({ url, data: memo.get(url) as T, err: null });
    let off = false;
    setState({ url, data: null, err: null });
    fetch(url)
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || "Couldn't load this right now");
        memo.set(url, j);
        if (!off) setState({ url, data: j, err: null });
      })
      .catch((e) => !off && setState({ url, data: null, err: (e as Error).message }));
    return () => {
      off = true;
    };
  }, [url]);
  const fresh = state.url === url;
  return { data: fresh ? state.data : null, err: fresh ? state.err : null, loading: !!url && fresh && !state.data && !state.err };
}

export const artistHref = (a: Pick<Artist, "id" | "name" | "source">) => (a.source === "am" ? `/artist/${a.id}` : `/artist/find?name=${encodeURIComponent(a.name)}`);
export const collectionHref = (c: Collection) => (c.source === "am" && c.kind === "album" ? `/album/${c.id}` : c.source === "dz" && c.kind === "playlist" ? `/playlist/${c.id}` : c.url ? `/playlist/link?url=${encodeURIComponent(c.url)}` : "#");

/* ------------------------------------------------------------------ */
/*  Where new songs go                                                 */
/* ------------------------------------------------------------------ */
export function TargetPicker({ compact }: { compact?: boolean }) {
  const { space } = useStore();
  const [target, setTarget] = useTarget();
  return (
    <div className="flex items-center gap-2 text-[14px]">
      {!compact && <span className="text-ink-3">Adding to</span>}
      <Menu
        align={compact ? "right" : "left"}
        trigger={(open) => (
          <button onClick={open} className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-[13.5px] font-semibold text-ivory" aria-haspopup="menu" aria-label={`Adding to ${laneName(space, target)}. Change`}>
            {compact && <Icon name="plus" size={13} />}
            <span className="max-w-[150px] truncate">{laneName(space, target)}</span>
            <Icon name="chevronDown" size={14} />
          </button>
        )}
      >
        {(close) => (
          <>
            <p className="eyebrow px-3.5 pt-1.5 pb-1 !text-[11px]">New songs go to</p>
            <MenuItem icon="inbox" on={target === UNSORTED} onClick={() => (setTarget(UNSORTED), close())}>Unsorted (decide later)</MenuItem>
            <MenuItem icon="alert" on={target === UNSURE} onClick={() => (setTarget(UNSURE), close())}>Not sure</MenuItem>
            <p className="eyebrow mt-1 border-t border-line px-3.5 pt-2 pb-1 !text-[11px]">Moments</p>
            {space.segments.map((g) => (
              <MenuItem key={g.id} icon={g.icon as IconName} on={target === g.id} onClick={() => (setTarget(g.id), close())}>{g.name}</MenuItem>
            ))}
          </>
        )}
      </Menu>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Layout pieces                                                      */
/* ------------------------------------------------------------------ */
export function PageTop({ title, back, right }: { title?: ReactNode; back?: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <div className="mb-4 flex items-center gap-2">
      {back && (
        <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/find"))} className="-ml-2 inline-flex h-9 items-center gap-0.5 rounded-full pr-3 pl-1 text-[16px] font-medium text-sage-700 active:bg-ink/5">
          <Icon name="chevronLeft" size={22} /> {back}
        </button>
      )}
      {title && <h1 className="large-title min-w-0 flex-1 truncate">{title}</h1>}
      {!title && <span className="flex-1" />}
      {right}
    </div>
  );
}

export function Shelf({ title, href, more = "See all", children, note, action }: { title: ReactNode; href?: string; more?: string; children: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-2 flex items-baseline justify-between gap-3 border-t border-ink/10 pt-4">
        <h2 className="shelf-title">
          {href ? (
            <Link href={href} className="inline-flex items-center gap-0.5 hover:opacity-70">
              {title} <Icon name="chevronRight" size={18} className="text-ink-3" />
            </Link>
          ) : (
            title
          )}
        </h2>
        {action}
        {href && !action && (
          <Link href={href} className="shrink-0 text-[15px] font-medium text-sage-700 hover:underline">
            {more}
          </Link>
        )}
      </div>
      {note && <p className="-mt-1 mb-2 text-[13.5px] text-ink-3">{note}</p>}
      {children}
    </section>
  );
}

/** A sideways row of covers that never fights the page's own scrolling. */
export function Row({ children }: { children: ReactNode }) {
  return <div className="no-scrollbar -mx-4 flex snap-x snap-proximity gap-3.5 overflow-x-auto scroll-px-4 px-4 pb-1 md:-mx-6 md:scroll-px-6 md:px-6 [&>*]:snap-start">{children}</div>;
}

export function CoverCard({ c, wide }: { c: Collection; wide?: boolean }) {
  return (
    <Link href={collectionHref(c)} className={cx("group block shrink-0", wide ? "w-full" : "w-[42vw] max-w-[190px] min-w-[140px]")}>
      <span className="block aspect-square overflow-hidden rounded-[10px] bg-sand shadow-[0_0_0_0.5px_rgb(30_34_25/.12)]">
        {c.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.cover} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        ) : (
          <span className="grid h-full w-full place-items-center text-ink-3"><Icon name="music" size={28} /></span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-[14px] font-medium leading-snug">{c.title}</span>
      <span className="block truncate text-[13px] text-ink-3">{[c.by, c.year, c.count && c.kind === "playlist" ? `${c.count} songs` : null].filter(Boolean).join(" · ")}</span>
    </Link>
  );
}

export function ArtistCircle({ a, size = 120 }: { a: Artist; size?: number }) {
  return (
    <Link href={artistHref(a)} className="group block shrink-0 text-center" style={{ width: size }}>
      <span className="mx-auto block overflow-hidden rounded-full bg-sand shadow-[0_0_0_0.5px_rgb(30_34_25/.12)]" style={{ width: size, height: size }}>
        {a.picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.picture} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]" />
        ) : (
          <span className="grid h-full w-full place-items-center text-[28px] font-bold text-ink-3">{a.name.slice(0, 1)}</span>
        )}
      </span>
      <span className="mt-1.5 block truncate text-[14px] font-medium">{a.name}</span>
      {(a.because || a.genre) && <span className="block truncate text-[12.5px] text-ink-3">{a.because ? `Like ${a.because}` : a.genre}</span>}
    </Link>
  );
}

export function ArtistLine({ a }: { a: Artist }) {
  return (
    <Link href={artistHref(a)} className="flex items-center gap-3 py-2 active:bg-ink/5">
      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-sand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.picture ? <img src={a.picture} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="grid h-full w-full place-items-center font-bold text-ink-3">{a.name.slice(0, 1)}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15.5px] font-medium">{a.name}</span>
        <span className="block truncate text-[13px] text-ink-3">Artist{a.genre ? ` · ${a.genre}` : ""}</span>
      </span>
      <Icon name="chevronRight" size={16} className="text-ink-3" />
    </Link>
  );
}

/** A list of songs, Apple Music style: hairlines, numbers if it's a chart, one-tap Add. */
export function SongList({ tracks, numbered, limit, columns }: { tracks: Track[]; numbered?: boolean; limit?: number; columns?: boolean }) {
  const [target] = useTarget();
  const shown = limit ? tracks.slice(0, limit) : tracks;
  return (
    <ol className={cx("hairlist", columns && "lg:grid lg:grid-flow-col lg:grid-cols-2 lg:gap-x-8 lg:[box-shadow:none]")} style={columns ? { gridTemplateRows: `repeat(${Math.ceil(shown.length / 2)}, auto)` } : undefined}>
      {shown.map((t, i) => (
        <li key={t.key + i} className="flex items-center gap-1">
          {numbered && <span className="num w-7 shrink-0 text-center text-[14px] font-semibold text-ink-3">{i + 1}</span>}
          <div className="min-w-0 flex-1">
            <FindRow track={t} queue={tracks} target={target} lang={guessLang(t)} />
          </div>
        </li>
      ))}
    </ol>
  );
}

export function RowsSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className="grid">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <Skeleton className="h-11 w-11 !rounded-[6px]" />
          <div className="flex-1">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CoversSkeleton({ n = 6 }: { n?: number }) {
  return (
    <Row>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="w-[42vw] max-w-[190px] min-w-[140px] shrink-0">
          <Skeleton className="aspect-square w-full !rounded-[10px]" />
          <Skeleton className="mt-2 h-3.5 w-3/4" />
        </div>
      ))}
    </Row>
  );
}

export function Problem({ text }: { text: string }) {
  return <p className="rounded-[12px] bg-ink/[.04] px-4 py-3 text-[14.5px] text-ink-2">{text}</p>;
}

/* ------------------------------------------------------------------ */
/*  An album or playlist, full page                                     */
/* ------------------------------------------------------------------ */
export function CollectionView({ collection: c, tracks, note }: { collection: Collection; tracks: Track[]; note?: ReactNode }) {
  const { space, toast } = useStore();
  const [target] = useTarget();
  const add = useAddTrack();
  const p = usePlayer();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => (q.trim() ? tracks.filter((t) => norm(`${t.title} ${t.artist}`).includes(norm(q))) : tracks), [q, tracks]);
  const fresh = tracks.filter((t) => !findDuplicate(space, t));
  const playable = tracks.filter((t) => t.preview);
  const source = c.source === "sp" ? "Spotify" : c.source === "dz" ? "Deezer" : "Apple Music";
  const addAll = async () => {
    setBusy(true);
    let n = 0;
    for (const t of fresh) if (await add(t, target, { quiet: true, lang: guessLang(t) })) n++;
    setBusy(false);
    toast(`Added ${n} songs to ${laneName(space, target)}`, { tone: "success" });
  };
  return (
    <div>
      <header className="flex flex-col items-center gap-4 text-center md:flex-row md:items-end md:gap-7 md:text-left">
        <span className="w-[min(62vw,260px)] shrink-0 overflow-hidden rounded-[14px] bg-sand shadow-[0_18px_40px_-18px_rgb(30_34_25/.45),0_0_0_0.5px_rgb(30_34_25/.12)] md:w-[240px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.cover ? <img src={c.cover} alt="" className="aspect-square w-full object-cover" /> : <span className="grid aspect-square place-items-center text-ink-3"><Icon name="music" size={40} /></span>}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] leading-tight font-bold tracking-tight md:text-[34px]">{c.title}</h1>
          {c.by && (
            <p className="mt-1 text-[18px] font-medium text-clay-600">
              {c.byId ? <Link href={`/artist/${c.byId}`} className="hover:underline">{c.by}</Link> : c.by}
            </p>
          )}
          <p className="mt-1 text-[13.5px] text-ink-3">
            {[c.kind === "album" ? "Album" : "Playlist", c.year, `${tracks.length} songs`, source].filter(Boolean).join(" · ")}
          </p>
          {note && <p className="mt-1 text-[13.5px] text-ink-3">{note}</p>}
          <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
            <button className="btn btn-secondary btn-sm min-w-[120px]" disabled={!playable.length} onClick={() => p.play(playable, 0, c.title)}>
              <Icon name="play" size={15} /> Play
            </button>
            <button className="btn btn-primary btn-sm min-w-[120px]" disabled={busy || !fresh.length} onClick={addAll}>
              {busy ? <span className="spinner" /> : <Icon name="plus" size={15} />} {fresh.length ? `Add ${fresh.length} to ${laneName(space, target)}` : "All added"}
            </button>
          </div>
        </div>
      </header>
      {tracks.length > 12 && (
        <div className="relative mt-6">
          <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input className="search-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find in ${c.kind === "album" ? "album" : "playlist"}`} aria-label="Find in this list" />
        </div>
      )}
      <div className="mt-4">
        <SongList tracks={shown} numbered={c.kind === "album"} />
        {shown.length === 0 && <p className="py-8 text-center text-ink-3">No match.</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Playlist categories (each one is a live search across millions)   */
/* ------------------------------------------------------------------ */
export const CATEGORIES: { id: string; name: string; q: string; tone: string }[] = [
  { id: "wedding", name: "Wedding", q: "wedding", tone: "#a04f2f" },
  { id: "party", name: "Party hits", q: "party hits", tone: "#c2643c" },
  { id: "dance", name: "Dance", q: "dance hits", tone: "#4f86a3" },
  { id: "love", name: "Love songs", q: "love songs", tone: "#8a5480" },
  { id: "dinner", name: "Dinner", q: "dinner", tone: "#5d6e41" },
  { id: "cocktail", name: "Cocktail & lounge", q: "cocktail lounge", tone: "#b7862c" },
  { id: "french", name: "French", q: "variété française", tone: "#24485a" },
  { id: "arabic", name: "Arabic", q: "arabic hits", tone: "#7e3f27" },
  { id: "lebanese", name: "Lebanese", q: "lebanese", tone: "#a8432f" },
  { id: "armenian", name: "Armenian", q: "armenian", tone: "#6e4f12" },
  { id: "dabke", name: "Dabke & oriental", q: "dabke", tone: "#758a52" },
  { id: "latin", name: "Latin", q: "latin hits", tone: "#c2643c" },
  { id: "80s", name: "80s", q: "80s hits", tone: "#4f86a3" },
  { id: "90s", name: "90s", q: "90s hits", tone: "#8a5480" },
  { id: "2000s", name: "2000s", q: "2000s hits", tone: "#24485a" },
  { id: "rnb", name: "R&B", q: "r&b", tone: "#5f3020" },
  { id: "hiphop", name: "Hip-hop", q: "hip hop hits", tone: "#2a3121" },
  { id: "rock", name: "Rock classics", q: "rock classics", tone: "#7e3f27" },
  { id: "jazz", name: "Jazz", q: "jazz", tone: "#5d6e41" },
  { id: "chill", name: "Chill", q: "chill", tone: "#758a52" },
  { id: "throwback", name: "Throwback", q: "throwback", tone: "#b7862c" },
  { id: "afro", name: "Afro", q: "afrobeats", tone: "#a04f2f" },
  { id: "italian", name: "Italian", q: "italian hits", tone: "#4f86a3" },
  { id: "greek", name: "Greek", q: "greek hits", tone: "#24485a" },
];

export function CategoryTile({ c, href, onClick }: { c: (typeof CATEGORIES)[number]; href?: string; onClick?: () => void }) {
  const cls = "relative block h-[76px] w-full overflow-hidden rounded-[12px] px-3.5 py-3 text-left text-white transition-transform active:scale-[.98] md:h-[96px]";
  const style = { background: `linear-gradient(135deg, ${c.tone}, color-mix(in oklab, ${c.tone} 70%, black))` };
  const label = <span className="text-[16px] font-bold leading-tight">{c.name}</span>;
  return onClick ? <button onClick={onClick} className={cls} style={style}>{label}</button> : <Link href={href ?? "#"} className={cls} style={style}>{label}</Link>;
}

/** Paste a playlist link from anywhere. */
export function LinkBox() {
  const router = useRouter();
  const [v, setV] = useState("");
  const ok = /^https?:\/\/\S+$/.test(v.trim());
  return (
    <form
      className="flex items-center gap-2 rounded-[14px] bg-white p-2 pl-3.5 shadow-[var(--shadow-1)]"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) router.push(`/playlist/link?url=${encodeURIComponent(v.trim())}`);
      }}
    >
      <Icon name="link" size={17} className="shrink-0 text-ink-3" />
      <input className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" value={v} onChange={(e) => setV(e.target.value)} placeholder="Paste a Spotify, Apple Music or Deezer playlist link" aria-label="Playlist link" inputMode="url" />
      <button className="btn btn-primary btn-sm !h-9 shrink-0" disabled={!ok}>Open</button>
    </form>
  );
}

export const COUNTRIES = [
  { cc: "fr", label: "France" },
  { cc: "lb", label: "Lebanon" },
  { cc: "am", label: "Armenian" },
  { cc: "gb", label: "UK" },
  { cc: "us", label: "US" },
  { cc: "world", label: "Worldwide" },
];
export const chartUrl = (cc: string) => (cc === "world" ? "/api/browse?kind=chart" : `/api/music?kind=top&cc=${cc}`);

export function CountryPicker({ cc, onChange }: { cc: string; onChange: (cc: string) => void }) {
  return (
    <div className="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <div className="seg" role="tablist" aria-label="Country">
        {COUNTRIES.map((c) => (
          <button key={c.cc} role="tab" aria-selected={cc === c.cc} onClick={() => onChange(c.cc)}>{c.label}</button>
        ))}
      </div>
    </div>
  );
}
