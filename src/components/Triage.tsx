"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { Modal, cx } from "./ui";
import { LangChip, Votes } from "./music";
import { useActions, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { REVIEW, can, fmtDur, type Item } from "@/lib/model";

/**
 * Review mode: one song at a time, it starts playing, you decide.
 * Keys: 1-9 pick a section, N not sure, X cut, → skip, space play/pause.
 */
export function Triage({ lane, onClose }: { lane: string | null; onClose: () => void }) {
  const { space, me, update } = useStore();
  const { removeItem } = useActions();
  const player = usePlayer();
  const edit = can(me, "edit");
  // freeze the list when review starts so songs don't jump around
  const [ids, setIds] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!lane) return;
    setIds(space.items.filter((i) => i.segment === lane).map((i) => i.id));
    setPos(0);
    setDone(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lane]);

  const item: Item | undefined = useMemo(() => {
    for (let k = pos; k < ids.length; k++) {
      const it = space.items.find((i) => i.id === ids[k]);
      if (it && it.segment === lane) return it;
    }
    return undefined;
  }, [ids, pos, space.items, lane]);

  // auto-play each song as it comes up
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!lane || !item || last.current === item.id) return;
    last.current = item.id;
    if (item.track.preview || player.full) player.play([item.track], 0, "Review");
  }, [item, lane, player]);
  useEffect(() => {
    if (!lane) last.current = null;
  }, [lane]);

  const advance = () => {
    const k = ids.indexOf(item?.id ?? "");
    setPos(k + 1);
  };
  const moveTo = (seg: string) => {
    if (!item) return;
    const name = seg === REVIEW ? "Not sure" : space.segments.find((s) => s.id === seg)?.name;
    update((s) => ({ ...s, items: [...s.items.filter((i) => i.id !== item.id), { ...item, segment: seg, status: "in" }] }), `sorted “${item.track.title}” into ${name}`, item.id);
    setDone((d) => d + 1);
    advance();
  };
  const cut = () => {
    if (!item) return;
    removeItem(item.id, item.track.title);
    setDone((d) => d + 1);
    advance();
  };

  useEffect(() => {
    if (!lane || !item) return;
    const k = (e: KeyboardEvent) => {
      if (/input|textarea/i.test((e.target as HTMLElement).tagName)) return;
      const n = Number(e.key);
      if (edit && n >= 1 && n <= Math.min(9, space.segments.length)) moveTo(space.segments[n - 1].id);
      else if (edit && e.key.toLowerCase() === "n" && lane !== REVIEW) moveTo(REVIEW);
      else if (edit && e.key.toLowerCase() === "x") cut();
      else if (e.key === "ArrowRight") advance();
      else if (e.key === " ") {
        e.preventDefault();
        player.toggle();
      } else return;
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const left = ids.slice(pos).filter((id) => space.items.find((i) => i.id === id)?.segment === lane).length;
  const title = lane === REVIEW ? "Review: not sure" : "Sort: unsorted";

  return (
    <Modal open={!!lane} onClose={onClose} size="lg" bare>
      <div className="p-5 md:p-7">
        <div className="flex items-center gap-3">
          <p className="eyebrow flex-1">
            {title} · <span className="num">{left} left</span>
            {done ? <span className="num"> · {done} done</span> : null}
          </p>
          <button className="icon-btn -mr-2" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {!item ? (
          <div className="py-12 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-sage-600 text-white" style={{ animation: "pop 400ms var(--ease-spring) both" }}>
              <Icon name="check" size={26} />
            </span>
            <h2 className="display mt-4 text-[28px]">All sorted</h2>
            <p className="mt-1 text-ink-3">{done ? `You went through ${done} songs.` : "Nothing left in here."}</p>
            <button className="btn btn-primary mt-5" onClick={onClose}>
              Back to the board
            </button>
          </div>
        ) : (
          <div key={item.id} style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
            <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-end">
              <button
                className="group relative h-44 w-44 shrink-0 overflow-hidden rounded-[var(--radius-lg)] bg-sand shadow-[var(--shadow-3)]"
                onClick={() => (player.isCurrent(item.track) ? player.toggle() : player.play([item.track], 0, "Review"))}
                aria-label="Play or pause"
              >
                {item.track.artwork && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.track.artwork} alt="" className="h-full w-full object-cover" />
                )}
                <span className="absolute inset-0 grid place-items-center bg-ink/30 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Icon name={player.isCurrent(item.track) && player.playing ? "pause" : "play"} size={36} className="fill-current" />
                </span>
                {player.isCurrent(item.track) && (
                  <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/30">
                    <span className="block h-full bg-clay-300" style={{ width: `${player.progress * 100}%` }} />
                  </span>
                )}
              </button>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h2 className="display text-[30px] leading-tight">{item.track.title}</h2>
                <p className="text-[16px] text-ink-2">{item.track.artist}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <LangChip lang={item.lang} />
                  {item.track.durationMs && <span className="num text-[13px] text-ink-3">{fmtDur(item.track.durationMs)}</span>}
                  <Votes item={item} />
                </div>
                {item.note && <p className="mt-2 text-[14px] text-ink-2 italic">“{item.note}”</p>}
              </div>
            </div>

            {edit ? (
              <>
                <p className="eyebrow mt-7 mb-2">Keep it in…</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {space.segments.map((s, k) => (
                    <button key={s.id} className="press flex items-center gap-2.5 rounded-[var(--radius-md)] bg-white px-3 py-2.5 text-left text-[14.5px] font-medium shadow-[var(--shadow-1)] hover:bg-sage-50 hover:shadow-[var(--shadow-2)]" onClick={() => moveTo(s.id)}>
                      <Icon name={s.icon as never} size={16} className="shrink-0 text-sage-600" />
                      <span className="min-w-0 flex-1 truncate">{s.name}</span>
                      {k < 9 && <kbd className="hidden rounded bg-linen px-1.5 text-[11px] text-ink-3 sm:inline">{k + 1}</kbd>}
                    </button>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {lane !== REVIEW && (
                    <button className="btn btn-secondary flex-1" onClick={() => moveTo(REVIEW)}>
                      <Icon name="alert" size={16} /> Not sure <kbd className="hidden text-[11px] text-ink-3 sm:inline">N</kbd>
                    </button>
                  )}
                  <button className={cx("btn flex-1 text-brick shadow-[var(--shadow-1)] hover:bg-brick-50", "bg-white")} onClick={cut}>
                    <Icon name="trash" size={16} /> Cut it <kbd className="hidden text-[11px] sm:inline">X</kbd>
                  </button>
                  <button className="btn btn-ghost flex-1" onClick={advance}>
                    Skip <Icon name="arrowRight" size={16} />
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-6 flex justify-end">
                <button className="btn btn-secondary" onClick={advance}>
                  Next <Icon name="arrowRight" size={16} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
