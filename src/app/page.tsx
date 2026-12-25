"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { Bar, Face, cx } from "@/components/ui";
import { Artwork, FindRow, Votes, useTarget } from "@/components/music";
import { SuggestionList } from "@/components/Suggest";
import { useOpenSong } from "@/components/SongSheet";
import { useReview } from "@/components/Triage";
import { useStore } from "@/lib/store";
import { useAppleSearch } from "@/lib/useAppleSearch";
import { guessLang } from "@/lib/lang";
import { MOMENTS, UNSORTED, UNSURE, bannedMatch, boards, fmtMin, laneName, laneSongs, totalMs } from "@/lib/model";

/** Home: what needs doing, in order, plus a search box that adds songs right here. */
export default function Home() {
  const { space, me, sync } = useStore();
  const review = useReview();
  const days = Math.ceil((new Date(`${space.date}T16:00:00`).getTime() - Date.now()) / 86_400_000);
  const hour = new Date().getHours();
  const unsorted = laneSongs(space, UNSORTED, MOMENTS);
  const unsure = laneSongs(space, UNSURE);
  const toVote = space.songs.filter((s) => me && s.votes[me.id] == null).sort((a, b) => b.addedAt - a.addedAt);
  const clashes = space.songs.filter((s) => bannedMatch(space, s.track));
  const empty = space.segments.filter((g) => !g.songs.length);
  const others = boards(space).filter((b) => b.id !== MOMENTS).map((b) => ({ b, n: laneSongs(space, UNSORTED, b.id).length })).filter((x) => x.n > 0);

  const todo: { icon: IconName; tone: string; text: string; sub: string; action: string; run?: () => void; href?: string }[] = [];
  if (unsorted.length) todo.push({ icon: "inbox", tone: "bg-ink text-ivory", text: `${unsorted.length} ${unsorted.length === 1 ? "song has" : "songs have"} no moment yet`, sub: "Listen and file them one by one: number keys pick the moment.", action: "Sort now", run: () => review(UNSORTED, MOMENTS) });
  if (unsure.length) todo.push({ icon: "alert", tone: "bg-ochre text-white", text: `${unsure.length} “not sure” ${unsure.length === 1 ? "song" : "songs"} to decide on`, sub: "Keep it, move it or drop it.", action: "Decide", run: () => review(UNSURE, MOMENTS) });
  if (clashes.length) todo.push({ icon: "ban", tone: "bg-brick text-white", text: `${clashes.length} ${clashes.length === 1 ? "song is" : "songs are"} on the avoid list`, sub: clashes.slice(0, 2).map((s) => s.track.title).join(", "), action: "Check", href: "/avoid" });
  if (toVote.length) todo.push({ icon: "thumbUp", tone: "bg-sage-600 text-white", text: `${toVote.length} ${toVote.length === 1 ? "song needs" : "songs need"} your vote`, sub: "Thumbs up or down, right below.", action: "Vote", href: "#vote" });
  if (empty.length && space.songs.length) todo.push({ icon: "music", tone: "bg-clay-400 text-white", text: `${empty.length} ${empty.length === 1 ? "moment is" : "moments are"} still empty`, sub: empty.slice(0, 3).map((g) => g.name).join(", ") + (empty.length > 3 ? "…" : ""), action: "Fill", href: "/board?b=moments&view=board" });
  for (const { b, n } of others.slice(0, 2)) todo.push({ icon: b.icon as IconName, tone: "bg-sand text-ink", text: `${n} ${n === 1 ? "song" : "songs"} without a ${b.kind === "custom" ? b.name.toLowerCase() : b.kind}`, sub: `Sort them on the ${b.name} board.`, action: "Sort", run: () => review(UNSORTED, b.id) });

  // the numbers that matter: how much of each moment is planned
  const rows = space.segments.map((g) => {
    const songs = laneSongs(space, g.id);
    const ms = totalMs(songs);
    const need = g.minutes * 60_000;
    return { g, n: songs.length, ms, need, fill: need ? ms / need : 0 };
  });
  const planned = rows.reduce((a, r) => a + Math.min(r.ms, r.need), 0);
  const needed = rows.reduce((a, r) => a + r.need, 0);
  const ready = rows.filter((r) => r.fill >= 0.8).length;
  const waiting = unsorted.length + unsure.length + toVote.length;
  const week = space.songs.filter((s) => s.addedAt > Date.now() - 7 * 86_400_000).length;

  return (
    <div className="grid gap-8">
      <section className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div className="mr-auto">
          <p className="eyebrow">{days > 0 ? `${days} days to the wedding` : "Wedding day"}</p>
          <h1 className="display mt-1 text-[34px] leading-tight md:text-[44px]">
            {hour < 12 ? "Morning" : hour < 18 ? "Hi" : "Evening"}, {me?.name}
          </h1>
        </div>
        <div className="w-full max-w-xl">
          <QuickAdd />
        </div>
      </section>

      {sync === "local" && (
        <p className="-mt-4 flex items-start gap-3 rounded-[var(--radius-md)] bg-ochre-50 px-4 py-3 text-[14.5px] text-[#6e4f12]">
          <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
          <span>
            <b className="font-semibold">Only saved on this device.</b> Shared saving isn&apos;t switched on yet, so others won&apos;t see your changes.
          </span>
        </p>
      )}

      {/* the four numbers worth a glance */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Music planned" value={`${needed ? Math.round((planned / needed) * 100) : 0}%`} sub={`${fmtMin(planned / 60_000)} of ${fmtMin(needed / 60_000)} the moments need`} bar={needed ? planned / needed : 0} href="/board?b=moments&view=board" />
        <Kpi label="Moments ready" value={`${ready}/${rows.length}`} sub={ready === rows.length ? "Every moment is full" : `${rows.filter((r) => !r.n).length} still empty`} bar={rows.length ? ready / rows.length : 0} href="/board?b=moments&view=cards" />
        <Kpi label="Waiting on you" value={String(waiting)} sub={waiting ? [unsorted.length && `${unsorted.length} to sort`, unsure.length && `${unsure.length} not sure`, toVote.length && `${toVote.length} to vote`].filter(Boolean).join(" · ") : "All clear"} tone={waiting ? "clay" : "sage"} href={unsorted.length ? undefined : "#vote"} run={unsorted.length ? () => review(UNSORTED, MOMENTS) : undefined} />
        <Kpi label="Songs" value={String(space.songs.length)} sub={`${week} added this week · ${space.people.length} people`} href="/board?view=table" />
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 content-start gap-8">
          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="display text-[24px]">Moments</h2>
              <Link href="/board?b=moments&view=board" className="link-more text-[14.5px]">
                <span>Open the board</span>
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
            <ol className="card divide-y divide-line overflow-hidden">
              {rows.map(({ g, n, ms, need, fill }) => {
                const short = need - ms;
                const status = !n ? { t: "Empty", c: "bg-ink/8 text-ink-2" } : fill >= 0.8 ? (fill > 1.15 ? { t: "Over", c: "bg-clay-50 text-clay-700" } : { t: "Ready", c: "bg-sage-50 text-sage-700" }) : { t: `Needs ~${fmtMin(short / 60_000)}`, c: "bg-ochre-50 text-[#6e4f12]" };
                return (
                  <li key={g.id} className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 md:grid-cols-[52px_minmax(0,220px)_minmax(0,1fr)_auto_auto]">
                    <span className="num text-[13px] text-ink-3">{g.start}</span>
                    <Link href={`/p/${g.id}`} className="min-w-0 truncate font-semibold hover:underline">{g.name}</Link>
                    <span className="col-span-3 col-start-2 row-start-2 flex items-center gap-3 md:col-span-1 md:col-start-auto md:row-start-auto">
                      <Bar value={fill} tone={fill > 1.15 ? "clay" : "sage"} className="flex-1" />
                      <span className="num w-[110px] shrink-0 text-right text-[12.5px] text-ink-3">{n} {n === 1 ? "song" : "songs"} · {fmtMin(ms / 60_000)}</span>
                    </span>
                    <span className={cx("hidden rounded-full px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap md:inline", status.c)}>{status.t}</span>
                    <Link href={`/find?to=${g.id}`} className="btn btn-sm btn-ghost !h-8 shrink-0" aria-label={`Find songs for ${g.name}`}>
                      <Icon name="plus" size={14} /> <span className="hidden sm:inline">Find</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          {toVote.length > 0 && <VoteList ids={toVote.slice(0, 6).map((s) => s.id)} more={toVote.length - 6} />}
        </div>

        <aside className="grid content-start gap-6">
          <section className="card p-4">
            <h3 className="mb-2 font-semibold">To do</h3>
            {todo.length === 0 ? (
              <p className="flex items-center gap-2 text-[14.5px] text-ink-2"><Icon name="check" className="text-sage-600" /> Nothing waiting.</p>
            ) : (
              <ul className="grid gap-1">
                {todo.map((t) => {
                  const inner = (
                    <>
                      <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full", t.tone)}><Icon name={t.icon} size={15} /></span>
                      <span className="min-w-0 flex-1 text-[14px] leading-snug">{t.text}</span>
                      <span className="text-[13px] font-semibold text-sage-700">{t.action}</span>
                    </>
                  );
                  return (
                    <li key={t.text}>
                      {t.run ? (
                        <button onClick={t.run} className="flex w-full items-center gap-2.5 rounded-[var(--radius-md)] px-1.5 py-1.5 text-left hover:bg-linen">{inner}</button>
                      ) : (
                        <Link href={t.href!} className="flex items-center gap-2.5 rounded-[var(--radius-md)] px-1.5 py-1.5 hover:bg-linen">{inner}</Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <Team />
          {boards(space).filter((b) => b.kind === "language").map((b) => <Mix key={b.id} id={b.id} />)}

          <section className="card p-4">
            <h3 className="mb-3 font-semibold">Latest</h3>
            {space.activity.length === 0 ? (
              <p className="text-[14.5px] text-ink-3">What everyone does shows up here.</p>
            ) : (
              <ul className="grid gap-2.5">
                {space.activity.slice(0, 6).map((a) => {
                  const p = space.people.find((x) => x.id === a.by);
                  return (
                    <li key={a.id} className="flex gap-2.5 text-[13.5px]">
                      <Face p={p} size={22} />
                      <span className="min-w-0 flex-1 text-ink-2">
                        <b className="font-semibold text-ink">{p?.name ?? "Someone"}</b> {a.text}
                        <span className="block text-[12px] text-ink-3">{ago(a.at)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, bar, tone = "sage", href, run }: { label: string; value: string; sub: string; bar?: number; tone?: "sage" | "clay"; href?: string; run?: () => void }) {
  const body = (
    <>
      <span className="text-[13px] font-medium text-ink-3">{label}</span>
      <span className={cx("num display mt-0.5 block text-[32px] leading-none md:text-[38px]", tone === "clay" && value !== "0" ? "text-clay-700" : "text-ink")}>{value}</span>
      {bar != null && <Bar value={bar} className="mt-2.5" />}
      <span className="mt-2 block text-[12.5px] leading-snug text-ink-3 line-clamp-2">{sub}</span>
    </>
  );
  const cls = "card card-hover block p-4 text-left";
  return run ? <button onClick={run} className={cls}>{body}</button> : <Link href={href ?? "#"} className={cls}>{body}</Link>;
}

function Team() {
  const { space } = useStore();
  const rows = space.people
    .map((p) => ({ p, added: space.songs.filter((s) => s.addedBy === p.id).length, votes: space.songs.filter((s) => s.votes[p.id] != null).length }))
    .sort((a, b) => b.added - a.added);
  const max = Math.max(1, ...rows.map((r) => r.added));
  return (
    <section className="card p-4">
      <h3 className="mb-3 font-semibold">Who&apos;s adding</h3>
      <ul className="grid gap-2.5">
        {rows.map(({ p, added, votes }) => (
          <li key={p.id} className="flex items-center gap-2.5 text-[13.5px]">
            <Face p={p} size={24} />
            <span className="w-20 truncate font-medium">{p.name}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/8"><span className="block h-full rounded-full bg-sage-500" style={{ width: `${(added / max) * 100}%` }} /></span>
            <span className="num w-24 text-right text-[12.5px] text-ink-3">{added} added · {votes} votes</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Search Apple Music right on the home page; Add files it straight away. */
function QuickAdd() {
  const { space } = useStore();
  const [target] = useTarget();
  const [q, setQ] = useState("");
  const { res, err, busy } = useAppleSearch(q, space.settings.country);
  return (
    <div>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-ink-3" />
        <input className="field !h-14 !rounded-full !pl-13 text-[16px] shadow-[var(--shadow-2)]" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder="Add a song: search or paste a link" aria-label="Search Apple Music" />
        {busy && <span className="spinner absolute top-1/2 right-5 -translate-y-1/2 text-ink-3" />}
        {q && !busy && (
          <button className="icon-btn absolute top-1/2 right-3 h-9 w-9 -translate-y-1/2" onClick={() => setQ("")} aria-label="Clear search"><Icon name="close" size={16} /></button>
        )}
      </div>
      {err && <p className="mt-2 rounded-[var(--radius-md)] bg-brick-50 px-4 py-3 text-[14.5px] text-brick">Apple Music search didn&apos;t answer. Try again in a moment.</p>}
      {res && (
        <div className="card mt-2 max-h-[420px] overflow-y-auto p-1.5" style={{ animation: "fade-up 200ms var(--ease-out) both" }}>
          {res.length === 0 && <p className="py-6 text-center text-ink-3">Nothing on Apple Music for “{q}”.</p>}
          {res.slice(0, 12).map((t) => (
            <FindRow key={t.key} track={t} queue={res} target={target} lang={guessLang(t)} />
          ))}
          <p className="px-2 pt-1 pb-1.5 text-[12.5px] text-ink-3">
            Adding to <b className="font-semibold text-ink-2">{laneName(space, target)}</b>. <Link href={`/find?q=${encodeURIComponent(q)}`} className="font-semibold text-sage-700 hover:underline">Change where songs go</Link>
          </p>
        </div>
      )}
    </div>
  );
}

function VoteList({ ids, more }: { ids: string[]; more: number }) {
  const { space } = useStore();
  const openSong = useOpenSong();
  // keep the list steady while you vote, so rows don't jump away under your thumb
  const [list] = useState(ids);
  const songs = list.map((id) => space.songs.find((s) => s.id === id)).filter(Boolean) as typeof space.songs;
  return (
    <section id="vote">
      <h2 className="display mb-3 text-[24px]">Your vote</h2>
      <ul className="card divide-y divide-line">
        {songs.map((s) => {
          const by = space.people.find((p) => p.id === s.addedBy);
          return (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2">
              <Artwork track={s.track} size={42} queue={songs.map((x) => x.track)} label="To vote" />
              <button className="min-w-0 flex-1 text-left" onClick={() => openSong(s.id)}>
                <span className="block truncate font-semibold">{s.track.title}</span>
                <span className="block truncate text-[13px] text-ink-3">{s.track.artist} · added by {by?.name ?? "someone"}</span>
              </button>
              <Votes song={s} />
            </li>
          );
        })}
      </ul>
      {more > 0 && <p className="mt-2 text-[13px] text-ink-3">And {more} more. Vote in the Table view to go faster.</p>}
    </section>
  );
}

function Mix({ id }: { id: string }) {
  const { space } = useStore();
  const b = boards(space).find((x) => x.id === id)!;
  const rows = b.lists.map((l) => ({ l, n: l.songs.length })).filter((x) => x.n > 0);
  const total = rows.reduce((a, x) => a + x.n, 0);
  return (
    <section className="card p-4">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="font-semibold">{b.name}</h3>
        <Link href={`/board?b=${b.id}&view=board`} className="text-[13.5px] font-medium text-sage-700 hover:underline">Board</Link>
      </div>
      {total === 0 ? (
        <p className="text-[13.5px] text-ink-3">Fills in as songs are added.</p>
      ) : (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-ink/8" role="img" aria-label={rows.map((x) => `${x.l.name} ${x.n}`).join(", ")}>
            {rows.map((x) => (
              <span key={x.l.id} className="h-full" style={{ width: `${(x.n / total) * 100}%`, background: x.l.color, boxShadow: "inset -1px 0 0 white" }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-ink-2">
            {rows.map((x) => (
              <li key={x.l.id} className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: x.l.color }} />
                {x.l.name} <span className="num text-ink-3">{x.n}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ago(t: number) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
