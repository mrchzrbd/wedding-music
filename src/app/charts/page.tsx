"use client";

import { useEffect, useState } from "react";
import { CountryPicker, CoverCard, PageTop, Problem, Row, RowsSkeleton, Shelf, SongList, TargetPicker, chartUrl, useLive, type Collection } from "@/components/catalog";
import type { Track } from "@/lib/model";

/** Apple Music's top 100 in a country (Armenian: the biggest Armenian hits playlist; Worldwide: Deezer). */
export default function Charts() {
  const [cc, setCc] = useState("fr");
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("cc");
    if (c) setCc(c);
  }, []);
  const pick = (c: string) => (setCc(c), window.history.replaceState(null, "", `/charts?cc=${c}`));
  const songs = useLive<{ tracks: Track[]; note?: string }>(chartUrl(cc));
  const albums = useLive<{ albums: Collection[] }>(cc === "world" || cc === "am" ? null : `/api/music?kind=topalbums&cc=${cc}`);
  return (
    <div className="grid gap-6">
      <PageTop title="Charts" back="Search" right={<TargetPicker compact />} />
      <div className="-mt-3"><CountryPicker cc={cc} onChange={pick} /></div>
      <Shelf title={`Top ${songs.data?.tracks.length ?? 100} songs`} note={songs.data?.note ?? (cc === "world" ? "Most played worldwide on Deezer" : "Most played on Apple Music, updated every day")}>
        {songs.err && <Problem text={songs.err} />}
        {!songs.data && !songs.err && <RowsSkeleton n={10} />}
        {songs.data && <SongList tracks={songs.data.tracks} numbered columns />}
      </Shelf>
      {albums.data && albums.data.albums.length > 0 && (
        <Shelf title="Top albums">
          <Row>{albums.data.albums.map((c) => <CoverCard key={c.id} c={c} />)}</Row>
        </Shelf>
      )}
    </div>
  );
}
