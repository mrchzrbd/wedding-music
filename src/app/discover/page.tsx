"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { cx } from "@/components/ui";
import { AddButton, TrackLine } from "@/components/music";
import { SuggestionList } from "@/components/Suggest";
import { Skeleton } from "@/components/skeleton";
import { useSearch } from "@/components/Shell";
import { useStore } from "@/lib/store";
import { CHARTS, STARTERS } from "@/lib/defaults";
import { LANG, LANGS, laneSongs, type Lang, type Track } from "@/lib/model";

type Tab = "foryou" | "charts" | "ideas";

export default function Discover() {
  const [tab, setTab] = useState<Tab>("foryou");
  return (
    <div>
      <p className="eyebrow">Discover</p>
      <h1 className="display text-[36px] leading-tight md:text-[44px]">Find the next great song</h1>
      <p className="mt-1 max-w-2xl text-[16px] text-ink-2">Suggestions grow from what the team already loves. Charts show what Lebanon, Armenia and France are playing this week.</p>
      <div className="mt-5 mb-6 inline-flex rounded-full bg-white p-1 shadow-[var(--shadow-1)]" role="tablist">
        {(
          [
            ["foryou", "For us"],
            ["charts", "Charts"],
            ["ideas", "Ideas by moment"],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx("rounded-full px-4 py-2 text-[14.5px] font-medium transition-colors", tab === k ? "bg-ink text-ivory" : "text-ink-2 hover:text-ink")}>
            {l}
          </button>
        ))}
      </div>
      {tab === "foryou" && <ForYou />}
      {tab === "charts" && <Charts />}
      {tab === "ideas" && <Ideas />}
    </div>
  );
}

function ForYou() {
  const { space } = useStore();
  const [seg, setSeg] = useState<string>("all");
  const [lang, setLang] = useState<Lang | "all">("all");
  const items = useMemo(() => (seg === "all" ? space.songs : laneSongs(space, seg)).filter((i) => lang === "all" || i.lang === lang), [space, seg, lang]);
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <aside className="grid min-w-0 content-start gap-5">
        <div>
          <p className="eyebrow mb-2">Grow from</p>
          <div className="flex flex-wrap gap-1.5 lg:flex-col lg:items-stretch">
            <button className="chip !justify-start" data-on={seg === "all"} onClick={() => setSeg("all")}>
              The whole library
            </button>
            {space.segments.map((s) => (
              <button key={s.id} className="chip !justify-start" data-on={seg === s.id} onClick={() => setSeg(s.id)}>
                {s.name}
                <span className="num ml-auto pl-2 text-[12px] opacity-60">{s.songs.length}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="eyebrow mb-2">Language</p>
          <div className="flex flex-wrap gap-1.5">
            <button className="chip !h-8 !text-[13px]" data-on={lang === "all"} onClick={() => setLang("all")}>
              All
            </button>
            {LANGS.slice(0, 4).map((l) => (
              <button key={l.id} className="chip !h-8 !text-[13px]" data-on={lang === l.id} onClick={() => setLang(l.id)}>
                <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                {l.short}
              </button>
            ))}
          </div>
        </div>
      </aside>
      <section className="min-w-0">
        <SuggestionList key={seg + lang} items={items} lane={seg === "all" ? undefined : seg} empty="Add a few songs you love (in this moment or language) and suggestions will grow from them." />
      </section>
    </div>
  );
}

function Charts() {
  const { space } = useStore();
  const [cc, setCc] = useState("lb");
  const [rows, setRows] = useState<Track[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    setRows(null);
    setErr(null);
    fetch(`/api/charts?cc=${cc}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        if (!off) setRows(j.tracks);
      })
      .catch((e) => !off && setErr(e.message));
    return () => {
      off = true;
    };
  }, [cc]);
  const chart = CHARTS.find((c) => c.cc === cc)!;
  return (
    <div>
      <div className="scroll-x mb-4 flex gap-1.5">
        {CHARTS.map((c) => (
          <button key={c.cc} className="chip" data-on={cc === c.cc} onClick={() => setCc(c.cc)}>
            <span className="h-2 w-2 rounded-full" style={{ background: LANG[c.lang].color }} />
            {c.label}
          </button>
        ))}
      </div>
      <p className="mb-3 text-[14px] text-ink-3">Apple Music · most played in {chart.label} this week. Tap the cover to listen.</p>
      {err && <p className="rounded-[var(--radius-md)] bg-brick-50 px-4 py-3 text-[14.5px] text-brick">{err}</p>}
      {!rows && !err && (
        <div className="grid gap-2">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      )}
      {rows && (
        <ol className="-mx-2 grid gap-0.5 md:grid-cols-2 md:gap-x-4">
          {rows.map((t, i) => (
            <li key={t.key} className="flex items-center">
              <span className="num w-7 shrink-0 text-right text-[13px] font-semibold text-ink-3">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <TrackLine track={t} queue={rows} right={<AddButton track={t} compact={false} />} />
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-[12.5px] text-ink-3">Language tags are a guess for chart songs: change them with one tap once added. Current country for search: {space.settings.country.toUpperCase()}.</p>
    </div>
  );
}

function Ideas() {
  const { space } = useStore();
  const search = useSearch();
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {space.segments.map((s) => {
        const ideas = STARTERS.filter((x) => x.segment === s.id);
        return (
          <section key={s.id} className="card p-4">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold">
              <Icon name={s.icon as never} size={17} className="text-ink-3" /> {s.name}
            </h3>
            <p className="mt-0.5 text-[13.5px] text-ink-3">{s.mood}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {ideas.map((x) => (
                <button key={x.q} className="chip !h-8 !text-[13px]" onClick={() => search.open(s.id, x.q)}>
                  <span className="h-2 w-2 rounded-full" style={{ background: LANG[x.lang].color }} />
                  {x.label}
                </button>
              ))}
              <button className="chip !h-8 !text-[13px]" onClick={() => search.open(s.id)}>
                <Icon name="search" size={14} /> Search
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
