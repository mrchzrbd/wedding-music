"use client";

import { Icon, type IconName } from "../Icon";
import { cx } from "../ui";
import { Playlist } from "./Playlist";
import { useStore } from "@/lib/store";
import { lanes, laneSongs, type Song } from "@/lib/model";

/** One tab per section, the playlist underneath. */
export function Tabs({ tab, setTab, filter, board }: { tab: string; setTab: (t: string) => void; filter?: (s: Song) => boolean; board: string }) {
  const { space } = useStore();
  const all = lanes(space, board);
  const current = all.find((l) => l.id === tab) ?? all[0];
  return (
    <div>
      <div className="scroll-x -mx-4 mb-5 flex gap-1 border-b border-line px-4 md:-mx-0 md:px-0" role="tablist">
        {all.map((l) => {
          const n = laneSongs(space, l.id, board).length;
          const on = l.id === current.id;
          return (
            <button key={l.id} role="tab" aria-selected={on} onClick={() => setTab(l.id)} className={cx("relative flex shrink-0 items-center gap-1.5 px-3 pt-2 pb-3 text-[14.5px] font-medium transition-colors", on ? "text-ink" : "text-ink-3 hover:text-ink")}>
              <Icon name={l.icon as IconName} size={15} />
              {l.name}
              <span className={cx("num rounded-full px-1.5 text-[11.5px] font-bold", l.kind === "unsorted" && n ? "bg-ink text-ivory" : l.kind === "unsure" && n ? "bg-ochre text-white" : "bg-ink/8 text-ink-2")}>{n}</span>
              {on && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ink" />}
            </button>
          );
        })}
      </div>
      <Playlist key={current.id} lane={current.id} board={board} compact filter={filter} />
    </div>
  );
}
