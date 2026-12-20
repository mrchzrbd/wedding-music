"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { Menu, MenuItem, cx } from "@/components/ui";
import { FindRow, useTarget } from "@/components/music";
import { useSuggestions } from "@/components/Suggest";
import { Skeleton } from "@/components/skeleton";
import { useStore } from "@/lib/store";
import { useAppleSearch } from "@/lib/useAppleSearch";
import { guessLang } from "@/lib/lang";
import { CHARTS, STARTERS } from "@/lib/defaults";
import { LANG, UNSORTED, UNSURE, bannedMatch, laneName, laneSongs, listById, norm, type Track } from "@/lib/model";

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
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-16 z-20 -mx-4 bg-paper/95 px-4 pt-1 pb-3 backdrop-blur-md md:-mx-6 md:px-6">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
          <input
            ref={input}
            className="field !h-13 !rounded-full !pl-11 !pr-11 text-[16.5px] shadow-[var(--shadow-1)]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQ("")}
            placeholder="Song or artist"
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
        <section className="mt-1">
          {err && <p className="rounded-[var(--radius-md)] bg-brick-50 px-4 py-3 text-[14.5px] text-brick">Apple Music didn&apos;t answer. Try again in a moment.</p>}
          {!res && !err && <Rows />}
          {res && res.length === 0 && <p className="py-10 text-center text-ink-3">Nothing on Apple Music for “{q}”. Check the spelling, or try the artist&apos;s name.</p>}
          {res && res.length > 0 && (
            <div className="-mx-2 grid">
              {res.map((t) => (
                <FindRow key={t.key} track={t} queue={res} target={target} lang={guessLang(t)} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <Browse target={target} onSearch={(x) => setQ(x)} />
      )}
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

/** What to show before typing: songs like yours, ideas, charts. */
function Browse({ target, onSearch }: { target: string; onSearch: (q: string) => void }) {
  const { space } = useStore();
  const seg = space.segments.find((g) => g.id === target);
  const base = seg && seg.songs.length ? laneSongs(space, seg.id) : space.songs;
  const ideas = useMemo(() => {
    const mine = STARTERS.filter((s) => s.segment === target);
    return [...mine, ...STARTERS.filter((s) => s.segment !== target)].slice(0, 10);
  }, [target]);
  return (
    <div className="grid gap-8">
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
      <Like songs={base} target={target} title={seg && seg.songs.length ? `Like what's in ${seg.name}` : "Like what you've added"} />
      <Charts target={target} />
    </div>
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
    fetch(`/api/charts?cc=${cc}`)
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
  const shown = rows ? (all ? rows : rows.slice(0, 8)) : null;
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="mr-1 text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Top songs this week</h2>
        {CHARTS.map((c) => (
          <button key={c.cc} className={cx("chip !h-8 !text-[13px]")} data-on={cc === c.cc} onClick={() => (setCc(c.cc), setAll(false))}>
            {c.label}
          </button>
        ))}
      </div>
      {err && <p className="py-4 text-[14.5px] text-ink-3">Charts aren&apos;t loading right now.</p>}
      {!shown && !err && <Rows n={5} />}
      {shown && (
        <>
          <ol className="-mx-2 grid">
            {shown.map((t, i) => (
              <li key={t.key} className="flex items-center">
                <span className="num w-6 shrink-0 text-right text-[13px] font-semibold text-ink-3">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <FindRow track={t} queue={rows!} target={target} lang={guessLang(t)} />
                </div>
              </li>
            ))}
          </ol>
          {!all && rows && rows.length > 8 && (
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
