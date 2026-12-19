"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../Icon";
import { Bar, Menu, MenuItem, Modal, cx } from "../ui";
import { InlineName, SectionDetails, useSections } from "../SectionTools";
import { Artwork, SectionChips, SongMenu, TagDots, useAddTrack } from "../music";
import { useSuggestions } from "../Suggest";
import { useAppleSearch } from "@/lib/useAppleSearch";
import { STARTERS } from "@/lib/defaults";
import { useOpenSong } from "../SongSheet";
import { useReview } from "../Triage";
import { useActions, useStore } from "@/lib/store";
import { LANG, MOMENTS, UNSORTED, UNSURE, bannedMatch, boardById, findDuplicate, fmtMin, laneSongs, lanes, listById, norm, score, totalMs, type Lane, type Song, type Track } from "@/lib/model";

const SEP = "::";
const parse = (id: string) => {
  const [lane, song] = String(id).split(SEP);
  return { lane, song };
};

/** Trello-style: a column per section, drag songs between them. */
export function Board({ filter, board = MOMENTS }: { filter?: (s: Song) => boolean; board?: string }) {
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
  const all = lanes(space, board);
  const b = boardById(space, board);
  const noun = b.kind === "moments" ? "moment" : "column";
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
      const ids = laneSongs(space, to.lane, board).map((s) => s.id);
      reorder(to.lane, arrayMove(ids, ids.indexOf(from.song), ids.indexOf(to.song)));
      return;
    }
    drop(from.song, to.lane, from.lane, to.song);
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <nav className="-mx-4 mb-2 flex gap-1 overflow-x-auto px-4 pb-1 md:-mx-6 md:px-6" aria-label="Jump to a column">
        {all.map((l) => {
          const n = laneSongs(space, l.id, board).length;
          return (
            <button key={l.id} onClick={() => document.getElementById(`col-${l.id}`)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })} className="flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-ink-2 hover:bg-ink/5 hover:text-ink">
              {l.color && <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />}
              {l.name}
              <span className={cx("num text-[11px]", n ? "text-ink-3" : "text-ink-3/50")}>{n}</span>
            </button>
          );
        })}
      </nav>
      <div className="scroll-x snap-x md:snap-none -mx-4 flex scroll-px-4 gap-3 px-4 pb-4 md:-mx-6 md:scroll-px-6 md:px-6">
        {all.map((l) => (
          <Column key={l.id} lane={l} board={board} filter={filter} onDetails={setDetails} onDelete={setDel} />
        ))}
        <AddColumn board={board} />
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}>{activeSong ? <Card song={activeSong} lane={parse(active!).lane} board={board} overlay /> : null}</DragOverlay>
      <SectionDetails id={details} onClose={() => setDetails(null)} />
      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title={`Delete “${del ? listById(space, del)?.name : ""}”?`}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setDel(null)}>Cancel</button>
            <button className="btn btn-danger" onClick={() => { if (del) sections.remove(del); setDel(null); }}>Delete {noun}</button>
          </>
        }
      >
        <p className="text-[15px] text-ink-2">Its songs stay in the library and on the other boards. Any with no other {noun} on this board go back to Unsorted.</p>
      </Modal>
      <p className="mt-1 text-[13px] text-ink-3">
        Drag songs between columns. + on a column searches Apple Music and adds straight into it. Click a name to rename it{b.kind === "moments" ? ", the time line to change times and minutes" : ""}, and ··· for everything else.
      </p>
    </DndContext>
  );
}

function Column({ lane, board, filter, onDetails, onDelete }: { lane: Lane; board: string; filter?: (s: Song) => boolean; onDetails: (id: string) => void; onDelete: (id: string) => void }) {
  const { space } = useStore();
  const review = useReview();
  const router = useRouter();
  const sections = useSections();
  const [finding, setFinding] = useState(false);
  const { setNodeRef, isOver } = useDroppable({ id: "col" + SEP + lane.id });
  const all = laneSongs(space, lane.id, board);
  const songs = filter ? all.filter(filter) : all;
  const ms = totalMs(all);
  const seg = lane.seg;
  const list = lane.kind === "section" ? lane : null;
  const target = (seg?.minutes ?? 0) * 60_000;
  const bucket = lane.kind !== "section";
  const noun = seg ? "moment" : "column";
  return (
    <section
      ref={setNodeRef}
      id={`col-${lane.id}`}
      className={cx(
        "snap-start flex h-[calc(100svh-370px)] min-h-[380px] w-[292px] shrink-0 flex-col md:h-[calc(100svh-300px)] rounded-[var(--radius-lg)] transition-colors md:w-[304px]",
        lane.kind === "unsorted" ? "bg-ink/[.06]" : lane.kind === "unsure" ? "bg-ochre-50" : "bg-sand/50",
        isOver && "ring-2 ring-sage-500",
      )}
    >
      <header className="px-3 pt-3 pb-2">
        <div className="flex items-center gap-1.5">
          {list ? (
            <button className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-white/70 hover:text-ink" onClick={() => onDetails(list.id)} aria-label={`${lane.name} settings`}>
              {lane.color ? <span className="h-3 w-3 rounded-full" style={{ background: lane.color }} /> : <Icon name={lane.icon as IconName} size={16} />}
            </button>
          ) : (
            <Icon name={lane.icon as IconName} size={16} className={cx("mx-1.5 shrink-0", lane.kind === "unsure" ? "text-ochre" : "text-ink-3")} />
          )}
          <span className="flex min-w-0 flex-1">
            {list ? <InlineName value={lane.name} onSave={(v) => sections.patch(lane.id, { name: v })} className="font-semibold" /> : <span className="truncate font-semibold">{lane.name}</span>}
          </span>
          <span className="num rounded-full bg-white/80 px-2 text-[12px] font-bold text-ink-2">{all.length}</span>
          <button className={cx("icon-btn h-8 w-8", finding && "!bg-ink !text-ivory")} onClick={() => setFinding((f) => !f)} aria-label={`Find songs for ${lane.name}`} aria-pressed={finding} title="Search Apple Music and add here">
            <Icon name={finding ? "close" : "plus"} size={16} />
          </button>
          <Menu trigger={(open) => <button className="icon-btn -mr-1 h-8 w-8" onClick={open} aria-label={`${lane.name} options`}><Icon name="dots" size={16} /></button>}>
            {(close) => (
              <>
                <MenuItem icon="search" onClick={() => (close(), setFinding(true))}>Find songs for this</MenuItem>
                <MenuItem icon="list" onClick={() => (close(), router.push(`/p/${lane.id}?b=${board}`))}>Open as playlist</MenuItem>
                {all.length > 0 && <MenuItem icon="sliders" onClick={() => (close(), review(lane.id, board))}>Review one by one</MenuItem>}
                {list && (
                  <>
                    <MenuItem icon="settings" onClick={() => (close(), onDetails(list.id))}>{seg ? "Time, minutes, icon, vibe…" : "Colour, icon, auto-sort…"}</MenuItem>
                    <MenuItem icon="chevronLeft" onClick={() => (close(), sections.move(list.id, -1))}>Move left</MenuItem>
                    <MenuItem icon="chevronRight" onClick={() => (close(), sections.move(list.id, 1))}>Move right</MenuItem>
                    <MenuItem icon="plus" onClick={() => (close(), sections.add(seg ? "New moment" : "New column", list.id, board))}>Add a {noun} after</MenuItem>
                    <MenuItem icon="trash" danger onClick={() => (close(), onDelete(list.id))}>Delete {noun}</MenuItem>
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
            <button className="ml-auto font-semibold text-ink-2 underline-offset-2 hover:underline" onClick={() => review(lane.id, board)}>
              Review
            </button>
          )}
        </div>
      </header>
      {finding && <ColumnFinder lane={lane} board={board} songs={all} onClose={() => setFinding(false)} />}
      <SortableContext items={songs.map((s) => lane.id + SEP + s.id)} strategy={verticalListSortingStrategy}>
        <ol className="flex min-h-12 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-2 pb-2">
          {songs.map((s) => (
            <SortableCard key={s.id} song={s} lane={lane.id} board={board} />
          ))}
          {songs.length === 0 && !finding && (
            <li className="grid flex-1 place-items-center rounded-[var(--radius-md)] border border-dashed border-ink/15 px-3 py-6 text-center text-[13px] text-ink-3">
              {bucket ? (lane.kind === "unsure" ? "Drop here to flag" : "All sorted") : (
                <span>
                  Drop songs here, or
                  <button className="mt-1 block w-full font-semibold text-sage-700 hover:underline" onClick={() => setFinding(true)}>find songs for {lane.name}</button>
                </span>
              )}
            </li>
          )}
        </ol>
      </SortableContext>
    </section>
  );
}

/** Search Apple Music from inside a column; every result goes straight in. Empty search shows suggestions for this column. */
function ColumnFinder({ lane, board, songs, onClose }: { lane: Lane; board: string; songs: Song[]; onClose: () => void }) {
  const { space } = useStore();
  const [q, setQ] = useState("");
  const { res, err, busy } = useAppleSearch(q, space.settings.country);
  const sugg = useSuggestions(lane.kind === "section" ? songs : []);
  const inLib = new Set(space.songs.map((s) => norm(s.track.title) + "|" + norm(s.track.artist)));
  const ideas = (sugg.data ?? []).filter((x) => !inLib.has(norm(x.track.title) + "|" + norm(x.track.artist)) && !bannedMatch(space, x.track)).slice(0, 8).map((x) => x.track);
  const starters = STARTERS.filter((s) => s.segment === lane.id).slice(0, 4);
  const chips = starters.length ? starters.map((s) => s.q) : lane.kind === "section" ? [`${lane.name} wedding`, `${lane.name} hits`] : ["wedding party hits", "Fairuz", "Kochari"];
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const shown = q.trim().length >= 2 ? res : ideas.length ? ideas : null;
  return (
    <div className="mx-2 mb-2 rounded-[var(--radius-md)] bg-white p-2 shadow-[var(--shadow-2)]" style={{ animation: "fade-up 200ms var(--ease-out) both" }}>
      <div className="relative">
        <Icon name="search" size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
        <input ref={ref} className="field !h-9 !rounded-full !pl-9 text-[14px]" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onClose()} placeholder={`Add to ${lane.name}…`} aria-label={`Search Apple Music for ${lane.name}`} />
        {busy && <span className="spinner absolute top-1/2 right-3 -translate-y-1/2 text-ink-3" />}
      </div>
      {err && <p className="mt-2 px-1 text-[12.5px] text-brick">Search didn&apos;t answer. Try again.</p>}
      {!shown && !busy && (
        <div className="mt-2 flex flex-wrap gap-1">
          {sugg.busy && <span className="w-full px-1 text-[12px] text-ink-3">Finding songs like these…</span>}
          {chips.map((c) => (
            <button key={c} className="chip !h-7 !px-2.5 !text-[12px]" onClick={() => setQ(c)}>{c}</button>
          ))}
        </div>
      )}
      {shown && (
        <>
          {!q.trim() && <p className="mt-2 px-1 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">Like what&apos;s in here</p>}
          {shown.length === 0 && <p className="px-1 py-3 text-center text-[13px] text-ink-3">Nothing for “{q}”.</p>}
          <ul className="mt-1 max-h-[300px] overflow-y-auto overscroll-contain">
            {shown.map((t) => (
              <FoundRow key={t.key} track={t} queue={shown} lane={lane} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function FoundRow({ track, queue, lane }: { track: Track; queue: Track[]; lane: Lane }) {
  const { space } = useStore();
  const add = useAddTrack();
  const [busy, setBusy] = useState(false);
  const dup = findDuplicate(space, track);
  const here = dup && (lane.kind === "unsorted" ? true : lane.kind === "unsure" ? dup.unsure : !!listById(space, lane.id)?.songs.includes(dup.id));
  const ban = bannedMatch(space, track);
  return (
    <li className="flex items-center gap-2 rounded-[8px] px-1 py-1 hover:bg-ivory">
      <Artwork track={track} size={34} queue={queue} />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-[13px] font-semibold">{track.title}</p>
        <p className={cx("truncate text-[12px]", ban ? "font-semibold text-brick" : "text-ink-3")}>{ban ? "On the avoid list" : `${track.artist}${track.year ? ` · ${track.year}` : ""}`}</p>
      </div>
      {here ? (
        <span className="grid h-8 w-8 place-items-center text-sage-600" aria-label="Added"><Icon name="check" size={16} /></span>
      ) : (
        <button className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sage-700 text-ivory hover:bg-sage-800 disabled:opacity-50" disabled={busy} aria-label={`Add ${track.title} to ${lane.name}`} onClick={async () => (setBusy(true), await add(track, lane.id, { quiet: true }), setBusy(false))}>
          {busy ? <span className="spinner" /> : <Icon name="plus" size={15} />}
        </button>
      )}
    </li>
  );
}

function AddColumn({ board }: { board: string }) {
  const sections = useSections();
  const moments = board === MOMENTS;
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
            sections.add(name.trim(), undefined, board);
            setName("");
          }}
        >
          <input autoFocus className="field !h-10" value={name} onChange={(e) => setName(e.target.value)} placeholder={moments ? "e.g. Henna night" : "e.g. Afro, 70s disco, Guilty pleasures"} onKeyDown={(e) => e.key === "Escape" && setOpen(false)} />
          <div className="mt-2 flex gap-2">
            <button className="btn btn-primary btn-sm" disabled={!name.trim()}>Add</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Done</button>
          </div>
        </form>
      ) : (
        <button onClick={() => setOpen(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-[var(--radius-lg)] border-2 border-dashed border-line text-[14.5px] font-medium text-ink-3 transition-colors hover:border-sage-400 hover:text-sage-700">
          <Icon name="plus" size={18} /> {moments ? "Add a moment" : "Add a column"}
        </button>
      )}
    </div>
  );
}

function SortableCard({ song, lane, board }: { song: Song; lane: string; board: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lane + SEP + song.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }} {...attributes} {...listeners} className="touch-manipulation">
      <Card song={song} lane={lane} board={board} />
    </li>
  );
}

function Card({ song, lane, overlay, board = MOMENTS }: { song: Song; lane: string; overlay?: boolean; board?: string }) {
  const openSong = useOpenSong();
  const { space } = useStore();
  const ban = bannedMatch(space, song.track);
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
          {ban && <Icon name="ban" size={11} className="text-brick" aria-label="On the avoid list" />}
          <span className="flex min-w-0 gap-1 overflow-hidden">
            {board === MOMENTS ? (lane === UNSORTED ? <TagDots song={song} max={1} /> : <SectionChips song={song} except={lane === UNSURE ? undefined : lane} max={1} />) : <SectionChips song={song} max={1} />}
          </span>
        </div>
      </div>
      {!overlay && (
        <span onPointerDown={(e) => e.stopPropagation()}>
          <SongMenu song={song} lane={lane} board={board} onOpen={() => openSong(song.id)} />
        </span>
      )}
    </div>
  );
}
