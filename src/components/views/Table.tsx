"use client";

import { useMemo, useState } from "react";
import { Icon } from "../Icon";
import { Face, Menu, MenuItem, cx } from "../ui";
import { Artwork, EnergyDots, LangChip, SectionChips, TagDots, Votes } from "../music";
import { useOpenSong } from "../SongSheet";
import { useActions, useStore } from "@/lib/store";
import { LANGS, MOMENTS, boardById, fmtDur, listById, mapList, score, songMs, type Song } from "@/lib/model";

type Key = "title" | "artist" | "section" | "lang" | "energy" | "votes" | "length" | "added";

/** The whole library as a database: sort, select, bulk-edit. */
export function Table({ filter, board = MOMENTS }: { filter?: (s: Song) => boolean; board?: string }) {
  const { space, update } = useStore();
  const { patch, del } = useActions();
  const openSong = useOpenSong();
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "added", dir: -1 });
  const [sel, setSel] = useState<Set<string>>(new Set());

  const rows = useMemo(() => {
    const xs = filter ? space.songs.filter(filter) : [...space.songs];
    const firstSeg = (s: Song) => {
      const i = space.segments.findIndex((g) => g.songs.includes(s.id));
      return i < 0 ? 999 : i;
    };
    const val = (s: Song): string | number => {
      switch (sort.key) {
        case "title": return s.track.title.toLowerCase();
        case "artist": return s.track.artist.toLowerCase();
        case "section": return firstSeg(s);
        case "lang": return s.lang;
        case "energy": return s.energy;
        case "votes": return score(s);
        case "length": return songMs(s);
        default: return s.addedAt;
      }
    };
    return xs.sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [space, filter, sort]);

  const allOn = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const toggle = (id: string) => setSel((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const ids = [...sel];
  const lists = boardById(space, board).lists;
  const bulkAdd = (id: string) => update((s) => mapList(s, id, (xs) => [...xs, ...ids.filter((x) => !xs.includes(x))]), `added ${ids.length} songs to ${listById(space, id)?.name}`);
  const bulkRemove = (id: string) => update((s) => mapList(s, id, (xs) => xs.filter((x) => !sel.has(x))));
  const bulkPatch = (p: Partial<Song>) => update((s) => ({ ...s, songs: s.songs.map((x) => (sel.has(x.id) ? { ...x, ...p } : x)) }));

  const Th = ({ k, children, className }: { k: Key; children: React.ReactNode; className?: string }) => (
    <th className={cx("px-2 py-2.5 text-left font-semibold", className)}>
      <button className="inline-flex items-center gap-1 hover:text-ink" onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : 1 }))}>
        {children}
        {sort.key === k && <Icon name="chevronDown" size={13} className={sort.dir === 1 ? "rotate-180" : ""} />}
      </button>
    </th>
  );

  return (
    <div>
      {sel.size > 0 && (
        <div className="sticky top-[72px] z-20 mb-3 flex flex-wrap items-center gap-2 rounded-full bg-ink py-1.5 pr-1.5 pl-4 text-ivory shadow-[var(--shadow-3)]" style={{ animation: "toast-in 240ms var(--ease-out) both" }}>
          <span className="num text-[14px] font-semibold">{sel.size} selected</span>
          <span className="flex-1" />
          <Menu trigger={(open) => <button className="btn btn-sm bg-white/12 text-ivory hover:bg-white/20" onClick={open}>Add to…</button>}>
            {(close) => lists.map((g) => <MenuItem key={g.id} icon={g.icon as never} onClick={() => (bulkAdd(g.id), close())}>{g.name}</MenuItem>)}
          </Menu>
          <Menu trigger={(open) => <button className="btn btn-sm bg-white/12 text-ivory hover:bg-white/20" onClick={open}>Remove from</button>}>
            {(close) => lists.map((g) => <MenuItem key={g.id} icon={g.icon as never} onClick={() => (bulkRemove(g.id), close())}>{g.name}</MenuItem>)}
          </Menu>
          <Menu trigger={(open) => <button className="btn btn-sm bg-white/12 text-ivory hover:bg-white/20" onClick={open}>Language</button>}>
            {(close) => LANGS.map((l) => <MenuItem key={l.id} onClick={() => (bulkPatch({ lang: l.id }), close())}>{l.label}</MenuItem>)}
          </Menu>
          <button className="btn btn-sm bg-white/12 text-ivory hover:bg-white/20" onClick={() => bulkPatch({ unsure: true })}>Flag not sure</button>
          <button className="btn btn-sm bg-white/12 text-ivory hover:bg-white/20" onClick={() => bulkPatch({ unsure: false })}>Clear flag</button>
          <button className="btn btn-sm bg-white/12 text-clay-200 hover:bg-white/20" onClick={() => (ids.forEach(del), setSel(new Set()))}>Delete</button>
          <button className="grid h-8 w-8 place-items-center rounded-full text-ivory/70 hover:text-ivory" onClick={() => setSel(new Set())} aria-label="Clear selection"><Icon name="close" size={16} /></button>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-[14px] md:min-w-[920px]">
          <thead className="border-b border-line text-[12.5px] text-ink-3 uppercase tracking-wide">
            <tr>
              <th className="sticky left-0 z-10 w-10 bg-white px-3 py-2.5 md:static"><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(rows.map((r) => r.id)))} className="h-4 w-4 accent-[var(--color-sage-600)]" /></th>
              <th className="hidden w-12 md:table-cell" />
              <Th k="title" className="sticky left-10 z-10 bg-white shadow-[1px_0_0_var(--color-line)] md:static md:shadow-none">Song</Th>
              <Th k="section">Moments</Th>
              <th className="px-2 py-2.5 text-left font-semibold">Tags</th>
              <Th k="lang">Language</Th>
              <Th k="energy">Energy</Th>
              <th className="px-2 py-2.5 text-left font-semibold">Not sure</th>
              <Th k="votes">Votes</Th>
              <Th k="length" className="text-right">Length</Th>
              <Th k="added">Added</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const by = space.people.find((p) => p.id === s.addedBy);
              return (
                <tr key={s.id} className={cx("border-b border-line/70 last:border-0 hover:bg-ivory", sel.has(s.id) ? "bg-sage-50" : "bg-white")}>
                  <td className="sticky left-0 z-10 bg-inherit px-3 md:static"><input type="checkbox" aria-label={`Select ${s.track.title}`} checked={sel.has(s.id)} onChange={() => toggle(s.id)} className="h-4 w-4 accent-[var(--color-sage-600)]" /></td>
                  <td className="hidden py-1.5 md:table-cell"><Artwork track={s.track} size={38} queue={rows.map((r) => r.track)} label="Library" /></td>
                  <td className="sticky left-10 z-10 w-[170px] max-w-[170px] bg-inherit px-2 py-1.5 shadow-[1px_0_0_var(--color-line)] md:static md:w-auto md:max-w-[280px] md:shadow-none">
                    <button className="block max-w-full text-left" onClick={() => openSong(s.id)}>
                      <span className="flex items-center gap-1 truncate font-semibold hover:underline">{s.must && <Icon name="star" size={12} className="shrink-0 fill-ochre text-ochre" />}<span className="truncate">{s.track.title}</span></span>
                      <span className="block truncate text-[13px] text-ink-3">{s.track.artist}</span>
                    </button>
                  </td>
                  <td className="max-w-[220px] px-2"><span className="flex flex-wrap gap-1"><SectionChips song={s} max={3} /></span></td>
                  <td className="max-w-[220px] px-2"><TagDots song={s} /></td>
                  <td className="px-2"><LangChip lang={s.lang} small onChange={(l) => patch(s.id, { lang: l })} /></td>
                  <td className="px-2"><EnergyDots value={s.energy} onChange={(v) => patch(s.id, { energy: v })} /></td>
                  <td className="px-2"><input type="checkbox" checked={!!s.unsure} onChange={() => patch(s.id, { unsure: !s.unsure })} aria-label="Not sure" className="h-4 w-4 accent-[var(--color-ochre)]" /></td>
                  <td className="px-2"><Votes song={s} compact /></td>
                  <td className="num px-2 text-right text-ink-2">{s.track.durationMs ? fmtDur(s.track.durationMs) : "–"}</td>
                  <td className="px-2"><span className="flex items-center gap-1.5 text-[13px] text-ink-3"><Face p={by} size={20} />{new Date(s.addedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span></td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={11} className="py-12 text-center text-ink-3">No songs match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[13px] text-ink-3">{rows.length} of {space.songs.length} songs · tap a column to sort · select rows to edit many at once.</p>
    </div>
  );
}
