"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { AddButton, TrackLine } from "./music";
import { Skeleton } from "./skeleton";
import { useStore } from "@/lib/store";
import { bannedMatch, norm, score, type Song, type Lang, type Track } from "@/lib/model";

export interface Suggestion { track: Track; lang: Lang; because: string[]; strength: number; votes: number }

/** Seeds: the best-loved songs of a moment (must-plays and top votes first). */
export function pickSeeds(items: Song[], n = 8) {
  return [...items]
    .filter((i) => !i.unsure || score(i) > 0)
    .sort((a, b) => Number(!!b.must) - Number(!!a.must) || score(b) - score(a) || b.addedAt - a.addedAt)
    .slice(0, n)
    .map((i) => ({ artist: i.track.artist, title: i.track.title, lang: i.lang, weight: i.must ? 1.5 : 1 + Math.max(0, score(i)) * 0.15 }));
}

export function useSuggestions(items: Song[]) {
  const { space } = useStore();
  const [data, setData] = useState<Suggestion[] | null>(null);
  const [sources, setSources] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seeds = useMemo(() => pickSeeds(items), [items]);
  const seedKey = seeds.map((s) => s.artist + s.title).join("|");
  const seq = useRef(0);

  const run = useCallback(async () => {
    if (!seeds.length) {
      setData(null);
      return;
    }
    const n = ++seq.current;
    setBusy(true);
    setErr(null);
    try {
      const exclude = [...space.songs.map((i) => norm(i.track.title) + "|" + norm(i.track.artist)), ...space.banned.map((b) => b.artist ?? b.text)];
      const r = await fetch("/api/suggest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ seeds, exclude, limit: 36 }) });
      const j = await r.json();
      if (n !== seq.current) return;
      if (!r.ok) throw new Error(j.error ?? "No suggestions right now");
      setData(j.suggestions);
      setSources(j.sources ?? []);
    } catch (e) {
      if (n === seq.current) setErr((e as Error).message);
    } finally {
      if (n === seq.current) setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey]);

  useEffect(() => {
    run();
  }, [run]);

  return { data, err, busy, run, seeds, sources };
}

export function SuggestionList({ items, lane, empty, max = 36, label }: { items: Song[]; lane?: string; empty: string; max?: number; label?: string }) {
  const { space } = useStore();
  const { data, err, busy, run, seeds, sources } = useSuggestions(items);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // hide what got added meanwhile
  const inPlan = new Set(space.songs.map((i) => norm(i.track.title) + "|" + norm(i.track.artist)));
  const list = (data ?? []).filter((s) => !hidden.has(s.track.key) && !inPlan.has(norm(s.track.title) + "|" + norm(s.track.artist)) && !bannedMatch(space, s.track)).slice(0, max);
  const queue = list.map((s) => s.track);

  if (!seeds.length) return <p className="rounded-[var(--radius-md)] bg-white/60 px-4 py-5 text-[14.5px] text-ink-3 hairline">{empty}</p>;
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-[13px] text-ink-3">
        <span className="flex-1">
          Based on {seeds.length} {seeds.length === 1 ? "song" : "songs"}: {seeds.slice(0, 3).map((s) => s.title).join(", ")}
          {seeds.length > 3 ? "…" : ""}
        </span>
        <button className="btn btn-ghost btn-sm !h-8" onClick={() => (setHidden(new Set()), run())} disabled={busy}>
          {busy ? <span className="spinner" /> : <Icon name="undo" size={14} />} Refresh
        </button>
      </div>
      {err && <p className="rounded-[var(--radius-md)] bg-brick-50 px-4 py-3 text-[14.5px] text-brick">{err}</p>}
      {busy && !data && (
        <div className="grid gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-2 py-2">
              <Skeleton className="h-12 w-12" />
              <div className="flex-1">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="mt-1.5 h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      )}
      {data && list.length === 0 && !busy && <p className="py-6 text-center text-[14.5px] text-ink-3">Nothing new right now. Add a few more songs and refresh.</p>}
      <div className="-mx-2 grid gap-0.5">
        {list.map((s) => (
          <TrackLine
            key={s.track.key}
            track={s.track}
            queue={queue}
            lang={s.lang}
            sub={<p className="truncate text-[12.5px] text-sage-700">{s.because[0]}{s.votes > 1 ? ` · fits ${s.votes} of your picks` : ""}</p>}
            right={
              <span className="flex items-center gap-1">
                <button className="icon-btn h-9 w-9" aria-label="Not for us" title="Not for us" onClick={() => setHidden((h) => new Set(h).add(s.track.key))}>
                  <Icon name="close" size={16} />
                </button>
                <AddButton track={s.track} lang={s.lang} lane={lane} />
              </span>
            }
          />
        ))}
      </div>
      {sources.length > 0 && list.length > 0 && (
        <p className="mt-3 text-[12px] text-ink-3">
          {label ?? "Suggestions"} from {sources.join(" and ")}&apos;s listening data, matched to Apple Music when you add them.
        </p>
      )}
    </div>
  );
}
