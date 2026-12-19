"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { Modal, Sheet, cx } from "./ui";
import { useStore } from "@/lib/store";
import { ENERGY, LANGS, MOMENTS, clockAdd, listById, ruleMatch, uid, type Cat, type Group, type Segment, type Space } from "@/lib/model";

export const SECTION_ICONS: IconName[] = ["music", "ring", "sun", "sparkle", "fork", "heart", "gift", "users", "bolt", "moon", "disc", "star", "camera", "clock", "wave", "globe"];

/** Every edit to boards and their columns, live and shared. A column is a moment or a category. */
export function useSections() {
  const { update, space } = useStore();
  return useMemo(() => {
    const isSeg = (s: Space, id: string) => s.segments.some((g) => g.id === id);
    const patch = (id: string, p: Partial<Segment> & Partial<Cat>) =>
      update((s) =>
        isSeg(s, id)
          ? { ...s, segments: s.segments.map((g) => (g.id === id ? { ...g, ...p } : g)) }
          : { ...s, groups: s.groups.map((b) => ({ ...b, cats: b.cats.map((c) => (c.id === id ? { ...c, ...p } : c)) })) },
      );
    const swap = <T,>(xs: T[], i: number, d: number) => {
      const j = i + d;
      if (i < 0 || j < 0 || j >= xs.length) return xs;
      const n = [...xs];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    };
    const move = (id: string, d: number) =>
      update((s) =>
        isSeg(s, id)
          ? { ...s, segments: swap(s.segments, s.segments.findIndex((g) => g.id === id), d) }
          : { ...s, groups: s.groups.map((b) => (b.cats.some((c) => c.id === id) ? { ...b, cats: swap(b.cats, b.cats.findIndex((c) => c.id === id), d) } : b)) },
      );
    /** Add a column to a board, after `after` or at the end. */
    const add = (name: string, after?: string, board: string = MOMENTS) => {
      const id = uid();
      if (board === MOMENTS) {
        const last = space.segments[space.segments.length - 1];
        const g: Segment = { id, name, icon: "music", mood: "", start: last ? clockAdd(last.start, last.minutes) : "20:00", minutes: 30, energy: [3, 4], songs: [] };
        update((s) => {
          const i = after ? s.segments.findIndex((x) => x.id === after) : -1;
          return { ...s, segments: i >= 0 ? [...s.segments.slice(0, i + 1), g, ...s.segments.slice(i + 1)] : [...s.segments, g] };
        }, `created the moment “${name}”`);
      } else {
        update((s) => ({
          ...s,
          groups: s.groups.map((b) => {
            if (b.id !== board) return b;
            const c: Cat = { id, name, icon: b.cats[0]?.icon ?? "music", color: COLORS[b.cats.length % COLORS.length], songs: [] };
            const i = after ? b.cats.findIndex((x) => x.id === after) : -1;
            return { ...b, cats: i >= 0 ? [...b.cats.slice(0, i + 1), c, ...b.cats.slice(i + 1)] : [...b.cats, c] };
          }),
        }), `created “${name}”`);
      }
      return id;
    };
    const remove = (id: string) => {
      const name = listById(space, id)?.name;
      update((s) => (isSeg(s, id) ? { ...s, segments: s.segments.filter((g) => g.id !== id) } : { ...s, groups: s.groups.map((b) => ({ ...b, cats: b.cats.filter((c) => c.id !== id) })) }), `deleted “${name}”`);
    };

    /* boards */
    const addBoard = (name: string, cats: string[] = []) => {
      const id = uid();
      const g: Group = { id, name, icon: "board", kind: "custom", auto: false, cats: cats.map((n, i) => ({ id: uid(), name: n, icon: "music", color: COLORS[i % COLORS.length], songs: [] })) };
      update((s) => ({ ...s, groups: [...s.groups, g] }), `created the board “${name}”`);
      return id;
    };
    const patchBoard = (id: string, p: Partial<Group>) =>
      id === MOMENTS ? (p.name ? update((s) => ({ ...s, settings: { ...s.settings, momentsName: p.name } })) : undefined) : update((s) => ({ ...s, groups: s.groups.map((b) => (b.id === id ? { ...b, ...p } : b)) }));
    const moveBoard = (id: string, d: number) => update((s) => ({ ...s, groups: swap(s.groups, s.groups.findIndex((b) => b.id === id), d) }));
    const removeBoard = (id: string) => {
      const name = space.groups.find((b) => b.id === id)?.name;
      update((s) => ({ ...s, groups: s.groups.filter((b) => b.id !== id) }), `deleted the board “${name}”`);
    };
    /** Sort every song that has no column on this board yet, using the columns' rules. */
    const autofill = (id: string) => {
      let placed = 0;
      update((s) => {
        const b = s.groups.find((x) => x.id === id);
        if (!b) return s;
        const taken = new Set(b.cats.flatMap((c) => c.songs));
        const cats = b.cats.map((c) => ({ ...c, songs: [...c.songs] }));
        placed = 0;
        for (const song of s.songs) {
          if (taken.has(song.id)) continue;
          const hit = cats.find((c) => ruleMatch(c.rule, song));
          if (hit) (hit.songs.push(song.id), placed++);
        }
        return { ...s, groups: s.groups.map((x) => (x.id === id ? { ...x, cats } : x)) };
      });
      return placed;
    };
    return { patch, move, add, remove, addBoard, patchBoard, moveBoard, removeBoard, autofill };
  }, [update, space]);
}

export const COLORS = ["#c2643c", "#b7862c", "#4f86a3", "#758a52", "#8a5480", "#a8432f", "#1e2219", "#8a7f9a"];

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

/** All the settings of one column, saved as you type. Moments also have a time, minutes, energy and vibe. */
export function SectionDetails({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { space } = useStore();
  const { patch, remove } = useSections();
  const list = id ? listById(space, id) : undefined;
  const seg = list?.seg, cat = list?.cat;
  const board = space.groups.find((b) => b.cats.some((c) => c.id === id));
  const [confirm, setConfirm] = useState(false);
  const noun = seg ? "moment" : "category";
  return (
    <>
      <Sheet open={!!list} onClose={onClose} title={list?.name ?? ""} subtitle={`${board ? board.name : "Moment"} · changes save straight away for everyone.`}>
        {list && (
          <div className="grid gap-5">
            <label>
              <span className="label">Name</span>
              <input className="field" value={list.name} onChange={(e) => patch(list.id, { name: e.target.value })} />
            </label>
            {cat && (
              <div>
                <span className="label">Colour</span>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((c) => (
                    <button key={c} onClick={() => patch(cat.id, { color: c })} aria-label={c} aria-pressed={cat.color === c} className={cx("h-9 w-9 rounded-full transition-transform", cat.color === c ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "hover:scale-105")} style={{ background: c }} />
                  ))}
                </div>
              </div>
            )}
            <div>
              <span className="label">Icon</span>
              <div className="flex flex-wrap gap-1.5">
                {SECTION_ICONS.map((ic) => (
                  <button key={ic} onClick={() => patch(list.id, { icon: ic })} aria-label={ic} aria-pressed={list.icon === ic} className={cx("grid h-10 w-10 place-items-center rounded-full transition-colors", list.icon === ic ? "bg-sage-700 text-ivory" : "bg-white text-ink-2 shadow-[var(--shadow-1)] hover:text-ink")}>
                    <Icon name={ic} size={17} />
                  </button>
                ))}
              </div>
            </div>
            {seg && (
              <>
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
                  Runs {seg.start}–{clockAdd(seg.start, seg.minutes)}. The fill bar compares the songs&apos; total length to this.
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
              </>
            )}
            <label>
              <span className="label">{seg ? "The vibe" : "Note"}</span>
              <textarea className="field" value={seg ? seg.mood : (cat?.note ?? "")} onChange={(e) => (seg ? patch(seg.id, { mood: e.target.value }) : patch(list.id, { note: e.target.value }))} placeholder="What should go here, for everyone adding songs" />
            </label>
            {cat && board && <RuleEditor cat={cat} kind={board.kind} onChange={(rule) => patch(cat.id, { rule })} />}
            <button className="btn text-brick hairline hover:bg-brick-50" onClick={() => setConfirm(true)}>
              <Icon name="trash" size={16} /> Delete this {noun}
            </button>
          </div>
        )}
      </Sheet>
      <Modal
        open={confirm && !!list}
        onClose={() => setConfirm(false)}
        title={`Delete “${list?.name}”?`}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setConfirm(false)}>Cancel</button>
            <button className="btn btn-danger" onClick={() => { if (list) remove(list.id); setConfirm(false); onClose(); }}>Delete {noun}</button>
          </>
        }
      >
        <p className="text-[15px] text-ink-2">Its {list?.songs.length ?? 0} songs stay in the library and on the other boards. Any with no other {noun} here go back to Unsorted.</p>
      </Modal>
    </>
  );
}

/** How new songs land in this category automatically. */
function RuleEditor({ cat, kind, onChange }: { cat: Cat; kind: string; onChange: (r: Cat["rule"]) => void }) {
  const r = cat.rule ?? {};
  const type = r.lang ? "lang" : r.genres ? "genre" : r.from || r.to ? "years" : kind === "language" ? "lang" : kind === "genre" ? "genre" : kind === "decade" ? "years" : "none";
  const [mode, setMode] = useState(type);
  return (
    <div className="rounded-[var(--radius-md)] bg-white p-3.5 shadow-[var(--shadow-1)]">
      <span className="label !mb-1">Sort new songs here automatically</span>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[["none", "Off"], ["lang", "By language"], ["genre", "By Apple genre"], ["years", "By release year"]].map(([k, l]) => (
          <button key={k} className="chip !h-8 !text-[13px]" data-on={mode === k} onClick={() => (setMode(k), onChange(k === "none" ? undefined : k === "lang" ? { lang: "en" } : k === "genre" ? { genres: [cat.name.toLowerCase()] } : { from: 2000, to: 2009 }))}>
            {l}
          </button>
        ))}
      </div>
      {mode === "lang" && (
        <div className="flex flex-wrap gap-1.5">
          {LANGS.map((l) => (
            <button key={l.id} className="chip !h-8 !text-[13px]" data-on={r.lang === l.id} onClick={() => onChange({ lang: l.id })}>
              <span className="h-2 w-2 rounded-full" style={{ background: l.color }} /> {l.short}
            </button>
          ))}
        </div>
      )}
      {mode === "genre" && (
        <label>
          <input className="field" defaultValue={(r.genres ?? []).join(", ")} onBlur={(e) => onChange({ genres: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} placeholder="pop, dance, arabic" />
          <span className="hint">Words found in the song&apos;s Apple Music genre, separated by commas.</span>
        </label>
      )}
      {mode === "years" && (
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">From</span>
            <input type="number" className="field" defaultValue={r.from ?? ""} onBlur={(e) => onChange({ ...r, lang: undefined, genres: undefined, from: Number(e.target.value) || undefined })} />
          </label>
          <label>
            <span className="label">To</span>
            <input type="number" className="field" defaultValue={r.to ?? ""} onBlur={(e) => onChange({ ...r, lang: undefined, genres: undefined, to: Number(e.target.value) || undefined })} />
          </label>
        </div>
      )}
      {mode === "none" && <p className="text-[13.5px] text-ink-3">Songs only land here when someone puts them here.</p>}
    </div>
  );
}
