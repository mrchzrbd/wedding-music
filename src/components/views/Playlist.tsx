"use client";

import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMemo } from "react";
import { Icon, type IconName } from "../Icon";
import { Bar, Empty, cx } from "../ui";
import { SongRow } from "../music";
import { LangMix } from "../LangMix";
import { SuggestionList } from "../Suggest";
import { useSearch } from "../Shell";
import { useOpenSong } from "../SongSheet";
import { useReview } from "../Triage";
import { useActions, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { MOMENTS, UNSORTED, UNSURE, boardById, boardOfList, fmtMin, langMix, lanes, laneSongs, totalMs, type Song, type Track } from "@/lib/model";

/** A section (or Unsorted / Not sure) as a playlist. */
export function Playlist({ lane, compact, filter, board: b }: { lane: string; compact?: boolean; filter?: (s: Song) => boolean; board?: string }) {
  const { space } = useStore();
  const { reorder } = useActions();
  const search = useSearch();
  const player = usePlayer();
  const openSong = useOpenSong();
  const review = useReview();
  const board = b ?? (lane === UNSORTED || lane === UNSURE ? MOMENTS : boardOfList(space, lane));
  const info = lanes(space, board).find((l) => l.id === lane);
  const all = useMemo(() => laneSongs(space, lane, board), [space, lane, board]);
  const songs = filter ? all.filter(filter) : all;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!info) return <Empty icon="alert" title="This section doesn't exist any more" />;
  const isSection = info.kind === "section";
  const sortable = isSection && !filter;
  const ms = totalMs(all);
  const target = (info.seg?.minutes ?? 0) * 60_000;
  const queue: Track[] = songs.map((s) => s.track);
  const unsure = all.filter((s) => s.unsure).length;

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = all.map((s) => s.id);
    reorder(lane, arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  };

  return (
    <div>
      <header className={cx("flex flex-wrap items-start gap-4", compact ? "mb-4" : "card mb-5 bg-contour p-5 md:p-7")}>
        {!compact && (
          <span className={cx("grid h-14 w-14 shrink-0 place-items-center rounded-[var(--radius-md)]", info.kind === "section" ? "bg-sage-700 text-ivory" : info.kind === "unsure" ? "bg-ochre text-white" : "bg-ink text-ivory")}>
            <Icon name={info.icon as IconName} size={24} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {!compact && <p className="eyebrow">{boardById(space, board).name}{isSection ? "" : " · to do"}</p>}
          <h1 className={cx("display leading-tight", compact ? "text-[26px]" : "text-[34px] md:text-[42px]")}>{info.name}</h1>
          <p className="mt-0.5 text-[15px] text-ink-2">
            <span className="num">
              {all.length} {all.length === 1 ? "song" : "songs"} · {fmtMin(ms / 60_000)}
            </span>
            {unsure > 0 && isSection && <span className="text-[#6e4f12]"> · {unsure} not sure</span>}
            {info.hint ? <span className="text-ink-3"> · {info.hint}</span> : null}
          </p>
          {isSection && target > 0 && (
            <div className="mt-3 flex max-w-md items-center gap-3">
              <Bar value={ms / target} tone={ms > target * 1.15 ? "clay" : "sage"} className="flex-1" />
              <span className="num shrink-0 text-[13px] text-ink-3">
                {fmtMin(ms / 60_000)} of {fmtMin(target / 60_000)}
              </span>
            </div>
          )}
          {!compact && all.length > 0 && (
            <div className="mt-3 max-w-md">
              <LangMix ms={langMix(all)} />
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary btn-sm" disabled={!songs.length} onClick={() => player.play(queue, 0, info.name)}>
            <Icon name="play" size={14} className="fill-current" /> Play
          </button>
          {songs.length > 0 && (
            <button className={cx("btn btn-sm", info.kind === "section" ? "btn-secondary" : "btn-primary")} onClick={() => review(lane, board)}>
              <Icon name="sliders" size={15} /> Review one by one
            </button>
          )}
          <button className="btn btn-accent btn-sm" onClick={() => search.open(lane)}>
            <Icon name="plus" size={15} /> Add songs
          </button>
        </div>
      </header>

      {songs.length === 0 ? (
        <Empty
          icon={info.kind === "unsorted" ? "check" : "music"}
          title={info.kind === "unsorted" ? "Everything is sorted" : info.kind === "unsure" ? "No doubts right now" : filter ? "No songs match" : `Nothing in ${info.name} yet`}
          body={info.kind === "section" ? "Add songs from search, from Unsorted, or from the suggestions below." : info.kind === "unsure" ? "Flag a song “not sure” anywhere and it shows up here." : "New songs land here until they get a section."}
        />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={songs.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <ol className="grid gap-2">
              {songs.map((s, i) => (
                <Row key={s.id} song={s} n={i + 1} queue={queue} label={info.name} lane={lane} sortable={sortable} onOpen={openSong} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      {sortable && songs.length > 1 && <p className="mt-2 text-[13px] text-ink-3">Drag the handle to set the order. Tap a song for details and its DJ note.</p>}

      {!compact && (
        <section className="mt-10">
          <h2 className="display text-[24px]">Songs like these</h2>
          <p className="mb-3 text-[14px] text-ink-3">Recommendations from what's in {info.name}. Add puts them straight in here.</p>
          <SuggestionList items={all} lane={lane} max={12} empty={`Add two or three songs to ${info.name} and recommendations appear here.`} />
        </section>
      )}
    </div>
  );
}

function Row({ song, n, queue, label, lane, sortable, onOpen }: { song: Song; n: number; queue: Track[]; label: string; lane: string; sortable: boolean; onOpen: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: song.id, disabled: !sortable });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }} className={cx("relative", isDragging && "[&>div]:shadow-[var(--shadow-3)]")}>
      <SongRow
        song={song}
        n={n}
        queue={queue}
        label={label}
        lane={lane}
        onOpen={onOpen}
        handle={
          sortable ? (
            <button className="grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center text-ink-3 hover:text-ink active:cursor-grabbing" aria-label={`Reorder ${song.track.title}`} onClick={(e) => e.stopPropagation()} {...attributes} {...listeners}>
              <Icon name="grip" size={16} />
            </button>
          ) : undefined
        }
      />
    </li>
  );
}
