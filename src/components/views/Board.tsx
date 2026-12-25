"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../Icon";
import { Bar, Menu, MenuItem, Modal, cx, useMediaQuery } from "../ui";
import { InlineName, SectionDetails, useSections } from "../SectionTools";
import { Artwork, FindRow, SectionChips, SongMenu, TagDots } from "../music";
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
  const phone = useMediaQuery("(max-width: 767px)");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // on Language/Genre/Decade an empty Unsorted column is just noise
  const scroller = useBoardScroll();
  const all = lanes(space, board).filter((l) => !(board !== MOMENTS && l.kind === "unsorted" && laneSongs(space, UNSORTED, board).length === 0));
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

  if (phone)
    return (
      <>
        <PhoneBoard lanes={all} board={board} filter={filter} onDetails={setDetails} onDelete={setDel} />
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
      </>
    );

  return (
    <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setActive(null)}>
      <div className="relative">
      <ScrollArrows el={scroller} />
      <div ref={scroller} className={cx("board-scroll -mx-4 flex scroll-px-4 gap-3 px-4 pb-3 md:-mx-6 md:scroll-px-6 md:px-6", active ? "snap-none" : "snap-x md:snap-none")}>
        {all.map((l) => (
          <Column key={l.id} lane={l} board={board} filter={filter} onDetails={setDetails} onDelete={setDel} />
        ))}
        <AddColumn board={board} />
      </div>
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
      <p className="mt-1 hidden text-[13px] text-ink-3 md:block">
        Drag a song to move it, or tap it to choose. + on a column finds songs for it. Tap a column&apos;s name to rename it{b.kind === "moments" ? ", its time to change it" : ""}.
      </p>
    </DndContext>
  );
}

function Column({ lane, board, filter, onDetails, onDelete, phone }: { lane: Lane; board: string; filter?: (s: Song) => boolean; onDetails: (id: string) => void; onDelete: (id: string) => void; phone?: boolean }) {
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
        phone
          ? "flex min-h-[calc(100svh-330px)] w-full flex-col rounded-[var(--radius-lg)]"
          : "flex h-[var(--board-h,calc(100svh-250px))] min-h-[380px] w-[304px] shrink-0 flex-col rounded-[var(--radius-lg)] transition-colors",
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
        <ol className={cx("flex min-h-12 flex-1 flex-col gap-1.5 px-2 pb-2", !phone && "overflow-y-auto overscroll-y-contain")}>
          {songs.map((s) =>
            phone ? (
              <li key={s.id} data-card>
                <Card song={s} lane={lane.id} board={board} />
              </li>
            ) : (
              <SortableCard key={s.id} song={s} lane={lane.id} board={board} />
            ),
          )}
          {songs.length === 0 && !finding && (
            <li className="grid flex-1 place-items-center rounded-[var(--radius-md)] border border-dashed border-ink/15 px-3 py-6 text-center text-[13px] text-ink-3">
              {bucket ? (lane.kind === "unsure" ? (phone ? "Nothing flagged" : "Drop here to flag") : "All sorted") : (
                <span>
                  {phone ? "No songs yet." : "Drop songs here, or"}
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

/**
 * Sideways scrolling that works with any mouse:
 * the normal wheel scrolls the board sideways (unless it's over a column that can still scroll),
 * and dragging empty space pans it, like Trello.
 */
function useBoardScroll() {
  const ref = useRef<HTMLDivElement>(null);
  // the board fills the window exactly, so the page never scrolls under it: only the columns move
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    root.classList.add("board-fit");
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      const chrome = parseFloat(getComputedStyle(root).getPropertyValue("--chrome-b")) || 0;
      el.style.setProperty("--board-h", `${Math.max(380, Math.round(window.innerHeight - top - chrome - 12 - 40))}px`);
    };
    fit();
    const t = setTimeout(fit, 300);
    window.addEventListener("resize", fit);
    window.addEventListener("chrome-change", fit);
    return () => {
      clearTimeout(t);
      root.classList.remove("board-fit");
      window.removeEventListener("resize", fit);
      window.removeEventListener("chrome-change", fit);
    };
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A mouse wheel over a column scrolls that column, always (never jumps sideways at its end).
    // Over the board's background and headers it moves the board sideways, smoothly.
    let goal: number | null = null;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY) || el.scrollWidth <= el.clientWidth) return;
      const list = (e.target as HTMLElement).closest("ol");
      if (list && el.contains(list) && list.scrollHeight > list.clientHeight + 1) return;
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientWidth : 1);
      const max = el.scrollWidth - el.clientWidth;
      if (Math.abs(d) < 40) {
        // trackpads already send smooth, small steps
        goal = null;
        el.scrollLeft += d;
        return;
      }
      goal = Math.max(0, Math.min(max, (goal ?? el.scrollLeft) + d * 1.4));
      el.scrollTo({ left: goal, behavior: "smooth" });
      clearTimeout(idle);
      idle = setTimeout(() => (goal = null), 350);
    };
    let drag: { x: number; left: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      const t = e.target as HTMLElement;
      // only on empty space: not on songs, buttons, inputs or links
      if (t.closest("[data-card], button, a, input, textarea, select, [role=menu], form")) return;
      drag = { x: e.clientX, left: el.scrollLeft };
      el.classList.add("dragging");
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      el.scrollLeft = drag.left - (e.clientX - drag.x);
    };
    const up = () => {
      drag = null;
      el.classList.remove("dragging");
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, []);
  return ref;
}

/** Left/right buttons on computers, shown only when there's more board that way. */
function ScrollArrows({ el }: { el: React.RefObject<HTMLDivElement | null> }) {
  const [can, setCan] = useState({ l: false, r: false });
  useEffect(() => {
    const n = el.current;
    if (!n) return;
    const f = () => setCan({ l: n.scrollLeft > 4, r: n.scrollLeft + n.clientWidth < n.scrollWidth - 4 });
    f();
    n.addEventListener("scroll", f, { passive: true });
    const ro = new ResizeObserver(f);
    ro.observe(n);
    return () => (n.removeEventListener("scroll", f), ro.disconnect());
  }, [el]);
  const go = (d: number) => el.current?.scrollBy({ left: d * Math.max(300, (el.current?.clientWidth ?? 600) * 0.8), behavior: "smooth" });
  return (
    <>
      {can.l && (
        <button onClick={() => go(-1)} aria-label="Scroll left" className="absolute top-1/2 -left-3 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-[var(--shadow-3)] hover:bg-ivory md:grid">
          <Icon name="chevronLeft" size={20} />
        </button>
      )}
      {can.r && (
        <button onClick={() => go(1)} aria-label="Scroll right" className="absolute top-1/2 -right-3 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-ink shadow-[var(--shadow-3)] hover:bg-ivory md:grid">
          <Icon name="chevronRight" size={20} />
        </button>
      )}
    </>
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
          <ul className="mt-1 max-h-[300px] overflow-y-auto overscroll-y-contain">
            {shown.map((t) => (
              <FindRow key={t.key} track={t} queue={shown} target={lane.id} small />
            ))}
          </ul>
        </>
      )}
    </div>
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
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }} {...attributes} {...listeners} data-card className="touch-manipulation select-none [-webkit-touch-callout:none]">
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
        <div className="mt-0.5 flex items-center gap-1.5 overflow-hidden whitespace-nowrap">
          {board !== "b-lang" && <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-3"><span className="h-1.5 w-1.5 rounded-full" style={{ background: LANG[song.lang].color }} />{LANG[song.lang].short}</span>}
          {song.unsure && <span className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-[#6e4f12]"><Icon name="alert" size={11} />Not sure</span>}
          {s !== 0 && <span className={cx("num inline-flex items-center gap-0.5 text-[11.5px] font-semibold", s > 0 ? "text-sage-700" : "text-brick")} title="Votes"><Icon name={s > 0 ? "thumbUp" : "thumbDown"} size={11} />{Math.abs(s)}</span>}
          {ban && <span className="inline-flex items-center gap-0.5 text-[11.5px] font-semibold text-brick"><Icon name="ban" size={11} />Avoid</span>}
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

/**
 * The board on a phone: one column at a time, full width.
 * The page scrolls up and down like any page (nothing scrolls inside it),
 * a sideways swipe moves to the next or previous column, and the tabs on top jump anywhere.
 * Nothing can be dragged by accident: songs move from their menu or their sheet.
 */
function PhoneBoard({ lanes: all, board, filter, onDetails, onDelete }: { lanes: Lane[]; board: string; filter?: (s: Song) => boolean; onDetails: (id: string) => void; onDelete: (id: string) => void }) {
  const { space } = useStore();
  const key = `wm.col.${board}`;
  const [laneId, setLaneId] = useState<string>(() => {
    try {
      return sessionStorage.getItem(key) ?? all[0]?.id;
    } catch {
      return all[0]?.id;
    }
  });
  const idx = Math.max(0, all.findIndex((l) => l.id === laneId));
  const lane = all[idx];
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const g = useRef<{ x: number; y: number; t: number; id: number; lock: "x" | "y" | null } | null>(null);
  const swiped = useRef(false);

  const go = (to: number, from?: "left" | "right") => {
    const n = Math.max(0, Math.min(all.length - 1, to));
    const next = all[n];
    if (!next) return;
    try {
      sessionStorage.setItem(key, next.id);
    } catch {
      /* ignore */
    }
    // keep your place: if you'd scrolled down the old column, start the new one at its top
    const top = (area.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 64 - 52;
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top) });
    if (from && n !== idx) {
      const w = area.current?.offsetWidth ?? 360;
      setAnim(false);
      setDx(from === "left" ? -w * 0.35 : w * 0.35);
      setLaneId(next.id);
      requestAnimationFrame(() => requestAnimationFrame(() => (setAnim(true), setDx(0))));
    } else {
      setAnim(true);
      setDx(0);
      setLaneId(next.id);
    }
  };

  // the active tab always in view
  useEffect(() => {
    const bar = tabs.current;
    const on = bar?.querySelector<HTMLElement>("[aria-selected=true]");
    if (bar && on) bar.scrollTo({ left: on.offsetLeft - bar.offsetWidth / 2 + on.offsetWidth / 2, behavior: "smooth" });
  }, [idx]);

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, select, [role=menu], [data-noswipe]")) return;
    g.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, lock: null };
    swiped.current = false;
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.lock) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      s.lock = Math.abs(mx) > Math.abs(my) * 1.2 ? "x" : "y";
      if (s.lock === "y") return void (g.current = null);
      swiped.current = true;
      setAnim(false);
    }
    // a little resistance past the first and last column
    const edge = (idx === 0 && mx > 0) || (idx === all.length - 1 && mx < 0);
    setDx(edge ? mx * 0.25 : mx);
  };
  const up = (e: React.PointerEvent) => {
    const s = g.current;
    g.current = null;
    if (!s || s.lock !== "x") return;
    const mx = e.clientX - s.x;
    const v = mx / Math.max(1, performance.now() - s.t);
    const w = area.current?.offsetWidth ?? 360;
    if ((mx < -w * 0.22 || v < -0.45) && idx < all.length - 1) go(idx + 1, "right");
    else if ((mx > w * 0.22 || v > 0.45) && idx > 0) go(idx - 1, "left");
    else {
      setAnim(true);
      setDx(0);
    }
  };
  const cancel = () => {
    g.current = null;
    setAnim(true);
    setDx(0);
  };

  if (!lane) return null;
  return (
    <DndContext sensors={[]}>
      <div className="sticky top-16 z-20 -mx-4 mb-3 border-b border-line/70 bg-ivory/95 backdrop-blur-md">
        <div ref={tabs} className="no-scrollbar flex gap-1 overflow-x-auto px-4 py-2" role="tablist" aria-label="Columns">
          {all.map((l, i) => {
            const n = laneSongs(space, l.id, board).length;
            const on = i === idx;
            return (
              <button
                key={l.id}
                role="tab"
                aria-selected={on}
                onClick={() => go(i, i > idx ? "right" : "left")}
                className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors", on ? "bg-ink text-ivory" : "text-ink-2 active:bg-ink/5")}
              >
                {l.color && <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />}
                {l.name}
                <span className={cx("num text-[12px]", on ? "text-ivory/70" : n ? "text-ink-3" : "text-ink-3/50")}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div
        ref={area}
        className="relative touch-pan-y"
        onPointerDownCapture={down}
        onPointerMoveCapture={move}
        onPointerUpCapture={up}
        onPointerCancelCapture={cancel}
        onClickCapture={(e) => {
          if (swiped.current) {
            e.stopPropagation();
            e.preventDefault();
            swiped.current = false;
          }
        }}
      >
        <div
          key={lane.id}
          style={{ transform: dx ? `translate3d(${dx}px,0,0)` : undefined, transition: anim ? "transform 260ms var(--ease-out)" : "none", opacity: dx ? Math.max(0.55, 1 - Math.abs(dx) / 700) : 1 }}
        >
          <Column lane={lane} board={board} filter={filter} onDetails={onDetails} onDelete={onDelete} phone />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-[13px] text-ink-3">
        <button className="flex h-10 items-center gap-1 rounded-full px-3 disabled:opacity-30" disabled={idx === 0} onClick={() => go(idx - 1, "left")}>
          <Icon name="chevronLeft" size={16} /> {all[idx - 1]?.name ?? ""}
        </button>
        <span className="num">{idx + 1} / {all.length}</span>
        <button className="flex h-10 items-center gap-1 rounded-full px-3 disabled:opacity-30" disabled={idx === all.length - 1} onClick={() => go(idx + 1, "right")}>
          {all[idx + 1]?.name ?? ""} <Icon name="chevronRight" size={16} />
        </button>
      </div>
      <AddColumn board={board} />
    </DndContext>
  );
}
