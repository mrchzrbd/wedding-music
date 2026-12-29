"use client";

import { use, useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/Icon";
import { ArtistCircle, CoverCard, PageTop, Problem, Row, RowsSkeleton, Shelf, SongList, TargetPicker, useLive, type Artist, type Collection } from "@/components/catalog";
import { useAvoid, useStore } from "@/lib/store";
import { usePlayer } from "@/lib/player";
import { norm, type Track } from "@/lib/model";

interface Page { artist: Artist; top: Track[]; songs: Track[]; albums: Collection[]; singles: Collection[]; similar: Artist[] }

/** An artist, Apple Music style: popular songs, then every song and every album. */
export default function ArtistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { space } = useStore();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => setName(new URLSearchParams(window.location.search).get("name")), []);
  const cc = space.settings.country;
  const url = id === "find" ? (name ? `/api/music?kind=artist&name=${encodeURIComponent(name)}&cc=${cc}` : null) : `/api/music?kind=artist&id=${id}&cc=${cc}`;
  const { data, err } = useLive<Page>(url);
  const [all, setAll] = useState(false);
  const [q, setQ] = useState("");
  const p = usePlayer();
  const avoid = useAvoid();
  const songs = useMemo(() => (data ? (q.trim() ? data.songs.filter((t) => norm(`${t.title} ${t.album ?? ""}`).includes(norm(q))) : data.songs) : []), [data, q]);
  const avoided = !!data && space.banned.some((b) => b.kind === "artist" && norm(b.artist ?? b.text) === norm(data.artist.name));

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageTop back="Back" right={<TargetPicker compact />} />
      {err && <Problem text={err} />}
      {!data && !err && (
        <>
          <div className="mx-auto h-40 w-40 animate-pulse rounded-full bg-sand" />
          <RowsSkeleton n={8} />
        </>
      )}
      {data && (
        <div className="grid gap-9">
          <header className="flex flex-col items-center gap-3 text-center md:flex-row md:items-end md:gap-7 md:text-left">
            <span className="h-40 w-40 shrink-0 overflow-hidden rounded-full bg-sand shadow-[0_18px_40px_-18px_rgb(30_34_25/.45)] md:h-52 md:w-52">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {data.artist.picture ? <img src={data.artist.picture} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-[56px] font-bold text-ink-3">{data.artist.name.slice(0, 1)}</span>}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="large-title">{data.artist.name}</h1>
              <p className="mt-1 text-[14px] text-ink-3">{[data.artist.genre, `${data.songs.length} songs`, `${data.albums.length} albums`].filter(Boolean).join(" · ")}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
                <button className="btn btn-primary btn-sm min-w-[110px]" onClick={() => p.play(data.top.filter((t) => t.preview), 0, data.artist.name)} disabled={!data.top.some((t) => t.preview)}>
                  <Icon name="play" size={15} /> Play
                </button>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => (avoided ? undefined : avoid.add({ kind: "artist", text: data.artist.name, artist: data.artist.name, artwork: data.artist.picture }))}
                  disabled={avoided}
                >
                  <Icon name="ban" size={15} /> {avoided ? "On the avoid list" : "Avoid this artist"}
                </button>
              </div>
            </div>
          </header>

          <Shelf title="Top songs">
            <SongList tracks={data.top} numbered columns />
          </Shelf>

          {data.albums.length > 0 && (
            <Shelf title="Albums">
              <Row>{data.albums.map((c) => <CoverCard key={c.id} c={c} />)}</Row>
            </Shelf>
          )}

          <Shelf title={`All songs (${data.songs.length})`}>
            <div className="relative mb-2">
              <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
              <input className="search-field" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find a ${data.artist.name} song`} aria-label="Find in this artist's songs" />
            </div>
            <SongList tracks={all || q ? songs : songs.slice(0, 20)} />
            {!all && !q && songs.length > 20 && (
              <button className="mt-2 w-full rounded-[12px] bg-ink/[.05] py-3 text-[15px] font-semibold text-sage-800" onClick={() => setAll(true)}>
                Show all {songs.length} songs
              </button>
            )}
          </Shelf>

          {data.singles.length > 0 && (
            <Shelf title="Singles & EPs">
              <Row>{data.singles.map((c) => <CoverCard key={c.id} c={c} />)}</Row>
            </Shelf>
          )}

          {data.similar.length > 0 && (
            <Shelf title="Similar artists">
              <Row>{data.similar.map((a) => <ArtistCircle key={a.id} a={a} />)}</Row>
            </Shelf>
          )}
        </div>
      )}
    </div>
  );
}
