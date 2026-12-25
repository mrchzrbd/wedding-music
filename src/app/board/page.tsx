"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { Menu, MenuItem, Modal, Sheet, cx } from "@/components/ui";
import { Cards } from "@/components/views/Cards";
import { Board } from "@/components/views/Board";
import { Table } from "@/components/views/Table";
import { Tabs } from "@/components/views/Tabs";
import { InlineName, useSections } from "@/components/SectionTools";
import { useSearch } from "@/components/Shell";
import { useStore } from "@/lib/store";
import { MOMENTS, UNSORTED, boards, laneSongs, norm, type BoardInfo, type Song } from "@/lib/model";

type View = "cards" | "board" | "table" | "tabs";
const VIEWS: { id: View; label: string; icon: IconName; hint: string }[] = [
  { id: "board", label: "Board", icon: "board", hint: "Drag between columns" },
  { id: "cards", label: "Cards", icon: "grid", hint: "Columns as playlists" },
  { id: "table", label: "Table", icon: "list", hint: "Every song, sortable" },
  { id: "tabs", label: "Tabs", icon: "layers", hint: "One column at a time" },
];

export default function BoardPage() {
  const { space } = useStore();
  const search = useSearch();
  const sections = useSections();
  const [view, setViewState] = useState<View>("board");
  const [boardId, setBoardId] = useState<string>(MOMENTS);
  const [tab, setTab] = useState<string>(UNSORTED);
  const [q, setQ] = useState("");
  const [manage, setManage] = useState(false);
  const [newBoard, setNewBoard] = useState(false);
  const all = boards(space);
  const board = all.find((b) => b.id === boardId) ?? all[0];

  // each person lands back where they were
  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    const v = (u.get("view") ?? localStorage.getItem("wm.view")) as View | null;
    if (v && VIEWS.some((x) => x.id === v)) setViewState(v);
    const b = u.get("b") ?? localStorage.getItem("wm.board");
    if (b) setBoardId(b);
    const t = localStorage.getItem("wm.tab");
    if (t) setTab(t);
  }, []);
  const sync = useCallback((v: View, b: string) => history.replaceState(null, "", `/board?b=${b}&view=${v}`), []);
  const setView = (v: View) => {
    setViewState(v);
    localStorage.setItem("wm.view", v);
    sync(v, board.id);
  };
  const pickBoard = (b: string) => {
    setBoardId(b);
    localStorage.setItem("wm.board", b);
    sync(view, b);
  };
  const pickTab = (t: string) => {
    setTab(t);
    localStorage.setItem("wm.tab", t);
  };

  const filter = useMemo(() => {
    const nq = norm(q);
    if (!nq) return undefined;
    return (s: Song) => norm(`${s.track.title} ${s.track.artist} ${s.note ?? ""} ${s.track.genre ?? ""}`).includes(nq);
  }, [q]);

  return (
    <div>
      {/* one toolbar: how to sort the songs, then filter, view and settings */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="-mx-4 flex min-w-0 items-center gap-1.5 no-scrollbar overflow-x-auto px-4 pb-0.5 md:mx-0 md:px-0" role="tablist" aria-label="Sort songs by">
          <span className="mr-1 shrink-0 text-[13.5px] text-ink-3">Sort by</span>
          {all.map((b) => {
            const on = b.id === board.id;
            const todo = laneSongs(space, UNSORTED, b.id).length;
            return (
              <button
                key={b.id}
                role="tab"
                aria-selected={on}
                onClick={() => pickBoard(b.id)}
                className={cx("flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors", on ? "bg-ink text-ivory" : "bg-white text-ink-2 shadow-[var(--shadow-1)] hover:text-ink")}
              >
                {b.kind === "moments" ? "Moment" : b.kind === "language" ? "Language" : b.kind === "genre" ? "Genre" : b.kind === "decade" ? "Decade" : b.name}
                {todo > 0 && <span className={cx("num rounded-full px-1.5 text-[11px] font-bold", on ? "bg-white/20" : "bg-ink/8 text-ink-3")} title={`${todo} songs not sorted this way yet`}>{todo}</span>}
              </button>
            );
          })}
          <button onClick={() => setNewBoard(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-ink/5 hover:text-ink" aria-label="New way to sort" title="New way to sort (e.g. Vibe)">
            <Icon name="plus" size={17} />
          </button>
        </div>
        <span className="hidden flex-1 md:block" />
        <div className="flex w-full items-center gap-2 md:w-auto md:justify-end">
          <div className="relative hidden min-w-0 flex-1 md:block md:w-52 md:flex-none">
            <Icon name="filter" size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
            <input className="field !h-9 !rounded-full !pl-9 text-[14px]" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter songs" aria-label="Filter songs" />
          </div>
          <div className="flex shrink-0 rounded-full bg-white p-0.5 shadow-[var(--shadow-1)]" role="tablist" aria-label="View">
            {VIEWS.map((v) => (
              <button key={v.id} role="tab" aria-selected={view === v.id} title={`${v.label}: ${v.hint}`} aria-label={v.label} onClick={() => setView(v.id)} className={cx("grid h-8 w-9 place-items-center rounded-full transition-colors", view === v.id ? "bg-ink text-ivory" : "text-ink-2 hover:text-ink")}>
                <Icon name={v.icon} size={15} />
              </button>
            ))}
          </div>
          <span className="flex-1 md:hidden" />
          <BoardMenu board={board} onManage={() => setManage(true)} onDeleted={() => pickBoard(MOMENTS)} />
          <button className="btn btn-accent btn-sm shrink-0" onClick={() => search.open()}>
            <Icon name="plus" size={15} /> <span className="hidden sm:inline">Add songs</span>
          </button>
        </div>
      </div>

      <div key={view + board.id} style={{ animation: "fade 220ms var(--ease-out) both" }}>
        {view === "cards" && <Cards board={board.id} onEdit={() => sections.add(board.kind === "moments" ? "New moment" : "New column", undefined, board.id)} />}
        {view === "board" && <Board board={board.id} filter={filter} />}
        {view === "table" && <Table board={board.id} filter={filter} />}
        {view === "tabs" && <Tabs board={board.id} tab={tab} setTab={pickTab} filter={filter} />}
      </div>
      <ManageBoards open={manage} onClose={() => setManage(false)} />
      <NewBoard open={newBoard} onClose={() => setNewBoard(false)} onMade={(id) => (pickBoard(id), setNewBoard(false))} />
    </div>
  );
}

function BoardMenu({ board, onManage, onDeleted }: { board: BoardInfo; onManage: () => void; onDeleted: () => void }) {
  const { toast } = useStore();
  const s = useSections();
  const [del, setDel] = useState(false);
  const custom = board.id !== MOMENTS;
  return (
    <>
      <Menu
        trigger={(open) => (
          <button className="icon-btn h-9 w-9 shrink-0" onClick={open} aria-label={`${board.name} settings`} title="Columns and sorting settings">
            <Icon name="dots" size={17} />
          </button>
        )}
      >
        {(close) => (
          <>
            <MenuItem icon="plus" onClick={() => (close(), s.add(board.kind === "moments" ? "New moment" : "New column", undefined, board.id))}>Add a column</MenuItem>
            {custom && (
              <>
                <MenuItem icon="sparkle" on={board.auto} onClick={() => (close(), s.patchBoard(board.id, { auto: !board.auto }))}>Sort new songs automatically</MenuItem>
                <MenuItem icon="bolt" onClick={() => { close(); const n = s.autofill(board.id); toast(n ? `Sorted ${n} songs` : "Nothing to sort: no song matched a column's rule", { tone: n ? "success" : undefined }); }}>Sort unsorted songs now</MenuItem>
              </>
            )}
            <MenuItem icon="edit" onClick={() => (close(), onManage())}>Rename, reorder, delete sortings</MenuItem>
            {custom && <MenuItem icon="trash" danger onClick={() => (close(), setDel(true))}>Delete this board</MenuItem>}
          </>
        )}
      </Menu>
      <Modal
        open={del}
        onClose={() => setDel(false)}
        title={`Delete the board “${board.name}”?`}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setDel(false)}>Cancel</button>
            <button className="btn btn-danger" onClick={() => (s.removeBoard(board.id), setDel(false), onDeleted())}>Delete board</button>
          </>
        }
      >
        <p className="text-[15px] text-ink-2">Only this way of sorting goes. Every song stays in the library and on the other boards.</p>
      </Modal>
    </>
  );
}

const PRESETS: { name: string; cats: string[] }[] = [
  { name: "Vibe", cats: ["Chill", "Feel-good", "Romantic", "Bangers", "Sing-along"] },
  { name: "Who asked for it", cats: ["Bride", "Groom", "Family", "Friends"] },
  { name: "Tempo", cats: ["Slow", "Mid", "Fast"] },
  { name: "Blank", cats: ["Column 1", "Column 2"] },
];

function NewBoard({ open, onClose, onMade }: { open: boolean; onClose: () => void; onMade: (id: string) => void }) {
  const s = useSections();
  const [name, setName] = useState("");
  const [cats, setCats] = useState("");
  useEffect(() => {
    if (open) (setName(""), setCats(""));
  }, [open]);
  const list = cats.split(/\n|,/).map((x) => x.trim()).filter(Boolean);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New way to sort"
      size="sm"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!name.trim()} onClick={() => onMade(s.addBoard(name.trim(), list.length ? list : ["Column 1"]))}>Create</button>
        </>
      }
    >
      <p className="mb-3 text-[14.5px] text-ink-2">Another way to sort the same songs, as columns. Nothing moves on the other sortings.</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button key={p.name} className="chip !h-8 !text-[13px]" onClick={() => (setName(p.name === "Blank" ? "" : p.name), setCats(p.cats.join("\n")))}>{p.name}</button>
        ))}
      </div>
      <label className="block">
        <span className="label">Name</span>
        <input className="field" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vibe" />
      </label>
      <label className="mt-3 block">
        <span className="label">Columns, one per line</span>
        <textarea className="field min-h-[120px]" value={cats} onChange={(e) => setCats(e.target.value)} placeholder={"Chill\nFeel-good\nBangers"} />
      </label>
    </Modal>
  );
}

function ManageBoards({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { space } = useStore();
  const [sure, setSure] = useState<string | null>(null);
  const s = useSections();
  const all = boards(space);
  return (
    <Sheet open={open} onClose={onClose} title="Ways to sort" subtitle="Each one sorts the same songs differently. Changes save for everyone.">
      <ul className="grid gap-2">
        {all.map((b, i) => (
          <li key={b.id} className="flex items-center gap-2 rounded-[var(--radius-md)] bg-white px-3 py-2.5 shadow-[var(--shadow-1)]">
            <Icon name={b.icon as IconName} size={17} className="shrink-0 text-ink-3" />
            <span className="flex min-w-0 flex-1">
              <InlineName value={b.name} onSave={(v) => s.patchBoard(b.id, { name: v })} className="font-semibold" />
            </span>
            <span className="num text-[12.5px] text-ink-3">{b.lists.length} columns</span>
            {b.id !== MOMENTS && (
              <>
                <button className="icon-btn h-8 w-8" disabled={i <= 1} onClick={() => s.moveBoard(b.id, -1)} aria-label={`Move ${b.name} up`}><Icon name="chevronLeft" size={15} className="rotate-90" /></button>
                <button className="icon-btn h-8 w-8" disabled={i === all.length - 1} onClick={() => s.moveBoard(b.id, 1)} aria-label={`Move ${b.name} down`}><Icon name="chevronRight" size={15} className="rotate-90" /></button>
                {sure === b.id ? (
                  <button className="btn btn-sm btn-danger !h-8" onClick={() => (s.removeBoard(b.id), setSure(null))}>Delete?</button>
                ) : (
                  <button className="icon-btn h-8 w-8 text-brick" onClick={() => setSure(b.id)} aria-label={`Delete ${b.name}`}><Icon name="trash" size={15} /></button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-ink-3">Moments stays first: it drives the timings and the DJ sheet. You can rename it.</p>
    </Sheet>
  );
}
