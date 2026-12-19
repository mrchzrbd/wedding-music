"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Modal } from "./ui";
import { LangChip, SectionChips, Votes } from "./music";
import { useActions, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { MOMENTS, UNSORTED, UNSURE, bannedMatch, boardById, fmtDur, laneName, laneSongs } from "@/lib/model";

/* Review mode, available from anywhere: startReview(laneId). */
const Ctx = createContext<(lane: string, board?: string) => void>(() => {});
export const useReview = () => useContext(Ctx);

export function TriageProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<{ lane: string | null; board: string }>({ lane: null, board: MOMENTS });
  const open = useCallback((lane: string, board?: string) => setSt({ lane, board: board ?? MOMENTS }), []);
  return (
    <Ctx.Provider value={open}>
      {children}
      <Triage lane={st.lane} board={st.board} onClose={() => setSt((x) => ({ ...x, lane: null }))} />
    </Ctx.Provider>
  );
}

/**
 * One song at a time; it starts playing; you decide.
 * Keys: 1-9 add to a section, N not sure, X delete, → skip, space play/pause.
 */
function Triage({ lane, board, onClose }: { lane: string | null; board: string; onClose: () => void }) {
  const { space } = useStore();
  const targets = boardById(space, board).lists;
  const { drop, patch, del } = useActions();
  const player = usePlayer();
  const [ids, setIds] = useState<string[]>([]);
  const [pos, setPos] = useState(0);
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!lane) return;
    setIds(laneSongs(space, lane, board).map((s) => s.id));
    setPos(0);
    setDone(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lane]);

  const song = useMemo(() => space.songs.find((s) => s.id === ids[pos]), [ids, pos, space.songs]);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!lane) {
      last.current = null;
      return;
    }
    if (!song || last.current === song.id) return;
    last.current = song.id;
    if (song.track.preview || player.full) player.play([song.track], 0, "Review");
  }, [song, lane, player]);

  const next = () => setPos((p) => p + 1);
  const into = (seg: string) => {
    if (!song) return;
    drop(song.id, seg, lane === UNSURE ? UNSURE : undefined);
    setDone((d) => d + 1);
    next();
  };
  const keepAsIs = () => {
    if (!song) return;
    patch(song.id, { unsure: false });
    setDone((d) => d + 1);
    next();
  };
  const unsure = () => {
    if (!song) return;
    patch(song.id, { unsure: true });
    setDone((d) => d + 1);
    next();
  };
  const remove = () => {
    if (!song) return;
    del(song.id);
    setDone((d) => d + 1);
    next();
  };

  useEffect(() => {
    if (!lane || !song) return;
    const k = (e: KeyboardEvent) => {
      if (/input|textarea/i.test((e.target as HTMLElement).tagName)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= Math.min(9, targets.length)) into(targets[n - 1].id);
      else if (e.key.toLowerCase() === "n" && lane !== UNSURE) unsure();
      else if (e.key.toLowerCase() === "x") remove();
      else if (e.key === "ArrowRight") next();
      else if (e.key === " ") {
        e.preventDefault();
        player.toggle();
      } else return;
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const left = Math.max(0, ids.length - pos);
  const inSegs = song ? new Set(targets.filter((g) => g.songs.includes(song.id)).map((g) => g.id)) : new Set<string>();
  const ban = song ? bannedMatch(space, song.track) : undefined;

  return (
    <Modal open={!!lane} onClose={onClose} size="lg" bare>
      <div className="p-5 md:p-7">
        <div className="flex items-center gap-3">
          <p className="eyebrow flex-1">
            Review · {lane ? laneName(space, lane) : ""} · <span className="num">{left} left</span>
            {done ? <span className="num"> · {done} done</span> : null}
          </p>
          <button className="icon-btn -mr-2" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {!song ? (
          <div className="py-12 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-sage-600 text-white" style={{ animation: "pop 400ms var(--ease-spring) both" }}>
              <Icon name="check" size={26} />
            </span>
            <h2 className="display mt-4 text-[28px]">All done</h2>
            <p className="mt-1 text-ink-3">{done ? `You went through ${done} songs.` : "Nothing left in here."}</p>
            <button className="btn btn-primary mt-5" onClick={onClose}>
              Close
            </button>
          </div>
        ) : (
          <div key={song.id} style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
            <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-end">
              <button
                className="group relative h-40 w-40 shrink-0 overflow-hidden rounded-[var(--radius-lg)] bg-sand shadow-[var(--shadow-3)]"
                onClick={() => (player.isCurrent(song.track) ? player.toggle() : player.play([song.track], 0, "Review"))}
                aria-label="Play or pause"
              >
                {song.track.artwork && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={song.track.artwork} alt="" className="h-full w-full object-cover" />
                )}
                <span className="absolute inset-0 grid place-items-center bg-ink/30 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Icon name={player.isCurrent(song.track) && player.playing ? "pause" : "play"} size={36} className="fill-current" />
                </span>
                {player.isCurrent(song.track) && (
                  <span className="absolute inset-x-0 bottom-0 h-1.5 bg-black/30">
                    <span className="block h-full bg-clay-300" style={{ width: `${player.progress * 100}%` }} />
                  </span>
                )}
              </button>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h2 className="display text-[28px] leading-tight">{song.track.title}</h2>
                <p className="text-[16px] text-ink-2">{song.track.artist}</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <LangChip lang={song.lang} />
                  {song.track.durationMs && <span className="num text-[13px] text-ink-3">{fmtDur(song.track.durationMs)}</span>}
                  <Votes song={song} />
                  <SectionChips song={song} max={3} />
                </div>
                {song.note && <p className="mt-2 text-[14px] text-ink-2 italic">“{song.note}”</p>}
                {ban && <p className="mt-2 text-[14px] font-semibold text-brick">On the avoid list{ban.reason ? `: ${ban.reason}` : ""}</p>}
              </div>
            </div>

            <p className="eyebrow mt-7 mb-2">{lane === UNSORTED ? "Put it in…" : "Add it to…"}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {targets.map((g, k) => (
                <button
                  key={g.id}
                  className="press flex items-center gap-2.5 rounded-[var(--radius-md)] bg-white px-3 py-2.5 text-left text-[14.5px] font-medium shadow-[var(--shadow-1)] hover:bg-sage-50 hover:shadow-[var(--shadow-2)] data-[on=true]:bg-sage-100"
                  data-on={inSegs.has(g.id)}
                  onClick={() => into(g.id)}
                >
                  {inSegs.has(g.id) || !g.color ? <Icon name={(inSegs.has(g.id) ? "check" : g.icon) as never} size={16} className="shrink-0 text-sage-600" /> : <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: g.color }} />}
                  <span className="min-w-0 flex-1 truncate">{g.name}</span>
                  {k < 9 && <kbd className="hidden rounded bg-linen px-1.5 text-[11px] text-ink-3 sm:inline">{k + 1}</kbd>}
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {lane === UNSURE ? (
                <button className="btn btn-secondary flex-1" onClick={keepAsIs}>
                  <Icon name="check" size={16} /> Sure now, keep as is
                </button>
              ) : (
                <button className="btn btn-secondary flex-1" onClick={unsure}>
                  <Icon name="alert" size={16} /> Not sure <kbd className="hidden text-[11px] text-ink-3 sm:inline">N</kbd>
                </button>
              )}
              <button className="btn flex-1 bg-white text-brick shadow-[var(--shadow-1)] hover:bg-brick-50" onClick={remove}>
                <Icon name="trash" size={16} /> Delete <kbd className="hidden text-[11px] sm:inline">X</kbd>
              </button>
              <button className="btn btn-ghost flex-1" onClick={next}>
                Skip <Icon name="arrowRight" size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
