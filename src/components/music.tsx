"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Face, Menu, MenuItem, cx } from "./ui";
import { useActions, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { guessLang } from "@/lib/lang";
import { ENERGY, LANG, LANGS, STATUS, bannedMatch, can, findDuplicate, fmtDur, laneName, lanes, score, uid, type Item, type Lang, type Status, type Track } from "@/lib/model";

/* ------------------------------------------------------------------ */
export function Artwork({ track, size = 48, className, queue, label }: { track: Track; size?: number; className?: string; queue?: Track[]; label?: string }) {
  const p = usePlayer();
  const on = p.isCurrent(track);
  const playable = !!track.preview || (p.full && !!track.appleId);
  return (
    <button
      type="button"
      onClick={() => {
        if (!playable) return;
        if (on) return p.toggle();
        if (queue) p.play(queue, Math.max(0, queue.findIndex((t) => t.key === track.key)), label);
        else p.play([track]);
      }}
      aria-label={on && p.playing ? `Pause ${track.title}` : `Play ${track.title}`}
      className={cx("group/art relative shrink-0 overflow-hidden rounded-[10px] bg-sand", !playable && "cursor-default", className)}
      style={{ width: size, height: size }}
    >
      {track.artwork ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={track.artwork} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center text-ink-3">
          <Icon name="music" size={size * 0.4} />
        </span>
      )}
      {playable && (
        <span className={cx("absolute inset-0 grid place-items-center bg-ink/45 text-white transition-opacity", on ? "opacity-100" : "opacity-0 group-hover/art:opacity-100 group-focus-visible/art:opacity-100")}>
          {on && p.playing ? <Eq /> : <Icon name="play" size={Math.max(14, size * 0.34)} className="fill-current" />}
        </span>
      )}
    </button>
  );
}

function Eq() {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="w-[3px] origin-bottom rounded-full bg-white" style={{ animation: `eq 900ms ${i * 140}ms ease-in-out infinite alternate`, height: "100%" }} />
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
export function LangChip({ lang, onChange, small }: { lang: Lang; onChange?: (l: Lang) => void; small?: boolean }) {
  const l = LANG[lang];
  const chip = (open?: () => void) => (
    <button
      type="button"
      onClick={open}
      disabled={!onChange}
      className={cx("inline-flex items-center gap-1.5 rounded-full font-semibold whitespace-nowrap disabled:cursor-default", small ? "h-6 px-2 text-[12px]" : "h-7 px-2.5 text-[12.5px]")}
      style={{ background: `${l.color}1f`, color: l.color }}
      title="Language"
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: l.color }} />
      {l.short}
    </button>
  );
  if (!onChange) return chip();
  return (
    <Menu align="left" trigger={(open) => chip(open)}>
      {(close) =>
        LANGS.map((x) => (
          <MenuItem key={x.id} on={x.id === lang} onClick={() => (onChange(x.id), close())}>
            <span className="inline-flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: x.color }} />
              {x.label}
            </span>
          </MenuItem>
        ))
      }
    </Menu>
  );
}

export function EnergyDots({ value, onChange }: { value: number; onChange?: (v: number) => void }) {
  return (
    <span className="inline-flex items-center gap-[3px]" title={`Energy: ${ENERGY[value]}`} role={onChange ? "radiogroup" : undefined} aria-label="Energy">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          role={onChange ? "radio" : undefined}
          aria-checked={n === value}
          aria-label={ENERGY[n]}
          className="grid h-6 w-[11px] place-items-center disabled:cursor-default"
        >
          <span className={cx("w-[6px] rounded-full transition-colors", n <= value ? "bg-clay-500" : "bg-ink/12")} style={{ height: 6 + n * 2.4 }} />
        </button>
      ))}
    </span>
  );
}

export function Votes({ item }: { item: Item }) {
  const { me, space } = useStore();
  const { vote } = useActions();
  const mine = me ? item.votes[me.id] : undefined;
  const ups = Object.entries(item.votes).filter(([, v]) => v === 1).map(([id]) => space.people.find((p) => p.id === id)?.name ?? "?");
  const downs = Object.entries(item.votes).filter(([, v]) => v === -1).map(([id]) => space.people.find((p) => p.id === id)?.name ?? "?");
  const s = score(item);
  return (
    <span className="inline-flex items-center rounded-full bg-linen">
      <button
        className={cx("grid h-8 w-8 place-items-center rounded-full transition-colors", mine === 1 ? "text-sage-700" : "text-ink-3 hover:text-ink")}
        onClick={() => vote(item.id, mine === 1 ? 0 : 1)}
        aria-pressed={mine === 1}
        aria-label="Vote yes"
        title={ups.length ? `Yes: ${ups.join(", ")}` : "Vote yes"}
      >
        <Icon name="thumbUp" size={15} className={mine === 1 ? "fill-sage-200" : ""} />
      </button>
      <span className={cx("num min-w-4 text-center text-[13px] font-semibold", s > 0 ? "text-sage-700" : s < 0 ? "text-brick" : "text-ink-3")}>{s > 0 ? `+${s}` : s}</span>
      <button
        className={cx("grid h-8 w-8 place-items-center rounded-full transition-colors", mine === -1 ? "text-brick" : "text-ink-3 hover:text-ink")}
        onClick={() => vote(item.id, mine === -1 ? 0 : -1)}
        aria-pressed={mine === -1}
        aria-label="Vote no"
        title={downs.length ? `No: ${downs.join(", ")}` : "Vote no"}
      >
        <Icon name="thumbDown" size={15} />
      </button>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Adding songs                                                       */
/* ------------------------------------------------------------------ */
export function useAddTrack() {
  const { space, update, me, toast } = useStore();
  const { removeItem } = useActions();
  return async (track: Track, segment: string, opts?: { lang?: Lang; force?: boolean }) => {
    if (!me) return null;
    const dup = findDuplicate(space, track);
    if (dup && !opts?.force) {
      toast(`Already in ${laneName(space, dup.segment)}`, { tone: "error" });
      return null;
    }
    const ban = bannedMatch(space, track);
    if (ban && !opts?.force) toast(`Heads up: “${ban.text}” is on the do-not-play list`, { tone: "error" });
    // a suggestion from Deezer: find the Apple Music version so links and full playback work
    let t = track;
    if (!t.appleId) {
      try {
        const r = await fetch(`/api/resolve?artist=${encodeURIComponent(t.artist)}&title=${encodeURIComponent(t.title)}&cc=${space.settings.country}`).then((x) => x.json());
        if (r.track) t = { ...r.track, preview: r.track.preview ?? t.preview, artwork: r.track.artwork ?? t.artwork };
      } catch {
        /* keep the Deezer copy */
      }
    }
    const seg = space.segments.find((s) => s.id === segment);
    const status: Status = can(me, "edit") ? "in" : "proposed";
    const where = laneName(space, segment);
    const item: Item = {
      id: uid(),
      track: t,
      segment,
      status,
      lang: opts?.lang ?? guessLang(t),
      energy: seg ? Math.round((seg.energy[0] + seg.energy[1]) / 2) : 3,
      addedBy: me.id,
      addedAt: Date.now(),
      votes: { [me.id]: 1 },
    };
    update((s) => ({ ...s, items: [...s.items, item] }), `${status === "proposed" ? "proposed" : "added"} “${t.title}” to ${where}`, item.id);
    toast(`Added to ${where}`, {
      tone: "success",
      action: { label: "Undo", run: () => removeItem(item.id, t.title) },
    });
    return item;
  };
}

/** "+ Add" with a moment picker. */
export function AddButton({ track, lang, segment, compact }: { track: Track; lang?: Lang; segment?: string; compact?: boolean }) {
  const { space, me } = useStore();
  const add = useAddTrack();
  const [busy, setBusy] = useState(false);
  const dup = findDuplicate(space, track);
  if (dup) {
    const name = laneName(space, dup.segment);
    return (
      <span className="badge badge-sage shrink-0" title={`In ${name}`}>
        <Icon name="check" size={13} /> {compact ? "" : name}
      </span>
    );
  }
  if (!me) return null;
  const go = async (seg: string) => {
    setBusy(true);
    await add(track, seg, { lang });
    setBusy(false);
  };
  if (segment)
    return (
      <button className="btn btn-sm btn-secondary shrink-0" onClick={() => go(segment)} disabled={busy}>
        {busy ? <span className="spinner" /> : <Icon name="plus" size={16} />}
        {compact ? "" : "Add"}
      </button>
    );
  return (
    <Menu
      trigger={(open) => (
        <button className="btn btn-sm btn-secondary shrink-0" onClick={open} disabled={busy} aria-haspopup="menu">
          {busy ? <span className="spinner" /> : <Icon name="plus" size={16} />}
          {compact ? "" : "Add"}
        </button>
      )}
    >
      {(close) => (
        <div className="max-h-[50vh] overflow-y-auto">
          <p className="eyebrow px-3.5 pt-1.5 pb-1 !text-[11px]">Put it in</p>
          {lanes(space).map((l, k) => (
            <div key={l.id} className={k === 2 ? "mt-1 border-t border-line pt-1" : ""}>
              <MenuItem icon={l.icon as never} onClick={() => (close(), go(l.id))}>
                {l.name}
              </MenuItem>
            </div>
          ))}
        </div>
      )}
    </Menu>
  );
}

/** A found song (search, chart, suggestion). */
export function TrackLine({ track, queue, right, sub, lang }: { track: Track; queue?: Track[]; right?: ReactNode; sub?: ReactNode; lang?: Lang }) {
  return (
    <div className="flex items-center gap-3 rounded-[var(--radius-md)] px-2 py-2 hover:bg-white/70">
      <Artwork track={track} queue={queue} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold leading-tight">
          {track.title}
          {track.explicit && <span className="ml-1.5 rounded bg-ink/10 px-1 text-[10px] font-bold text-ink-2 align-middle">E</span>}
        </p>
        <p className="truncate text-[13.5px] text-ink-3">
          {track.artist}
          {track.year ? ` · ${track.year}` : ""}
          {track.durationMs ? ` · ${fmtDur(track.durationMs)}` : ""}
        </p>
        {sub}
      </div>
      {lang && <span className="hidden sm:block"><LangChip lang={lang} small /></span>}
      {right}
    </div>
  );
}

