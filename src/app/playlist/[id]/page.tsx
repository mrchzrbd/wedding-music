"use client";

import { use, useEffect, useState } from "react";
import { CollectionView, PageTop, Problem, RowsSkeleton, TargetPicker, useLive, type Collection } from "@/components/catalog";
import { useStore } from "@/lib/store";
import type { Track } from "@/lib/model";

/** A playlist from Deezer (/playlist/123) or from any pasted link (/playlist/link?url=…). */
export default function PlaylistPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { space } = useStore();
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => setLink(new URLSearchParams(window.location.search).get("url")), []);
  const cc = space.settings.country;
  const url = id === "link" ? (link ? `/api/music?kind=link&url=${encodeURIComponent(link)}&cc=${cc}` : null) : `/api/music?kind=playlist&id=${id}`;
  const { data, err } = useLive<{ collection: Collection; tracks: Track[] }>(url);
  return (
    <div className="mx-auto max-w-[1100px]">
      <PageTop back="Back" right={<TargetPicker compact />} />
      {err && <Problem text={err} />}
      {!data && !err && (
        <>
          {id === "link" && <p className="mb-3 text-[14px] text-ink-3">Opening the playlist and matching its songs…</p>}
          <RowsSkeleton n={10} />
        </>
      )}
      {data && <CollectionView collection={data.collection} tracks={data.tracks} note={data.collection.source === "sp" ? "Songs from Spotify are matched to Apple Music when you add them." : undefined} />}
    </div>
  );
}
