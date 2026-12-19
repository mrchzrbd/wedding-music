"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { Face, Menu, MenuItem, cx } from "./ui";
import { useActions, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { guessLang } from "@/lib/lang";
import { ENERGY, LANG, LANGS, UNSORTED, UNSURE, bannedMatch, findDuplicate, fmtDur, laneName, lanes, score, sectionsOf, uid, type Lang, type Song, type Track } from "@/lib/model";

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

export function Votes({ song, compact }: { song: Song; compact?: boolean }) {
  const { me, space } = useStore();
  const { vote } = useActions();
  const mine = me ? song.votes[me.id] : undefined;
  const who = (v: number) => Object.entries(song.votes).filter(([, x]) => x === v).map(([id]) => space.people.find((p) => p.id === id)?.name ?? "?");
  const s = score(song);
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-linen">
      <button
        className={cx("grid place-items-center rounded-full transition-colors", compact ? "h-7 w-7" : "h-8 w-8", mine === 1 ? "text-sage-700" : "text-ink-3 hover:text-ink")}
        onClick={(e) => (e.stopPropagation(), vote(song.id, mine === 1 ? 0 : 1))}
        aria-pressed={mine === 1}
        aria-label="Vote yes"
        title={who(1).length ? `Yes: ${who(1).join(", ")}` : "Vote yes"}
      >
        <Icon name="thumbUp" size={compact ? 13 : 15} className={mine === 1 ? "fill-sage-200" : ""} />
      </button>
      <span className={cx("num min-w-3 text-center font-semibold", compact ? "text-[12px]" : "text-[13px]", s > 0 ? "text-sage-700" : s < 0 ? "text-brick" : "text-ink-3")}>{s > 0 ? `+${s}` : s}</span>
      <button
        className={cx("grid place-items-center rounded-full transition-colors", compact ? "h-7 w-7" : "h-8 w-8", mine === -1 ? "text-brick" : "text-ink-3 hover:text-ink")}
        onClick={(e) => (e.stopPropagation(), vote(song.id, mine === -1 ? 0 : -1))}
        aria-pressed={mine === -1}
        aria-label="Vote no"
        title={who(-1).length ? `No: ${who(-1).join(", ")}` : "Vote no"}
      >
        <Icon name="thumbDown" size={compact ? 13 : 15} />
      </button>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Adding songs                                                       */
/* ------------------------------------------------------------------ */
export function useAddTrack() {
  const { space, update, me, toast } = useStore();
  const { del } = useActions();
  return async (track: Track, lane: string = UNSORTED, opts?: { lang?: Lang }) => {
    if (!me) return null;
    const dup = findDuplicate(space, track);
    if (dup) {
      // already in the library: just put it in this section too
      if (lane !== UNSORTED && lane !== UNSURE && !sectionsOf(space, dup.id).some((g) => g.id === lane)) {
        update((s) => ({ ...s, segments: s.segments.map((g) => (g.id === lane ? { ...g, songs: [...g.songs, dup.id] } : g)) }), `added “${dup.track.title}” to ${laneName(space, lane)}`, dup.id);
        toast(`Also added to ${laneName(space, lane)}`, { tone: "success" });
      } else toast("Already in the library", { tone: "error" });
      return dup;
    }
    const ban = bannedMatch(space, track);
    if (ban) toast(`Heads up: “${ban.text}” is on the do-not-play list`, { tone: "error" });
    let t = track;
    if (!t.appleId) {
      // a suggestion from Deezer: find the Apple Music version so links work
      try {
        const r = await fetch(`/api/resolve?artist=${encodeURIComponent(t.artist)}&title=${encodeURIComponent(t.title)}&cc=${space.settings.country}`).then((x) => x.json());
        if (r.track) t = { ...r.track, preview: r.track.preview ?? t.preview, artwork: r.track.artwork ?? t.artwork };
      } catch {
        /* keep the Deezer copy */
      }
    }
    const seg = space.segments.find((g) => g.id === lane);
    const song: Song = {
      id: uid(),
      track: t,
      lang: opts?.lang ?? guessLang(t),
      energy: seg ? Math.round((seg.energy[0] + seg.energy[1]) / 2) : 3,
      addedBy: me.id,
      addedAt: Date.now(),
      votes: { [me.id]: 1 },
      unsure: lane === UNSURE || undefined,
    };
    update(
      (s) => ({ ...s, songs: [...s.songs, song], segments: s.segments.map((g) => (g.id === lane ? { ...g, songs: [...g.songs, song.id] } : g)) }),
      `added “${t.title}”${seg ? ` to ${seg.name}` : ""}`,
      song.id,
    );
    toast(`Added to ${laneName(space, lane)}`, { tone: "success", action: { label: "Undo", run: () => del(song.id) } });
    return song;
  };
}

/** "+ Add" with a section picker (or straight into `lane`). */
export function AddButton({ track, lang, lane, compact }: { track: Track; lang?: Lang; lane?: string; compact?: boolean }) {
  const { space, me } = useStore();
  const add = useAddTrack();
  const [busy, setBusy] = useState(false);
  const dup = findDuplicate(space, track);
  if (!me) return null;
  const inLane = dup && lane && (lane === UNSORTED ? !sectionsOf(space, dup.id).length : lane === UNSURE ? dup.unsure : sectionsOf(space, dup.id).some((g) => g.id === lane));
  if (dup && (!lane || inLane)) {
    const where = sectionsOf(space, dup.id).map((g) => g.name);
    return (
      <span className="badge badge-sage max-w-[160px] shrink-0 truncate" title={where.length ? `In ${where.join(", ")}` : "In the library"}>
        <Icon name="check" size={13} /> {compact ? "" : where[0] ?? "Added"}
        {where.length > 1 ? ` +${where.length - 1}` : ""}
      </span>
    );
  }
  const go = async (l: string) => {
    setBusy(true);
    await add(track, l, { lang });
    setBusy(false);
  };
  if (lane)
    return (
      <button className="btn btn-sm btn-secondary shrink-0" onClick={() => go(lane)} disabled={busy}>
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
        <div className="max-h-[55vh] overflow-y-auto">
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
          {track.explicit && <span className="ml-1.5 rounded bg-ink/10 px-1 align-middle text-[10px] font-bold text-ink-2">E</span>}
        </p>
        <p className="truncate text-[13.5px] text-ink-3">
          {track.artist}
          {track.year ? ` · ${track.year}` : ""}
          {track.durationMs ? ` · ${fmtDur(track.durationMs)}` : ""}
        </p>
        {sub}
      </div>
      {lang && (
        <span className="hidden sm:block">
          <LangChip lang={lang} small />
        </span>
      )}
      {right}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  A song in the library                                              */
/* ------------------------------------------------------------------ */
export function UnsureFlag({ song, compact }: { song: Song; compact?: boolean }) {
  const { patch } = useActions();
  return (
    <button
      onClick={(e) => (e.stopPropagation(), patch(song.id, { unsure: !song.unsure }))}
      aria-pressed={!!song.unsure}
      title={song.unsure ? "Flagged not sure: tap to clear" : "Flag as not sure"}
      className={cx(
        "inline-flex shrink-0 items-center gap-1 rounded-full font-semibold transition-colors",
        compact ? "h-7 px-2 text-[12px]" : "h-8 px-2.5 text-[12.5px]",
        song.unsure ? "bg-ochre-50 text-[#6e4f12]" : "text-ink-3 hover:bg-ink/5 hover:text-ink",
      )}
    >
      <Icon name="alert" size={compact ? 13 : 14} />
      {song.unsure ? "Not sure" : compact ? "" : ""}
    </button>
  );
}

/** Small chips naming the sections a song is in. */
export function SectionChips({ song, except, max = 2 }: { song: Song; except?: string; max?: number }) {
  const { space } = useStore();
  const segs = sectionsOf(space, song.id).filter((g) => g.id !== except);
  if (!segs.length) return except ? null : <span className="badge badge-plain !h-5 !px-2 !text-[11px]">Unsorted</span>;
  return (
    <>
      {segs.slice(0, max).map((g) => (
        <span key={g.id} className="badge badge-sage !h-5 !px-2 !text-[11px]">
          {g.name}
        </span>
      ))}
      {segs.length > max && <span className="text-[11.5px] text-ink-3">+{segs.length - max}</span>}
    </>
  );
}

/** The everyday menu for a song. `lane` is where it is being shown. */
export function SongMenu({ song, lane, onOpen }: { song: Song; lane?: string; onOpen?: () => void }) {
  const { space } = useStore();
  const { addTo, removeFrom, del, patch } = useActions();
  const inSegs = new Set(sectionsOf(space, song.id).map((g) => g.id));
  return (
    <Menu
      trigger={(open) => (
        <button className="icon-btn h-9 w-9 shrink-0" onClick={(e) => (e.stopPropagation(), open())} aria-label={`More for ${song.track.title}`}>
          <Icon name="dots" />
        </button>
      )}
    >
      {(close) => (
        <div className="max-h-[60vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
          {onOpen && (
            <MenuItem icon="info" onClick={() => (onOpen(), close())}>
              Details & note
            </MenuItem>
          )}
          <MenuItem icon="alert" on={song.unsure} onClick={() => (patch(song.id, { unsure: !song.unsure }), close())}>
            Not sure
          </MenuItem>
          <MenuItem icon="star" on={song.must} onClick={() => (patch(song.id, { must: !song.must }), close())}>
            Must play
          </MenuItem>
          <div className="my-1 border-t border-line pt-1">
            <p className="eyebrow px-3.5 pt-1 pb-1 !text-[11px]">In sections (tap to toggle)</p>
            {space.segments.map((g) => (
              <MenuItem key={g.id} icon={g.icon as never} on={inSegs.has(g.id)} onClick={() => (inSegs.has(g.id) ? removeFrom(song.id, g.id) : addTo(song.id, g.id))}>
                {g.name}
              </MenuItem>
            ))}
          </div>
          {song.track.url && (
            <MenuItem icon="external" onClick={() => (window.open(song.track.url, "_blank", "noopener"), close())}>
              Open in Apple Music
            </MenuItem>
          )}
          {lane && lane !== UNSORTED && lane !== UNSURE && (
            <MenuItem icon="minus" onClick={() => (removeFrom(song.id, lane), close())}>
              Remove from {laneName(space, lane)}
            </MenuItem>
          )}
          <MenuItem icon="trash" danger onClick={() => (del(song.id), close())}>
            Delete from library
          </MenuItem>
        </div>
      )}
    </Menu>
  );
}

/** A song as a row (playlists, tabs, lists). */
export function SongRow({ song, n, queue, label, lane, handle, onOpen }: { song: Song; n?: number; queue?: Track[]; label?: string; lane?: string; handle?: ReactNode; onOpen?: (id: string) => void }) {
  const { patch } = useActions();
  const t = song.track;
  return (
    <div
      className={cx("group flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] bg-white px-2.5 py-2 shadow-[var(--shadow-1)] transition-shadow hover:shadow-[var(--shadow-2)]", song.unsure && "ring-1 ring-ochre/40")}
      onClick={() => onOpen?.(song.id)}
    >
      {handle}
      {n != null && <span className="num hidden w-5 shrink-0 text-right text-[13px] text-ink-3 sm:block">{n}</span>}
      <span onClick={(e) => e.stopPropagation()}>
        <Artwork track={t} queue={queue} label={label} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[15px] font-semibold leading-tight">
          {song.must && <Icon name="star" size={14} className="shrink-0 fill-ochre text-ochre" aria-label="Must play" />}
          <span className="truncate">{t.title}</span>
        </p>
        <p className="truncate text-[13.5px] text-ink-3">
          {t.artist}
          {t.durationMs ? ` · ${fmtDur(t.durationMs)}` : ""}
        </p>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1 empty:hidden">
          <SectionChips song={song} except={lane} />
          {song.note && (
            <span className="inline-flex min-w-0 items-center gap-1 text-[12.5px] text-ink-3 italic">
              <Icon name="edit" size={12} /> <span className="truncate">{song.note}</span>
            </span>
          )}
        </div>
      </div>
      <span className="hidden items-center gap-2 md:flex" onClick={(e) => e.stopPropagation()}>
        <LangChip lang={song.lang} onChange={(l) => patch(song.id, { lang: l })} small />
        <EnergyDots value={song.energy} onChange={(v) => patch(song.id, { energy: v })} />
      </span>
      <UnsureFlag song={song} compact />
      <span onClick={(e) => e.stopPropagation()}>
        <Votes song={song} compact />
      </span>
      <SongMenu song={song} lane={lane} onOpen={onOpen ? () => onOpen(song.id) : undefined} />
    </div>
  );
}
