"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { cx } from "@/components/ui";
import { Cards } from "@/components/views/Cards";
import { Board } from "@/components/views/Board";
import { Table } from "@/components/views/Table";
import { Tabs } from "@/components/views/Tabs";
import { SectionEditor } from "@/components/SectionEditor";
import { useSearch } from "@/components/Shell";
import { useStore } from "@/lib/store";
import { LANGS, UNSORTED, fmtMin, norm, totalMs, type Lang, type Song } from "@/lib/model";

type View = "cards" | "board" | "table" | "tabs";
const VIEWS: { id: View; label: string; icon: IconName; hint: string }[] = [
  { id: "cards", label: "Cards", icon: "grid", hint: "Sections as playlists" },
  { id: "board", label: "Board", icon: "board", hint: "Drag between sections" },
  { id: "table", label: "Table", icon: "list", hint: "Everything, sortable" },
  { id: "tabs", label: "Tabs", icon: "layers", hint: "One section at a time" },
];

export default function Library() {
  const { space } = useStore();
  const search = useSearch();
  const [view, setViewState] = useState<View>("cards");
  const [tab, setTab] = useState<string>(UNSORTED);
  const [q, setQ] = useState("");
  const [lang, setLang] = useState<Lang | null>(null);
  const [editing, setEditing] = useState(false);

  // each person lands back on the view they used last
  useEffect(() => {
    const u = new URLSearchParams(window.location.search).get("view") as View | null;
    const saved = localStorage.getItem("wm.view") as View | null;
    const v = u ?? saved;
    if (v && VIEWS.some((x) => x.id === v)) setViewState(v);
    const t = localStorage.getItem("wm.tab");
    if (t) setTab(t);
  }, []);
  const setView = useCallback((v: View) => {
    setViewState(v);
    localStorage.setItem("wm.view", v);
    history.replaceState(null, "", `/library?view=${v}`);
  }, []);
  const pickTab = (t: string) => {
    setTab(t);
    localStorage.setItem("wm.tab", t);
  };

  const filter = useMemo(() => {
    const nq = norm(q);
    if (!nq && !lang) return undefined;
    return (s: Song) => (!lang || s.lang === lang) && (!nq || norm(`${s.track.title} ${s.track.artist} ${s.note ?? ""}`).includes(nq));
  }, [q, lang]);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <p className="eyebrow">Library</p>
          <h1 className="display text-[32px] leading-tight md:text-[38px]">
            All the songs <span className="num text-ink-3">{space.songs.length}</span>
          </h1>
          <p className="num text-[14px] text-ink-3">{fmtMin(totalMs(space.songs) / 60_000)} of music · {space.segments.length} sections</p>
        </div>
        <div className="flex rounded-full bg-white p-1 shadow-[var(--shadow-1)]" role="tablist" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v.id} role="tab" aria-selected={view === v.id} title={v.hint} onClick={() => setView(v.id)} className={cx("flex items-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-medium transition-colors md:px-3.5", view === v.id ? "bg-ink text-ivory" : "text-ink-2 hover:text-ink")}>
              <Icon name={v.icon} size={15} />
              <span className={view === v.id ? "" : "hidden sm:inline"}>{v.label}</span>
            </button>
          ))}
        </div>
      </div>

      {view !== "cards" && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 md:max-w-xs">
            <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
            <input className="field !h-10 !rounded-full !pl-10 text-[14.5px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by song, artist, note" aria-label="Filter" />
          </div>
          <div className="scroll-x flex gap-1.5">
            {LANGS.map((l) => (
              <button key={l.id} className="chip !h-9 !text-[13.5px]" data-on={lang === l.id} onClick={() => setLang(lang === l.id ? null : l.id)}>
                <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                {l.short}
              </button>
            ))}
          </div>
          <span className="flex-1" />
          <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>
            <Icon name="edit" size={15} /> Sections
          </button>
          <button className="btn btn-accent btn-sm" onClick={() => search.open(view === "tabs" ? tab : undefined)}>
            <Icon name="plus" size={15} /> Add songs
          </button>
        </div>
      )}

      <div key={view} style={{ animation: "fade 220ms var(--ease-out) both" }}>
        {view === "cards" && <Cards onEdit={() => setEditing(true)} />}
        {view === "board" && <Board filter={filter} />}
        {view === "table" && <Table filter={filter} />}
        {view === "tabs" && <Tabs tab={tab} setTab={pickTab} filter={filter} />}
      </div>
      <SectionEditor open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}
