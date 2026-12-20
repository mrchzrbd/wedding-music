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

  return (
    <div className="grid gap-8">
      <section>
        <p className="eyebrow">
          {days > 0 ? `${days} days to the wedding` : "Wedding day"} · <span className="num">{space.songs.length}</span> songs · <span className="num">{fmtMin(totalMs(space.songs) / 60_000)}</span>
        </p>
        <h1 className="display mt-1 text-[34px] leading-tight md:text-[44px]">
          {hour < 12 ? "Morning" : hour < 18 ? "Hi" : "Evening"}, {me?.name}
        </h1>
        <QuickAdd />
      </section>

      {sync === "local" && (
        <p className="-mt-4 flex items-start gap-3 rounded-[var(--radius-md)] bg-ochre-50 px-4 py-3 text-[14.5px] text-[#6e4f12]">
          <Icon name="alert" size={18} className="mt-0.5 shrink-0" />
          <span>
            <b className="font-semibold">Only saved on this device.</b> Shared saving isn&apos;t switched on yet, so others won&apos;t see your changes. It needs the Supabase keys in Vercel (see the README).
          </span>
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-8">
          <section>
            <h2 className="display mb-3 text-[24px]">To do</h2>
            {todo.length === 0 ? (
              <p className="card flex items-center gap-3 p-4 text-[15px] text-ink-2">
                <Icon name="check" className="text-sage-600" />
                {space.songs.length ? "Nothing waiting. Everything is sorted and voted on." : "Start by adding a few songs you already know you want, with the search above."}
              </p>
            ) : (
              <ol className="card divide-y divide-line overflow-hidden">
                {todo.map((t) => (
                  <li key={t.text} className="flex items-center gap-3 px-4 py-3">
                    <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", t.tone)}>
                      <Icon name={t.icon} size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-snug">{t.text}</span>
                      <span className="block truncate text-[13.5px] text-ink-3">{t.sub}</span>
                    </span>
                    {t.run ? (
                      <button className="btn btn-sm btn-primary shrink-0" onClick={t.run}>{t.action}</button>
                    ) : (
                      <Link href={t.href!} className="btn btn-sm btn-secondary shrink-0">{t.action}</Link>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {toVote.length > 0 && <VoteList ids={toVote.slice(0, 6).map((s) => s.id)} more={toVote.length - 6} />}

          <section>
            <div className="mb-1 flex items-end justify-between">
              <h2 className="display text-[24px]">Songs you might want</h2>
              <Link href="/find" className="link-more text-[14.5px]">
                <span>Find songs</span>
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
            <p className="mb-2 text-[14px] text-ink-3">From what everyone likes so far. Artists on the avoid list never show up.</p>
            <SuggestionList items={space.songs} max={6} empty="Add a few songs you love and suggestions start here." />
          </section>
        </div>

        <aside className="grid content-start gap-6">
          <section className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">Moments</h3>
              <Link href="/board?b=moments&view=board" className="text-[13.5px] font-medium text-sage-700 hover:underline">Board</Link>
            </div>
            <ul className="grid gap-2.5">
              {space.segments.map((g) => {
                const ms = totalMs(laneSongs(space, g.id));
                return (
                  <li key={g.id}>
                    <Link href={`/p/${g.id}`} className="group block">
                      <span className="flex items-baseline gap-2 text-[14px]">
                        <span className="num w-11 shrink-0 text-[12.5px] text-ink-3">{g.start}</span>
                        <span className="min-w-0 flex-1 truncate font-medium group-hover:underline">{g.name}</span>
                        <span className="num text-[12.5px] text-ink-3">{g.songs.length}</span>
                      </span>
                      <span className="ml-[52px] block">
                        <Bar value={ms / (g.minutes * 60_000)} tone={ms > g.minutes * 69_000 ? "clay" : "sage"} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {boards(space).filter((b) => b.id !== MOMENTS).slice(0, 3).map((b) => <Mix key={b.id} id={b.id} />)}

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

/** Search Apple Music right on the home page; Add files it straight away. */
function QuickAdd() {
  const { space } = useStore();
  const [target] = useTarget();
  const [q, setQ] = useState("");
  const { res, err, busy } = useAppleSearch(q, space.settings.country);
  return (
    <div className="mt-4 max-w-3xl">
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-ink-3" />
        <input className="field !h-14 !rounded-full !pl-13 text-[16px] shadow-[var(--shadow-2)]" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setQ("")} placeholder="Add a song: search Apple Music or paste a link" aria-label="Search Apple Music" />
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
