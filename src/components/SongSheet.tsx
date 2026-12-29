"use client";

import Link from "next/link";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Face, Sheet } from "./ui";
import { EnergyDots, Votes } from "./music";
import { useActions, useAvoid, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { ENERGY, bannedMatch, boards, fmtDur } from "@/lib/model";

/* One details panel for the whole app: any view calls openSong(id). */
const Ctx = createContext<(id: string) => void>(() => {});
export const useOpenSong = () => useContext(Ctx);

export function SongSheetProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  return (
    <Ctx.Provider value={setId}>
      {children}
      <SongSheet id={id} onClose={() => setId(null)} />
    </Ctx.Provider>
  );
}

function SongSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { space } = useStore();
  const { patch, addTo, removeFrom, del } = useActions();
  const player = usePlayer();
  const song = space.songs.find((s) => s.id === id);
  const [note, setNote] = useState("");
  useEffect(() => setNote(song?.note ?? ""), [song?.id, song?.note]);
  const t = song?.track;
  const by = space.people.find((p) => p.id === song?.addedBy);
  const avoid = useAvoid();
  const ban = t ? bannedMatch(space, t) : undefined;

  return (
    <Sheet open={!!song} onClose={onClose} title={t?.title ?? ""} subtitle={t ? <><Link href={t.artistId ? `/artist/${t.artistId}` : `/artist/find?name=${encodeURIComponent(t.artist.split(/,| & /)[0])}`} onClick={onClose} className="text-sage-700 hover:underline">{t.artist}</Link>{t.album ? ` · ${t.album}` : ""}</> : ""}>
      {song && t && (
        <div className="grid gap-6">
          <div className="flex items-center gap-4">
            <div className="h-28 w-28 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-sand shadow-[var(--shadow-2)]">
              {t.artwork && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.artwork} alt="" className="h-full w-full object-cover" />
              )}
            </div>
            <div className="grid gap-2">
              <button className="btn btn-primary btn-sm" onClick={() => (player.isCurrent(t) ? player.toggle() : player.play([t]))} disabled={!t.preview && !(player.full && t.appleId)}>
                <Icon name={player.isCurrent(t) && player.playing ? "pause" : "play"} size={15} className="fill-current" />
                {player.isCurrent(t) && player.playing ? "Pause" : "Listen"}
              </button>
              {t.url && (
                <a className="btn btn-secondary btn-sm" href={t.url} target="_blank" rel="noopener noreferrer">
                  <Icon name="external" size={15} /> Apple Music
                </a>
              )}
              <p className="num text-[13px] text-ink-3">
                {t.durationMs ? fmtDur(t.durationMs) : ""}
                {t.year ? ` · ${t.year}` : ""}
                {t.genre ? ` · ${t.genre}` : ""}
              </p>
            </div>
          </div>

          {ban && (
            <p className="flex items-center gap-2 rounded-[var(--radius-md)] bg-brick-50 px-3.5 py-2.5 text-[14px] text-brick">
              <Icon name="ban" size={16} /> On the avoid list{ban.reason ? `: ${ban.reason}` : ""}
            </p>
          )}
          {boards(space).map((b) => (
            <section key={b.id}>
              <p className="label">{b.name}</p>
              {b.kind === "moments" && <p className="hint !mt-0 mb-2">A song can be in as many as you like.</p>}
              <div className="flex flex-wrap gap-1.5">
                {b.lists.map((g) => {
                  const on = g.songs.includes(song.id);
                  return (
                    <button key={g.id} className="chip !h-9 !text-[14px]" data-on={on} onClick={() => (on ? removeFrom(song.id, g.id) : addTo(song.id, g.id))}>
                      {on ? <Icon name="check" size={14} /> : g.color ? <span className="h-2 w-2 rounded-full" style={{ background: g.color }} /> : <Icon name={g.icon as never} size={14} />} {g.name}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <div className="grid grid-cols-2 gap-2">
            <button className="press flex items-center gap-2.5 rounded-[var(--radius-md)] bg-white px-3.5 py-3 text-left shadow-[var(--shadow-1)]" aria-pressed={!!song.unsure} onClick={() => patch(song.id, { unsure: !song.unsure })}>
              <Icon name="alert" className={song.unsure ? "text-ochre" : "text-ink-3"} />
              <span className="flex-1 text-[14.5px] font-semibold">Not sure</span>
              <span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${song.unsure ? "bg-ochre" : "bg-ink/15"}`}>
                <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${song.unsure ? "translate-x-4" : ""}`} />
              </span>
            </button>
            <button className="press flex items-center gap-2.5 rounded-[var(--radius-md)] bg-white px-3.5 py-3 text-left shadow-[var(--shadow-1)]" aria-pressed={!!song.must} onClick={() => patch(song.id, { must: !song.must })}>
              <Icon name="star" className={song.must ? "fill-ochre text-ochre" : "text-ink-3"} />
              <span className="flex-1 text-[14.5px] font-semibold">Must play</span>
              <span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${song.must ? "bg-ochre" : "bg-ink/15"}`}>
                <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${song.must ? "translate-x-4" : ""}`} />
              </span>
            </button>
          </div>

          <section className="grid grid-cols-2 gap-4">
            <div>
              <p className="label">Energy</p>
              <div className="flex items-center gap-2">
                <EnergyDots value={song.energy} onChange={(v) => patch(song.id, { energy: v })} />
                <span className="text-[14px] text-ink-2">{ENERGY[song.energy]}</span>
              </div>
            </div>
            <div>
              <p className="label">Votes</p>
              <Votes song={song} />
            </div>
          </section>

          <label>
            <span className="label">Note for the DJ</span>
            <textarea
              className="field text-[15px]"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => note.trim() !== (song.note ?? "") && patch(song.id, { note: note.trim() || undefined })}
              placeholder="e.g. start at 0:45, fade out after the second chorus"
            />
          </label>

          <div className="flex items-center gap-2 border-t border-line pt-4 text-[13.5px] text-ink-3">
            <Face p={by} size={22} />
            <span className="flex-1">
              Added by {by?.name ?? "someone"} · {new Date(song.addedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
            </span>
            {!ban && (
              <button className="btn btn-sm btn-ghost" onClick={() => avoid.add({ kind: "artist", artist: t.artist, text: t.artist, artwork: t.artwork })} title="Put this artist on the avoid list">
                <Icon name="ban" size={15} /> Avoid artist
              </button>
            )}
            <button
              className="btn btn-sm text-brick hover:bg-brick-50"
              onClick={() => {
                del(song.id);
                onClose();
              }}
            >
              <Icon name="trash" size={15} /> Delete
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
