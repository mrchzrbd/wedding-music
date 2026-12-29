"use client";

import { use } from "react";
import { CollectionView, PageTop, Problem, RowsSkeleton, TargetPicker, useLive, type Collection } from "@/components/catalog";
import { useStore } from "@/lib/store";
import type { Track } from "@/lib/model";

export default function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { space } = useStore();
  const { data, err } = useLive<{ collection: Collection; tracks: Track[] }>(`/api/music?kind=album&id=${id}&cc=${space.settings.country}`);
  return (
    <div className="mx-auto max-w-[1100px]">
      <PageTop back="Back" right={<TargetPicker compact />} />
      {err && <Problem text={err} />}
      {!data && !err && <RowsSkeleton n={10} />}
      {data && <CollectionView collection={data.collection} tracks={data.tracks} />}
    </div>
  );
}
