"use client";

import Link from "next/link";
import { Icon, type IconName } from "../Icon";
import { Bar, cx } from "../ui";
import { useReview } from "../Triage";
import { useStore } from "@/lib/store";
import { fmtMin, lanes, laneSongs, totalMs } from "@/lib/model";

/** Every section as a card; each opens as its own playlist. */
export function Cards({ onEdit, board }: { onEdit: () => void; board: string }) {
  const { space } = useStore();
  const review = useReview();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
      {lanes(space, board).map((l, i) => {
        const songs = laneSongs(space, l.id, board);
        const ms = totalMs(songs);
        const target = (l.seg?.minutes ?? 0) * 60_000;
        const covers = songs.filter((s) => s.track.artwork).slice(0, 4);
        const bucket = l.kind !== "section";
        return (
          <div key={l.id} className="group relative" style={{ animation: `fade-up 360ms ${i * 25}ms var(--ease-out) both` }}>
            <Link href={`/p/${l.id}?b=${board}`} className={cx("card card-hover block overflow-hidden", bucket && "ring-1", l.kind === "unsure" && "ring-ochre/40", l.kind === "unsorted" && "ring-ink/15")}>
              <div className={cx("relative grid aspect-[4/3] grid-cols-2 grid-rows-2 overflow-hidden", bucket ? (l.kind === "unsure" ? "bg-ochre-50" : "bg-linen") : "bg-sage-100")}>
                {covers.length >= 4 ? (
                  covers.map((s) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={s.id} src={s.track.artwork} alt="" className="h-full w-full object-cover" />
                  ))
                ) : covers.length > 0 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={covers[0].track.artwork} alt="" className="col-span-2 row-span-2 h-full w-full object-cover" />
                ) : (
                  <span className={cx("col-span-2 row-span-2 grid place-items-center", bucket ? "text-ink-3" : "text-sage-600")} style={l.color ? { background: l.color + "22", color: l.color } : undefined}>
                    <Icon name={l.icon as IconName} size={32} />
                  </span>
                )}
                {songs.length > 0 && (
                  <span className={cx("num absolute top-2 right-2 rounded-full px-2 py-0.5 text-[12px] font-bold shadow-[var(--shadow-1)]", l.kind === "unsorted" ? "bg-ink text-ivory" : l.kind === "unsure" ? "bg-ochre text-white" : "bg-white text-ink")}>
                    {songs.length}
                  </span>
                )}
              </div>
              <div className="p-3">
                <p className="flex items-center gap-1.5 truncate font-semibold">
                  <Icon name={l.icon as IconName} size={15} className="shrink-0 text-ink-3" />
                  <span className="truncate">{l.name}</span>
                </p>
                <p className="num mt-0.5 text-[13px] text-ink-3">
                  {songs.length} {songs.length === 1 ? "song" : "songs"} · {fmtMin(ms / 60_000)}
                </p>
                {l.kind === "section" && target > 0 && <Bar value={ms / target} className="mt-2" tone={ms > target * 1.15 ? "clay" : "sage"} />}
                {bucket && <p className={cx("mt-1.5 line-clamp-2 text-[12.5px] text-ink-3", songs.length > 0 && "pr-16")}>{l.hint}</p>}
              </div>
            </Link>
            {bucket && songs.length > 0 && (
              <button className="btn btn-sm btn-primary absolute right-3 bottom-3 !h-8 !px-3 !text-[13px]" onClick={() => review(l.id, board)}>
                Review
              </button>
            )}
          </div>
        );
      })}
      <button onClick={onEdit} className="grid min-h-[200px] place-items-center rounded-[var(--radius-lg)] border-2 border-dashed border-line text-ink-3 transition-colors hover:border-sage-400 hover:text-sage-700">
        <span className="flex flex-col items-center gap-1.5 text-[14.5px] font-medium">
          <Icon name="plus" size={22} /> Add a column
        </span>
      </button>
    </div>
  );
}
