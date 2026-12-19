"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { Modal, Sheet, cx } from "./ui";
import { useStore } from "@/lib/store";
import { ENERGY, clockAdd, uid, type Segment } from "@/lib/model";

export const SECTION_ICONS: IconName[] = ["music", "ring", "sun", "sparkle", "fork", "heart", "gift", "users", "bolt", "moon", "disc", "star", "camera", "clock", "wave", "globe"];

/** Every edit to sections, live and shared. */
export function useSections() {
  const { update, space } = useStore();
  return useMemo(() => {
    const patch = (id: string, p: Partial<Segment>) => update((s) => ({ ...s, segments: s.segments.map((g) => (g.id === id ? { ...g, ...p } : g)) }));
    const move = (id: string, d: number) =>
      update((s) => {
        const i = s.segments.findIndex((g) => g.id === id), j = i + d;
        if (i < 0 || j < 0 || j >= s.segments.length) return s;
        const n = [...s.segments];
        [n[i], n[j]] = [n[j], n[i]];
        return { ...s, segments: n };
      });
    const add = (name: string, after?: string) => {
      const last = space.segments[space.segments.length - 1];
      const g: Segment = { id: uid(), name, icon: "music", mood: "", start: last ? clockAdd(last.start, last.minutes) : "20:00", minutes: 30, energy: [3, 4], songs: [] };
      update((s) => {
        const i = after ? s.segments.findIndex((x) => x.id === after) : -1;
        const segs = i >= 0 ? [...s.segments.slice(0, i + 1), g, ...s.segments.slice(i + 1)] : [...s.segments, g];
        return { ...s, segments: segs };
      }, `created the section “${name}”`);
      return g.id;
    };
    const remove = (id: string) => {
      const name = space.segments.find((g) => g.id === id)?.name;
      update((s) => ({ ...s, segments: s.segments.filter((g) => g.id !== id) }), `deleted the section “${name}”`);
    };
    return { patch, move, add, remove };
  }, [update, space.segments]);
}

/** Click to rename, Enter to save, Escape to cancel. */
export function InlineName({ value, onSave, className }: { value: string; onSave: (v: string) => void; className?: string }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(value);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setV(value), [value]);
  useEffect(() => {
    if (edit) ref.current?.select();
  }, [edit]);
  if (!edit)
    return (
      <button className={cx("min-w-0 truncate rounded-md px-1 -mx-1 text-left hover:bg-white/70", className)} onClick={() => setEdit(true)} title="Click to rename">
        {value}
      </button>
    );
  const done = () => {
    setEdit(false);
    if (v.trim() && v.trim() !== value) onSave(v.trim());
    else setV(value);
  };
  return (
    <input
      ref={ref}
      className={cx("field !h-8 min-w-0 flex-1 !px-2 font-semibold", className)}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === "Enter") done();
        if (e.key === "Escape") {
          setV(value);
          setEdit(false);
        }
      }}
      aria-label="Section name"
    />
  );
}

/** All the settings of one section, saved as you type. */
export function SectionDetails({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { space } = useStore();
  const { patch, remove } = useSections();
  const seg = space.segments.find((g) => g.id === id);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Sheet open={!!seg} onClose={onClose} title={seg?.name ?? ""} subtitle="Changes save straight away for everyone.">
        {seg && (
          <div className="grid gap-5">
            <label>
              <span className="label">Name</span>
              <input className="field" value={seg.name} onChange={(e) => patch(seg.id, { name: e.target.value })} />
            </label>
            <div>
              <span className="label">Icon</span>
              <div className="flex flex-wrap gap-1.5">
                {SECTION_ICONS.map((ic) => (
                  <button key={ic} onClick={() => patch(seg.id, { icon: ic })} aria-label={ic} aria-pressed={seg.icon === ic} className={cx("grid h-10 w-10 place-items-center rounded-full transition-colors", seg.icon === ic ? "bg-sage-700 text-ivory" : "bg-white text-ink-2 shadow-[var(--shadow-1)] hover:text-ink")}>
                    <Icon name={ic} size={17} />
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="label">Starts at</span>
                <input type="time" className="field" value={seg.start} onChange={(e) => e.target.value && patch(seg.id, { start: e.target.value })} />
              </label>
              <label>
                <span className="label">Minutes of music</span>
                <input type="number" min={1} max={720} className="field" value={seg.minutes} onChange={(e) => patch(seg.id, { minutes: Math.max(1, Math.min(720, Number(e.target.value) || 1)) })} />
              </label>
            </div>
            <p className="-mt-3 text-[13.5px] text-ink-3">
              Runs {seg.start}–{clockAdd(seg.start, seg.minutes)}. The fill bar on the board compares the songs' total length to this.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="label">Energy from</span>
                <select className="field" value={seg.energy[0]} onChange={(e) => patch(seg.id, { energy: [Number(e.target.value), Math.max(Number(e.target.value), seg.energy[1])] })}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n} · {ENERGY[n]}</option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">to</span>
                <select className="field" value={seg.energy[1]} onChange={(e) => patch(seg.id, { energy: [Math.min(seg.energy[0], Number(e.target.value)), Number(e.target.value)] })}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>{n} · {ENERGY[n]}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              <span className="label">The vibe</span>
              <textarea className="field" value={seg.mood} onChange={(e) => patch(seg.id, { mood: e.target.value })} placeholder="What should go here, for everyone adding songs" />
            </label>
            <button className="btn text-brick hairline hover:bg-brick-50" onClick={() => setConfirm(true)}>
              <Icon name="trash" size={16} /> Delete this section
            </button>
          </div>
        )}
      </Sheet>
      <Modal
        open={confirm && !!seg}
        onClose={() => setConfirm(false)}
        title={`Delete “${seg?.name}”?`}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn btn-danger" onClick={() => { if (seg) remove(seg.id); setConfirm(false); onClose(); }}>Delete section</button>
          </>
        }
      >
        <p className="text-[15px] text-ink-2">Its {seg?.songs.length ?? 0} songs stay in the library. Any that aren&apos;t in another section go back to Unsorted.</p>
      </Modal>
    </>
  );
}
