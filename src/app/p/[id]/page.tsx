"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Playlist } from "@/components/views/Playlist";
import { useStore } from "@/lib/store";
import { MOMENTS, UNSORTED, UNSURE, boardOfList, lanes } from "@/lib/model";

export default function PlaylistPage() {
  const { id } = useParams<{ id: string }>();
  const { space } = useStore();
  const q = useSearchParams();
  const board = q.get("b") ?? (id === UNSORTED || id === UNSURE ? MOMENTS : boardOfList(space, id));
  const all = lanes(space, board);
  const i = all.findIndex((l) => l.id === id);
  const prev = all[i - 1], next = all[i + 1];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-3 flex items-center gap-2 text-[14px] text-ink-3">
        <Link href={`/board?b=${board}`} className="inline-flex items-center gap-1 hover:text-ink">
          <Icon name="chevronLeft" size={16} /> Board
        </Link>
        <span className="flex-1" />
        {prev && (
          <Link href={`/p/${prev.id}?b=${board}`} className="hidden items-center gap-1 rounded-full px-2 py-1 hover:bg-ink/5 hover:text-ink sm:inline-flex">
            <Icon name="chevronLeft" size={15} /> {prev.name}
          </Link>
        )}
        {next && (
          <Link href={`/p/${next.id}?b=${board}`} className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-ink/5 hover:text-ink">
            {next.name} <Icon name="chevronRight" size={15} />
          </Link>
        )}
      </div>
      <Playlist lane={id} board={board} />
    </div>
  );
}
