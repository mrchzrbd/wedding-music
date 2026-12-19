"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon, type IconName } from "../Icon";
import { Bar, Menu, MenuItem, Modal, cx } from "../ui";
import { InlineName, SectionDetails, useSections } from "../SectionTools";
import { Artwork, SectionChips, SongMenu } from "../music";
import { useSearch } from "../Shell";
import { useOpenSong } from "../SongSheet";
import { useReview } from "../Triage";
import { useActions, useStore } from "@/lib/store";
import { LANG, UNSORTED, UNSURE, fmtMin, laneSongs, lanes, score, totalMs, type Lane, type Song } from "@/lib/model";

const SEP = "::";
const parse = (id: string) => {
  const [lane, song] = String(id).split(SEP);
  return { lane, song };
};

/** Trello-style: a column per section, drag songs between them. */
export function Board({ filter }: { filter?: (s: Song) => boolean }) {
  const { space } = useStore();
  const { drop, reorder } = useActions();
  const [active, setActive] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const sections = useSections();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const all = lanes(space);
  const activeSong = active ? space.songs.find((s) => s.id === parse(active).song) : null;

  const onStart = (e: DragStartEvent) => setActive(String(e.active.id));
  const onEnd = (e: DragEndEvent) => {
    setActive(null);
    if (!e.over) return;
    const from = parse(String(e.active.id));
    const overId = String(e.over.id);
    const to = overId.startsWith("col" + SEP) ? { lane: overId.slice(5), song: undefined } : parse(overId);
    if (to.lane === from.lane) {
      if (!to.song || to.song === from.song || to.lane === UNSORTED || to.lane === UNSURE) return;
      const ids = laneSongs(space, to.lane).map((s) => s.id);
      reorder(to.lane, arrayMove(ids, ids.indexOf(from.song), ids.indexOf(to.song)));
      return;
    }
    drop(from.song, to.lane, from.lane, to.song);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="scroll-x snap-x md:snap-none -mx-4 flex scroll-px-4 gap-3 px-4 pb-4 md:-mx-6 md:scroll-px-6 md:px-6">
        {all.map((l) => (
          <Column key={l.id} lane={l} filter={filter} onDetails={setDetails} onDelete={setDel} />
        ))}
        <AddColumn />
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}>{activeSong ? <Card song={activeSong} lane={parse(active!).lane} overlay /> : null}</DragOverlay>
      <SectionDetails id={details} onClose={() => setDetails(null)} />
      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title={`Delete “${space.segments.find((g) => g.id === del)?.name}”?`}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setDel(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={() => { if (del) sections.remove(del); setDel(null); }}>Delete section</button>
          </>
        }
      >
        <p className="text-[15px] text-ink-2">Its songs stay in the library. Any that aren&apos;t in another section go back to Unsorted.</p>
      </Modal>
      <p className="mt-1 text-[13px] text-ink-3">
        Drag songs between columns (from another section it moves; to keep it in both, use its ··· menu). Click a section's name to rename it, its time to change times and minutes, and ··· for everything else.
      </p>
    </DndContext>
  );
}

function Column({ lane, filter, onDetails, onDelete }: { lane: Lane; filter?: (s: Song) => boolean; onDetails: (id: string) => void; onDelete: (id: string) => void }) {
  const { space } = useStore();
  const search = useSearch();
  const review = useReview();
  const router = useRouter();
  const sections = useSections();
  const { setNodeRef, isOver } = useDroppable({ id: "col" + SEP + lane.id });
  const all = laneSongs(space, lane.id);
  const songs = filter ? all.filter(filter) : all;
  const ms = totalMs(all);
  const seg = lane.seg;
  const target = (seg?.minutes ?? 0) * 60_000;
  const bucket = lane.kind !== "section";
  return (
    <section
      ref={setNodeRef}
      className={cx(
        "snap-start flex max-h-[calc(100svh-250px)] min-h-[320px] w-[290px] shrink-0 flex-col rounded-[var(--radius-lg)] transition-colors md:w-[300px]",
        lane.kind === "unsorted" ? "bg-ink/[.06]" : lane.kind === "unsure" ? "bg-ochre-50" : "bg-sand/50",
        isOver && "ring-2 ring-sage-500",
      )}
    >
      <header className="px-3 pt-3 pb-2">
        <div className="flex items-center gap-1.5">
          {seg ? (
            <button className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-white/70 hover:text-ink" onClick={() => onDetails(seg.id)} aria-label="Section settings">
              <Icon name={lane.icon as IconName} size={16} />
            </button>
          ) : (
            <Icon name={lane.icon as IconName} size={16} className={cx("mx-1.5 shrink-0", lane.kind === "unsure" ? "text-ochre" : "text-ink-3")} />
          )}
          <span className="flex min-w-0 flex-1">
            {seg ? <InlineName value={seg.name} onSave={(v) => sections.patch(seg.id, { name: v })} className="font-semibold" /> : <span className="truncate font-semibold">{lane.name}</span>}
          </span>
          <span className="num rounded-full bg-white/80 px-2 text-[12px] font-bold text-ink-2">{all.length}</span>
          <button className="icon-btn h-8 w-8" onClick={() => search.open(lane.id)} aria-label={`Add songs to ${lane.name}`}>
            <Icon name="plus" size={16} />
          </button>
          <Menu trigger={(open) => <button className="icon-btn -mr-1 h-8 w-8" onClick={open} aria-label={`${lane.name} options`}><Icon name="dots" size={16} /></button>}>
            {(close) => (
              <>
                <MenuItem icon="list" onClick={() => (close(), router.push(`/p/${lane.id}`))}>Open as playlist</MenuItem>
                {all.length > 0 && <MenuItem icon="sliders" onClick={() => (close(), review(lane.id))}>Review one by one</MenuItem>}
                {seg && (
                  <>
                    <MenuItem icon="settings" onClick={() => (close(), onDetails(seg.id))}>Time, minutes, icon, vibe…</MenuItem>
                    <MenuItem icon="chevronLeft" onClick={() => (close(), sections.move(seg.id, -1))}>Move left</MenuItem>
                    <MenuItem icon="chevronRight" onClick={() => (close(), sections.move(seg.id, 1))}>Move right</MenuItem>
                    <MenuItem icon="plus" onClick={() => (close(), sections.add("New section", seg.id))}>Add a section after</MenuItem>
                    <MenuItem icon="trash" danger onClick={() => (close(), onDelete(seg.id))}>Delete section</MenuItem>
                  </>
                )}
              </>
            )}
          </Menu>
        </div>
        <div className="mt-1 flex items-center gap-2 pl-1 text-[12px] text-ink-3">
          {seg ? (
            <button className="num rounded px-0.5 hover:bg-white/70 hover:text-ink" onClick={() => onDetails(seg.id)} title="Change time and minutes">
              {seg.start} · {fmtMin(ms / 60_000)} / {fmtMin(seg.minutes)}
            </button>
          ) : (
            <span className="num">{fmtMin(ms / 60_000)}</span>
          )}
          {target > 0 && <Bar value={ms / target} className="flex-1" tone={ms > target * 1.15 ? "clay" : "sage"} />}
          {bucket && all.length > 0 && (
            <button className="ml-auto font-semibold text-ink-2 underline-offset-2 hover:underline" onClick={() => review(lane.id)}>
              Review
            </button>
          )}
        </div>
      </header>
      <SortableContext items={songs.map((s) => lane.id + SEP + s.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex min-h-12 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-2 pb-2">
          {songs.map((s) => (
            <SortableCard key={s.id} song={s} lane={lane.id} />
          ))}
          {songs.length === 0 && <li className="grid flex-1 place-items-center rounded-[var(--radius-md)] border border-dashed border-ink/15 px-3 py-6 text-center text-[13px] text-ink-3">{bucket ? (lane.kind === "unsure" ? "Drop here to flag" : "All sorted") : "Drop songs here"}</li>}
        </ol>
      </SortableContext>
    </section>
  );
}

function AddColumn() {
  const sections = useSections();
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <div className="w-[260px] shrink-0">
      {open ? (
        <form
          className="rounded-[var(--radius-lg)] bg-sand/50 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            sections.add(name.trim());
            setName("");
          }}
        >
          <input autoFocus className="field !h-10" value={name} onChange={(e) => setName(e.target.value)} placeholder="Section name, e.g. Henna night" onKeyDown={(e) => e.key === "Escape" && setOpen(false)} />
          <div className="mt-2 flex gap-2">
            <button className="btn btn-primary btn-sm" disabled={!name.trim()}>Add section</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Done</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setOpen(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-[var(--radius-lg)] border-2 border-dashed border-line text-[14.5px] font-medium text-ink-3 transition-colors hover:border-sage-400 hover:text-sage-700">
          <Icon name="plus" size={18} /> Add a section
        </button>
      )}
    </div>
  );
}

function SortableCard({ song, lane }: { song: Song; lane: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lane + SEP + song.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }} {...attributes} {...listeners} className="touch-manipulation">
      <Card song={song} lane={lane} />
    </li>
  );
}

function Card({ song, lane, overlay }: { song: Song; lane: string; overlay?: boolean }) {
  const openSong = useOpenSong();
  const s = score(song);
  return (
    <div
      onClick={() => !overlay && openSong(song.id)}
      className={cx("flex cursor-grab items-center gap-2 rounded-[var(--radius-sm)] bg-white p-1.5 pr-1 shadow-[var(--shadow-1)] active:cursor-grabbing", overlay && "rotate-2 shadow-[var(--shadow-3)]", song.unsure && lane !== UNSURE && "ring-1 ring-ochre/50")}
    >
      <span onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <Artwork track={song.track} size={40} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1 truncate text-[13.5px] font-semibold leading-tight">
          {song.must && <Icon name="star" size={12} className="shrink-0 fill-ochre text-ochre" />}
          <span className="truncate">{song.track.title}</span>
        </p>
        <p className="truncate text-[12.5px] text-ink-3">{song.track.artist}</p>
        <div className="mt-0.5 flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: LANG[song.lang].color }} title={LANG[song.lang].short} />
          {song.unsure && <Icon name="alert" size={11} className="text-ochre" aria-label="Not sure" />}
          {s !== 0 && <span className={cx("num text-[11px] font-semibold", s > 0 ? "text-sage-700" : "text-brick")}>{s > 0 ? `+${s}` : s}</span>}
          {(lane === UNSURE || lane !== UNSORTED) && (
            <span className="flex min-w-0 gap-1 overflow-hidden">
              <SectionChips song={song} except={lane === UNSURE ? undefined : lane} max={1} />
            </span>
          )}
        </div>
      </div>
      {!overlay && (
        <span onPointerDown={(e) => e.stopPropagation()}>
          <SongMenu song={song} lane={lane} onOpen={() => openSong(song.id)} />
        </span>
      )}
    </div>
  );
}
