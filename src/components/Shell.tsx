"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Face, Sheet, Toasts, cx } from "./ui";
import { AddButton, TrackLine } from "./music";
import { useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { STARTERS } from "@/lib/defaults";
import { lanes } from "@/lib/model";
import { guessLang } from "@/lib/lang";
import { LANG, TONES, TONE_BG, UNSORTED, laneName, laneSongs, uid, type Person, type Tone, type Track } from "@/lib/model";
import { SongSheetProvider } from "./SongSheet";
import { TriageProvider } from "./Triage";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/library", label: "Library", icon: "layers" },
  { href: "/discover", label: "Discover", icon: "sparkle" },
  { href: "/sheet", label: "DJ sheet", icon: "file" },
  { href: "/team", label: "Team", icon: "users" },
];
const isOn = (href: string, path: string) => (href === "/" ? path === "/" : href === "/library" ? path.startsWith("/library") || path.startsWith("/p/") : path.startsWith(href));

/* ------------------------------------------------------------------ */
const SearchCtx = createContext<{ open: (segment?: string, q?: string) => void }>({ open: () => {} });
export const useSearch = () => useContext(SearchCtx);

export function Shell({ children }: { children: ReactNode }) {
  const { ready, me, space, sync } = useStore();
  const path = usePathname();
  const [search, setSearch] = useState<{ open: boolean; segment?: string; q?: string }>({ open: false });
  const open = useCallback((segment?: string, q?: string) => setSearch({ open: true, segment, q }), []);
  const segFromPath = path.startsWith("/p/") ? decodeURIComponent(path.split("/")[2]) : undefined;
  const pending = laneSongs(space, UNSORTED).length;

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        open(segFromPath);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, segFromPath]);

  const wide = path.startsWith("/library");
  if (path === "/join") return <>{children}</>;
  if (!ready) return <Splash />;
  if (!me) return <WhoAreYou />;

  return (
    <SearchCtx.Provider value={{ open }}>
      <SongSheetProvider>
      <TriageProvider>
      <div className="min-h-svh bg-paper pb-[calc(150px+env(safe-area-inset-bottom))] md:pb-28">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-ivory/85 backdrop-blur-md print:hidden">
          <div className={cx("mx-auto flex h-16 items-center gap-3 px-4 md:px-6", wide ? "max-w-[1800px]" : "max-w-6xl")}>
            <Link href="/" className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-sage-700 text-ivory">
                <Icon name="music" size={18} />
              </span>
              <span className="display hidden text-[20px] leading-none sm:block">{space.title}</span>
            </Link>
            <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main">
              {NAV.map((n) => {
                const on = isOn(n.href, path);
                return (
                  <Link key={n.href} href={n.href} aria-current={on ? "page" : undefined} className={cx("relative rounded-full px-3.5 py-2 text-[15px] font-medium transition-colors", on ? "bg-ink text-ivory" : "text-ink-2 hover:bg-ink/5 hover:text-ink")}>
                    {n.label}
                    {n.href === "/library" && pending > 0 && <span className="num ml-1.5 rounded-full bg-ochre px-1.5 text-[11px] font-bold text-white">{pending}</span>}
                  </Link>
                );
              })}
            </nav>
            <div className="ml-auto flex items-center gap-2">
              <SyncDot state={sync} />
              <button className="btn btn-sm btn-accent" onClick={() => open(segFromPath)}>
                <Icon name="search" size={16} />
                <span className="hidden sm:inline">Find songs</span>
                <kbd className="hidden rounded bg-white/20 px-1.5 text-[11px] lg:inline">/</kbd>
              </button>
              <Link href="/team" aria-label="You and the team">
                <Face p={me} size={34} />
              </Link>
            </div>
          </div>
        </header>
        <main className={cx("mx-auto overflow-x-clip px-4 pt-6 md:px-6 md:pt-8", wide ? "max-w-[1800px]" : "max-w-6xl")}>{children}</main>
        <PlayerBar />
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ivory/95 backdrop-blur-md md:hidden print:hidden" aria-label="Main">
          <div className="grid grid-cols-5">
            {NAV.map((n) => {
              const on = isOn(n.href, path);
              return (
                <Link key={n.href} href={n.href} className={cx("relative flex h-16 flex-col items-center justify-center gap-0.5 text-[11.5px] font-medium", on ? "text-sage-700" : "text-ink-3")}>
                  <Icon name={n.icon} size={21} />
                  {n.label}
                  {n.href === "/library" && pending > 0 && <span className="num absolute top-2 right-[calc(50%-20px)] rounded-full bg-ochre px-1.5 text-[10px] font-bold text-white">{pending}</span>}
                </Link>
              );
            })}
          </div>
        </nav>
        <SearchSheet state={search} onClose={() => setSearch({ open: false })} />
        <Toasts />
      </div>
      </TriageProvider>
      </SongSheetProvider>
    </SearchCtx.Provider>
  );
}

function SyncDot({ state }: { state: string }) {
  const map: Record<string, [string, string]> = {
    saved: ["bg-sage-500", "Saved for everyone"],
    saving: ["bg-ochre animate-pulse", "Saving…"],
    loading: ["bg-ink-3 animate-pulse", "Loading…"],
    offline: ["bg-brick", "Can't reach the server, will retry"],
    local: ["bg-clay-400", "Saved on this device only (shared storage isn't set up)"],
  };
  const [c, t] = map[state] ?? map.saved;
  return (
    <span className="hidden items-center gap-1.5 text-[12.5px] text-ink-3 lg:inline-flex" title={t}>
      <span className={cx("h-2 w-2 rounded-full", c)} />
      {state === "local" ? "This device" : state === "offline" ? "Offline" : state === "saving" ? "Saving" : "Synced"}
    </span>
  );
}

function Splash() {
  return (
    <div className="grid min-h-svh place-items-center bg-paper">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-sage-700 text-ivory" style={{ animation: "pop 400ms var(--ease-spring) both" }}>
        <Icon name="music" size={22} />
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Who are you? (pick yourself, or join)                              */
/* ------------------------------------------------------------------ */
function WhoAreYou() {
  const { space, update, setMe } = useStore();
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [tone, setTone] = useState<Tone>(TONES[space.people.length % TONES.length]);
  const [adding, setAdding] = useState(space.people.length === 0);
  const first = space.people.length === 0;

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const p: Person = { id: uid(), name: n, tag: tag.trim() || undefined, tone, joinedAt: Date.now() };
    update((s) => ({ ...s, people: [...s.people, p] }));
    setMe(p.id);
  };

  return (
    <div className="grid min-h-svh place-items-center bg-grain-sage px-4 py-10">
      <div className="w-full max-w-[440px] rounded-[var(--radius-xl)] bg-ivory p-6 shadow-[var(--shadow-3)] md:p-8" style={{ animation: "modal-in 400ms var(--ease-out) both" }}>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-sage-700 text-ivory">
          <Icon name="music" size={20} />
        </span>
        <h1 className="display mt-4 text-[32px] leading-tight">{first ? "Let's set up the wedding music" : "Who's this?"}</h1>
        <p className="mt-1.5 text-[15.5px] text-ink-2">
          {first ? "Add yourself first. Everyone else adds themselves from the same link." : "Pick yourself so everyone knows who added and voted for what."}
        </p>
        {!adding && (
          <div className="mt-5 grid gap-2">
            {space.people.map((p) => (
              <button key={p.id} onClick={() => setMe(p.id)} className="press flex items-center gap-3 rounded-[var(--radius-md)] bg-white px-3 py-2.5 text-left shadow-[var(--shadow-1)] hover:shadow-[var(--shadow-2)]">
                <Face p={p} size={36} />
                <span className="flex-1">
                  <span className="block font-semibold">{p.name}</span>
                  {p.tag && <span className="block text-[13.5px] text-ink-3">{p.tag}</span>}
                </span>
                <Icon name="chevronRight" className="text-ink-3" />
              </button>
            ))}
            <button className="btn btn-ghost mt-1" onClick={() => setAdding(true)}>
              <Icon name="plus" size={16} /> I'm new here
            </button>
          </div>
        )}
        {adding && (
          <form onSubmit={join} className="mt-5 grid gap-4">
            <label>
              <span className="label">Your name</span>
              <input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Marc" maxLength={40} />
            </label>
            <label>
              <span className="label">Your role at the wedding <span className="font-normal text-ink-3">(optional)</span></span>
              <input className="field" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Maid of honor, bride, DJ…" maxLength={40} />
            </label>
            <div>
              <span className="label">Colour</span>
              <div className="flex gap-2">
                {TONES.map((t) => (
                  <button key={t} type="button" onClick={() => setTone(t)} aria-label={t} aria-pressed={tone === t} className={cx("h-9 w-9 rounded-full transition-transform", tone === t ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "hover:scale-105")} style={{ background: TONE_BG[t] }} />
                ))}
              </div>
            </div>
            <div className="mt-1 flex gap-2">
              {!first && (
                <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>
                  Back
                </button>
              )}
              <button className="btn btn-primary flex-1" disabled={!name.trim()}>
                {first ? "Start" : "Join"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Player bar                                                         */
/* ------------------------------------------------------------------ */
function PlayerBar() {
  const p = usePlayer();
  const t = p.current;
  const [apple, setApple] = useState<boolean | null>(null);
  useEffect(() => {
    import("@/lib/musickit").then((m) => m.appleConfigured()).then(setApple);
  }, []);
  if (!t) return null;
  return (
    <div className="fixed inset-x-2 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 md:inset-x-auto md:right-6 md:bottom-5 md:left-1/2 md:w-[min(720px,calc(100vw-48px))] md:-translate-x-1/2 print:hidden" style={{ animation: "toast-in 320ms var(--ease-out) both" }}>
      <div className="relative overflow-hidden rounded-[var(--radius-lg)] bg-ink text-ivory shadow-[var(--shadow-3)]">
        <button
          className="absolute inset-x-0 top-0 h-1.5 cursor-pointer bg-white/10"
          aria-label="Seek"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            p.seek((e.clientX - r.left) / r.width);
          }}
        >
          <span className="block h-full bg-clay-300 transition-[width] duration-200" style={{ width: `${p.progress * 100}%` }} />
        </button>
        <div className="flex items-center gap-3 px-3 pt-3.5 pb-2.5">
          {t.artwork ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={t.artwork} alt="" className="h-11 w-11 rounded-[8px] object-cover" />
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-[8px] bg-white/10">
              <Icon name="music" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14.5px] font-semibold leading-tight">{t.title}</p>
            <p className="truncate text-[13px] text-ivory/60">
              {t.artist}
              {p.label ? ` · ${p.label}` : ""}
              {p.queue.length > 1 ? ` · ${p.index + 1}/${p.queue.length}` : ""}
            </p>
          </div>
          <span className="hidden text-[12px] text-ivory/50 sm:block">
            {p.full && t.appleId ? "Apple Music" : "30 s preview"}
            {!p.full && apple && (
              <button className="ml-2 underline decoration-ivory/30 underline-offset-2 hover:text-ivory" onClick={() => p.connectApple()}>
                Play full songs
              </button>
            )}
          </span>
          <button className="grid h-10 w-10 place-items-center rounded-full text-ivory/80 hover:bg-white/10 hover:text-ivory disabled:opacity-30" onClick={p.prev} aria-label="Previous" disabled={p.index === 0 && p.time < 3}>
            <Icon name="prev" size={18} className="fill-current" />
          </button>
          <button className="grid h-11 w-11 place-items-center rounded-full bg-ivory text-ink hover:scale-105 active:scale-95 transition-transform" onClick={() => p.toggle()} aria-label={p.playing ? "Pause" : "Play"}>
            <Icon name={p.playing ? "pause" : "play"} size={18} className="fill-current" />
          </button>
          <button className="grid h-10 w-10 place-items-center rounded-full text-ivory/80 hover:bg-white/10 hover:text-ivory disabled:opacity-30" onClick={p.next} aria-label="Next" disabled={p.index >= p.queue.length - 1}>
            <Icon name="next" size={18} className="fill-current" />
          </button>
          {t.url && (
            <a href={t.url} target="_blank" rel="noopener noreferrer" className="hidden h-10 w-10 place-items-center rounded-full text-ivory/70 hover:bg-white/10 hover:text-ivory sm:grid" aria-label="Open in Apple Music" title="Open in Apple Music">
              <Icon name="external" size={17} />
            </a>
          )}
          <button className="grid h-10 w-10 place-items-center rounded-full text-ivory/60 hover:bg-white/10 hover:text-ivory" onClick={p.stop} aria-label="Close player">
            <Icon name="close" size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Find songs                                                         */
/* ------------------------------------------------------------------ */
function SearchSheet({ state, onClose }: { state: { open: boolean; segment?: string; q?: string }; onClose: () => void }) {
  const { space } = useStore();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Track[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [segment, setSegment] = useState<string | undefined>(state.segment);
  const lanesList = lanes(space);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!state.open) return;
    setSegment(state.segment);
    setQ(state.q ?? "");
    if (!state.q) setRes(null);
  }, [state.open, state.segment, state.q]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setRes(null);
      setErr(null);
      return;
    }
    const n = ++seq.current;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}&cc=${space.settings.country}`);
        const j = await r.json();
        if (n !== seq.current) return;
        if (!r.ok) throw new Error(j.error ?? "Search failed");
        setRes(j.tracks);
        setErr(null);
      } catch (e) {
        if (n === seq.current) setErr(String((e as Error).message ?? e));
      } finally {
        if (n === seq.current) setBusy(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [q, space.settings.country]);

  const starters = STARTERS.filter((s) => !segment || s.segment === segment || STARTERS.filter((x) => x.segment === segment).length < 2).slice(0, 14);

  return (
    <Sheet open={state.open} onClose={onClose} wide title="Find songs" subtitle={segment ? `Adding to ${laneName(space, segment)}` : "Search Apple Music, or paste a song link. Pick where it goes with Add."}>
      <div className="sticky top-0 z-10 -mx-1 bg-ivory px-1 pb-3">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
          <input
            ref={input}
            autoFocus
            className="field !h-12 !rounded-full !pl-11 text-[16px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Song, artist, or an Apple Music link"
            aria-label="Search Apple Music"
          />
          {busy && <span className="spinner absolute top-1/2 right-4 -translate-y-1/2 text-ink-3" />}
        </div>
        <div className="scroll-x mt-2.5 flex gap-1.5">
          <button className="chip !h-8 !text-[13px]" data-on={!segment} onClick={() => setSegment(undefined)}>
            Choose per song
          </button>
          {lanesList.map((s) => (
            <button key={s.id} className="chip !h-8 !text-[13px]" data-on={segment === s.id} onClick={() => setSegment(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>
      {err && <p className="rounded-[var(--radius-md)] bg-brick-50 px-4 py-3 text-[14.5px] text-brick">Apple Music search didn&apos;t answer ({err}). Try again in a moment.</p>}
      {!res && !err && (
        <div>
          <p className="eyebrow mt-2 mb-2">Ideas to start from</p>
          <div className="flex flex-wrap gap-2">
            {starters.map((s) => (
              <button key={s.q} className="chip" onClick={() => setQ(s.q)}>
                <span className="h-2 w-2 rounded-full" style={{ background: LANG[s.lang].color }} />
                {s.label}
              </button>
            ))}
          </div>
          <p className="mt-6 text-[14px] text-ink-3">
            Tip: in Apple Music, tap ··· on a song, then Share, then Copy Link, and paste it here.
          </p>
        </div>
      )}
      {res && res.length === 0 && <p className="py-8 text-center text-ink-3">Nothing on Apple Music for “{q}”.</p>}
      {res && res.length > 0 && (
        <div className="-mx-2 grid gap-0.5">
          {res.map((t) => (
            <TrackLine key={t.key} track={t} queue={res} lang={guessLang(t)} right={<AddButton track={t} lane={segment} />} />
          ))}
        </div>
      )}
    </Sheet>
  );
}
