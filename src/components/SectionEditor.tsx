"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { Sheet } from "./ui";
import { useStore } from "@/lib/store";
import { DEFAULT_SEGMENTS } from "@/lib/defaults";
import { clockAdd, uid, type Segment } from "@/lib/model";

const ICONS: IconName[] = ["ring", "sun", "sparkle", "fork", "heart", "gift", "music", "users", "bolt", "moon", "disc", "star", "camera", "clock"];

/** Add, rename, reorder and remove sections. Times are optional detail. */
export function SectionEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { space, update } = useStore();
  const [rows, setRows] = useState<Segment[]>(space.segments);
  useEffect(() => {
    if (open) setRows(space.segments);
  }, [open, space.segments]);

  const set = (i: number, p: Partial<Segment>) => setRows((r) => r.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (i: number, d: number) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const n = [...r];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const save = () => {
    const clean = rows.filter((r) => r.name.trim()).map((r) => ({ ...r, name: r.name.trim(), minutes: Math.max(1, Math.round(r.minutes) || 1) }));
    // keep each section's live song list (someone may have added songs meanwhile)
    update((s) => ({ ...s, segments: clean.map((r) => ({ ...r, songs: s.segments.find((g) => g.id === r.id)?.songs ?? r.songs })) }), "edited the sections");
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      wide
      title="Sections"
      subtitle="Removing a section keeps its songs in the library (they go back to Unsorted if they're nowhere else)."
      footer={
        <div className="flex items-center gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => setRows([...rows, ...DEFAULT_SEGMENTS.filter((d) => !rows.some((r) => r.id === d.id)).map((d) => ({ ...d, songs: [] }))])}>
            Restore removed defaults
          </button>
          <span className="flex-1" />
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save}>
            Save
          </button>
        </div>
      }
    >
      <ol className="grid gap-2">
        {rows.map((s, i) => (
          <li key={s.id} className="card p-3">
            <div className="flex items-center gap-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-100 text-sage-700">
                <Icon name={s.icon as IconName} size={17} />
              </span>
              <input className="field !h-10 flex-1 font-semibold" value={s.name} onChange={(e) => set(i, { name: e.target.value })} aria-label="Name" />
              <button className="icon-btn h-9 w-9" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                <Icon name="chevronDown" className="rotate-180" />
              </button>
              <button className="icon-btn h-9 w-9" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">
                <Icon name="chevronDown" />
              </button>
              <button className="icon-btn h-9 w-9 hover:!text-brick" onClick={() => setRows((r) => r.filter((_, k) => k !== i))} aria-label={`Remove ${s.name}`}>
                <Icon name="trash" size={16} />
              </button>
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-[13.5px] text-ink-3 select-none">
                Icon, time and length <span className="num">({s.start}–{clockAdd(s.start, s.minutes)})</span>
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <label className="text-[13px] text-ink-3">
                  Icon
                  <select className="field !h-10 mt-1" value={s.icon} onChange={(e) => set(i, { icon: e.target.value })}>
                    {ICONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[13px] text-ink-3">
                  Starts
                  <input type="time" className="field !h-10 mt-1" value={s.start} onChange={(e) => set(i, { start: e.target.value })} />
                </label>
                <label className="text-[13px] text-ink-3">
                  Minutes of music
                  <input type="number" min={1} max={600} className="field !h-10 mt-1" value={s.minutes} onChange={(e) => set(i, { minutes: Number(e.target.value) })} />
                </label>
              </div>
              <textarea className="field mt-2 !min-h-[56px] text-[14.5px]" value={s.mood} onChange={(e) => set(i, { mood: e.target.value })} placeholder="The vibe, for everyone adding songs" />
            </details>
          </li>
        ))}
      </ol>
      <button
        className="btn btn-secondary mt-3 w-full"
        onClick={() => setRows((r) => [...r, { id: uid(), name: "New section", start: "20:00", minutes: 30, energy: [3, 4], icon: "music", mood: "", songs: [] }])}
      >
        <Icon name="plus" size={16} /> Add a section
      </button>
    </Sheet>
  );
}
