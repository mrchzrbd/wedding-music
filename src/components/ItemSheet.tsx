"use client";

import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { Face, Sheet, cx } from "./ui";
import { EnergyDots, Votes } from "./music";
import { useActions, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { ENERGY, LANGS, can, fmtDur, lanes } from "@/lib/model";

/** Everything about one song, and every action on it. */
export function ItemSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { space, me, update } = useStore();
  const { patchItem, removeItem } = useActions();
  const player = usePlayer();
  const item = space.items.find((i) => i.id === id);
  const [note, setNote] = useState("");
  useEffect(() => setNote(item?.note ?? ""), [item?.id, item?.note]);
  const edit = can(me, "edit");
  const t = item?.track;
  const by = space.people.find((p) => p.id === item?.addedBy);

  const move = (seg: string) => {
    if (!item || seg === item.segment) return;
    const name = lanes(space).find((l) => l.id === seg)?.name;
    update((s) => ({ ...s, items: [...s.items.filter((i) => i.id !== item.id), { ...item, segment: seg, status: "in" }] }), `moved “${item.track.title}” to ${name}`, item.id);
  };

  return (
    <Sheet open={!!item} onClose={onClose} title={t?.title ?? ""} subtitle={t ? `${t.artist}${t.album ? ` · ${t.album}` : ""}` : ""}>
      {item && t && (
        <div className="grid gap-6">
          <div className="flex items-center gap-4">
            <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-sand shadow-[var(--shadow-2)]">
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

          <section>
            <p className="label">Section</p>
            <div className="flex flex-wrap gap-1.5">
              {lanes(space).map((l) => (
                <button key={l.id} disabled={!edit} className={cx("chip !h-9 !text-[14px]", l.kind !== "section" && "!bg-linen")} data-on={item.segment === l.id} onClick={() => move(l.id)}>
                  <Icon name={l.icon as never} size={14} /> {l.name}
                </button>
              ))}
            </div>
          </section>

          <section>
            <p className="label">Language</p>
            <div className="flex flex-wrap gap-1.5">
              {LANGS.map((l) => (
                <button key={l.id} disabled={!edit} className="chip !h-9 !text-[14px]" data-on={item.lang === l.id} onClick={() => patchItem(item.id, { lang: l.id })}>
                  <span className="h-2 w-2 rounded-full" style={{ background: l.color }} />
                  {l.short}
                </button>
              ))}
            </div>
          </section>

          <section className="grid grid-cols-2 gap-4">
            <div>
              <p className="label">Energy</p>
              <div className="flex items-center gap-2">
                <EnergyDots value={item.energy} onChange={edit ? (v) => patchItem(item.id, { energy: v }) : undefined} />
                <span className="text-[14px] text-ink-2">{ENERGY[item.energy]}</span>
              </div>
            </div>
            <div>
              <p className="label">Team vote</p>
              <Votes item={item} />
            </div>
          </section>

          <label className="flex cursor-pointer items-center gap-3 rounded-[var(--radius-md)] bg-white px-4 py-3 shadow-[var(--shadow-1)]">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-ochre)]" checked={!!item.must} disabled={!edit} onChange={(e) => patchItem(item.id, { must: e.target.checked })} />
            <span className="flex-1">
              <span className="block font-semibold">Must play</span>
              <span className="block text-[13.5px] text-ink-3">Flagged for the DJ so it can't be skipped</span>
            </span>
            <Icon name="star" className={item.must ? "fill-ochre text-ochre" : "text-ink-3"} />
          </label>

          <label>
            <span className="label">Note for the DJ</span>
            <textarea
              className="field text-[15px]"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => note.trim() !== (item.note ?? "") && patchItem(item.id, { note: note.trim() || undefined })}
              placeholder="e.g. start at 0:45, fade out after the second chorus"
            />
          </label>

          <div className="flex items-center gap-2 border-t border-line pt-4 text-[13.5px] text-ink-3">
            <Face p={by} size={22} />
            <span className="flex-1">
              Added by {by?.name ?? "someone"} · {new Date(item.addedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
            </span>
            {(edit || item.addedBy === me?.id) && (
              <button
                className="btn btn-sm text-brick hover:bg-brick-50"
                onClick={() => {
                  removeItem(item.id, t.title);
                  onClose();
                }}
              >
                <Icon name="trash" size={15} /> Remove
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
