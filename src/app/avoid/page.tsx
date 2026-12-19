"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Face, cx } from "@/components/ui";
import { Artwork } from "@/components/music";
import { useOpenSong } from "@/components/SongSheet";
import { useActions, useAvoid, useStore } from "@/lib/store";
import { useAppleSearch } from "@/lib/useAppleSearch";
import { bannedMatch, norm, type Banned } from "@/lib/model";

/** Artists and songs nobody wants. Search, suggestions and the DJ sheet all respect it. */
export default function AvoidPage() {
  const { space } = useStore();
  const avoid = useAvoid();
  const { del } = useActions();
  const openSong = useOpenSong();
  const [q, setQ] = useState("");
  const { res, busy } = useAppleSearch(q, space.settings.country);
  const artists = space.banned.filter((b) => b.kind === "artist");
  const songs = space.banned.filter((b) => b.kind !== "artist");
  const clashes = space.songs.filter((s) => bannedMatch(space, s.track));
  const foundArtists = [...new Map((res ?? []).map((t) => [norm(t.artist), t])).values()].slice(0, 4);
  const has = (b: Partial<Banned>) => space.banned.some((x) => x.kind === b.kind && norm(x.artist ?? "") === norm(b.artist ?? "") && norm(x.title ?? "") === norm(b.title ?? ""));

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="display text-[32px] leading-tight md:text-[40px]">Avoid list</h1>
      <p className="mt-1 max-w-2xl text-[15.5px] text-ink-2">Artists and songs that must not play. They&apos;re flagged in search, never suggested, marked on the board, and printed on the DJ sheet.</p>

      <div className="relative mt-5 max-w-2xl">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
        <input className="field !h-12 !rounded-full !pl-11 text-[16px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an artist or a song to avoid" aria-label="Find an artist or a song to avoid" />
        {busy && <span className="spinner absolute top-1/2 right-4 -translate-y-1/2 text-ink-3" />}
      </div>
      {q.trim().length >= 2 && (
        <div className="card mt-2 max-w-2xl p-2" style={{ animation: "fade-up 200ms var(--ease-out) both" }}>
          {foundArtists.length > 0 && <p className="eyebrow px-2 pt-1 pb-1">Artists</p>}
          {foundArtists.map((t) => {
            const on = has({ kind: "artist", artist: t.artist });
            return (
              <div key={t.artist} className="flex items-center gap-3 rounded-[var(--radius-md)] px-2 py-1.5 hover:bg-ivory">
                <span className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-sand">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {t.artwork ? <img src={t.artwork} alt="" className="h-full w-full object-cover" /> : <Icon name="user" size={16} />}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{t.artist}</span>
                <button className="btn btn-sm btn-secondary" disabled={on} onClick={() => avoid.add({ kind: "artist", artist: t.artist, text: t.artist, artwork: t.artwork })}>
                  <Icon name={on ? "check" : "ban"} size={15} /> {on ? "Avoided" : "Avoid artist"}
                </button>
              </div>
            );
          })}
          {(res ?? []).length > 0 && <p className="eyebrow px-2 pt-2 pb-1">Songs</p>}
          {(res ?? []).slice(0, 8).map((t) => {
            const on = has({ kind: "song", artist: t.artist, title: t.title });
            return (
              <div key={t.key} className="flex items-center gap-3 rounded-[var(--radius-md)] px-2 py-1.5 hover:bg-ivory">
                <Artwork track={t} size={40} queue={res ?? []} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t.title}</span>
                  <span className="block truncate text-[13px] text-ink-3">{t.artist}</span>
                </span>
                <button className="btn btn-sm btn-secondary" disabled={on} onClick={() => avoid.add({ kind: "song", title: t.title, artist: t.artist, text: `${t.title} – ${t.artist}`, artwork: t.artwork })}>
                  <Icon name={on ? "check" : "ban"} size={15} /> {on ? "Avoided" : "Avoid song"}
                </button>
              </div>
            );
          })}
          {!busy && res && (
            <button className="mt-1 flex w-full items-center gap-2 rounded-[var(--radius-md)] px-2 py-2 text-left text-[14px] text-ink-2 hover:bg-ivory" onClick={() => (avoid.add({ kind: "artist", artist: q.trim(), text: q.trim() }), setQ(""))}>
              <Icon name="plus" size={15} /> Avoid “{q.trim()}” as typed (any artist with this name)
            </button>
          )}
        </div>
      )}

      {clashes.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 flex items-center gap-2 text-[17px] font-semibold text-brick">
            <Icon name="alert" size={17} /> Already in the library ({clashes.length})
          </h2>
          <ul className="card divide-y divide-line">
            {clashes.map((s) => (
              <li key={s.id} className="flex items-center gap-3 px-3 py-2">
                <Artwork track={s.track} size={40} />
                <button className="min-w-0 flex-1 text-left" onClick={() => openSong(s.id)}>
                  <span className="block truncate font-semibold">{s.track.title}</span>
                  <span className="block truncate text-[13px] text-ink-3">{s.track.artist}</span>
                </button>
                <button className="btn btn-sm text-brick hover:bg-brick-50" onClick={() => del(s.id)}>
                  <Icon name="trash" size={15} /> Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <List title="Artists" icon="user" items={artists} empty="No artists yet. Search above, or use “Avoid this artist” on any song." />
        <List title="Songs" icon="music" items={songs} empty="No songs yet." />
      </div>
    </div>
  );
}

function List({ title, icon, items, empty }: { title: string; icon: "user" | "music"; items: Banned[]; empty: string }) {
  const { space } = useStore();
  const avoid = useAvoid();
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 text-[17px] font-semibold">
        <Icon name={icon} size={17} className="text-ink-3" /> {title} <span className="num text-ink-3">{items.length}</span>
      </h2>
      {items.length === 0 ? (
        <p className="rounded-[var(--radius-md)] bg-white/60 px-4 py-5 text-[14.5px] text-ink-3 hairline">{empty}</p>
      ) : (
        <ul className="card divide-y divide-line">
          {items.map((b) => {
            const p = space.people.find((x) => x.id === b.by);
            return (
              <li key={b.id} className="flex items-start gap-3 px-3 py-2.5">
                <span className={cx("grid h-10 w-10 shrink-0 place-items-center overflow-hidden bg-sand text-ink-3", b.kind === "artist" ? "rounded-full" : "rounded-[8px]")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {b.artwork ? <img src={b.artwork} alt="" className="h-full w-full object-cover grayscale" /> : <Icon name="ban" size={16} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{b.kind === "artist" ? b.artist : b.title ?? b.text}</span>
                  {b.kind === "song" && b.artist && <span className="block truncate text-[13px] text-ink-3">{b.artist}</span>}
                  <input className="mt-1 w-full rounded-md bg-transparent px-1 -mx-1 text-[13.5px] text-ink-2 placeholder:text-ink-3 hover:bg-ivory focus:bg-white focus:outline-none focus:ring-1 focus:ring-line" defaultValue={b.reason ?? ""} placeholder="Why? (optional)" onBlur={(e) => e.target.value.trim() !== (b.reason ?? "") && avoid.patch(b.id, { reason: e.target.value.trim() || undefined })} />
                </span>
                <Face p={p} size={22} />
                <button className="icon-btn h-8 w-8" onClick={() => avoid.remove(b.id)} aria-label={`Take ${b.artist ?? b.title ?? b.text} off the list`} title="Take off the list">
                  <Icon name="close" size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
