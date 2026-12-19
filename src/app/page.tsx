"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { Bar, Face, cx } from "@/components/ui";
import { Artwork, SectionChips } from "@/components/music";
import { SuggestionList } from "@/components/Suggest";
import { useSearch } from "@/components/Shell";
import { useOpenSong } from "@/components/SongSheet";
import { useReview } from "@/components/Triage";
import { useStore } from "@/lib/store";
import { UNSORTED, UNSURE, fmtMin, laneSongs, totalMs } from "@/lib/model";

export default function Home() {
  const { space, me } = useStore();
  const search = useSearch();
  const review = useReview();
  const openSong = useOpenSong();
  const days = Math.ceil((new Date(`${space.date}T16:00:00`).getTime() - Date.now()) / 86_400_000);
  const unsorted = laneSongs(space, UNSORTED);
  const unsure = laneSongs(space, UNSURE);
  const toVote = space.songs.filter((s) => me && s.votes[me.id] == null);
  const recent = [...space.songs].sort((a, b) => b.addedAt - a.addedAt).slice(0, 6);
  const hour = new Date().getHours();

  return (
    <div className="grid gap-8">
      <section>
        <p className="eyebrow">
          {days > 0 ? `${days} days to the wedding` : "Wedding day"} · {space.songs.length} songs
        </p>
        <h1 className="display mt-1 text-[36px] leading-tight md:text-[46px]">
          {hour < 12 ? "Morning" : hour < 18 ? "Hi" : "Evening"}, {me?.name}
        </h1>
        <button onClick={() => search.open()} className="mt-4 flex h-14 w-full max-w-2xl items-center gap-3 rounded-full bg-white px-5 text-left text-[16px] text-ink-3 shadow-[var(--shadow-2)] transition-shadow hover:shadow-[var(--shadow-3)]">
          <Icon name="search" />
          <span className="flex-1">Add a song: search Apple Music or paste a link</span>
          <kbd className="hidden rounded-md bg-linen px-2 py-0.5 text-[12px] sm:inline">/</kbd>
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        <Tile icon="inbox" tone="ink" n={unsorted.length} title="Unsorted" body={unsorted.length ? "Songs without a section yet" : "Everything has a section"} action={unsorted.length ? { label: "Sort them", run: () => review(UNSORTED) } : undefined} href={`/p/${UNSORTED}`} />
        <Tile icon="alert" tone="ochre" n={unsure.length} title="Not sure" body={unsure.length ? "Flagged songs to listen to again" : "No doubts right now"} action={unsure.length ? { label: "Review", run: () => review(UNSURE) } : undefined} href={`/p/${UNSURE}`} />
        <Tile icon="thumbUp" tone="sage" n={toVote.length} title="Your vote" body={toVote.length ? "Songs you haven't voted on" : "You've voted on everything"} href="/library?view=table" />
      </section>

      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="display text-[26px]">Sections</h2>
          <Link href="/library?view=cards" className="link-more text-[14.5px]">
            <span>All views</span>
            <Icon name="arrowRight" size={14} />
          </Link>
        </div>
        <div className="scroll-x snap-x -mx-4 flex gap-3 px-4 pb-1 md:mx-0 md:grid md:grid-cols-5 md:px-0">
          {space.segments.map((g) => {
            const songs = laneSongs(space, g.id);
            const ms = totalMs(songs);
            return (
              <Link key={g.id} href={`/p/${g.id}`} className="card card-hover snap-start w-[170px] shrink-0 p-3.5 md:w-auto">
                <span className="flex items-center gap-2">
                  <Icon name={g.icon as IconName} size={16} className="text-sage-600" />
                  <span className="num ml-auto text-[13px] font-bold text-ink-2">{songs.length}</span>
                </span>
                <p className="mt-2 truncate font-semibold">{g.name}</p>
                <p className="num text-[12.5px] text-ink-3">
                  {fmtMin(ms / 60_000)} / {fmtMin(g.minutes)}
                </p>
                <Bar value={ms / (g.minutes * 60_000)} className="mt-2" tone={ms > g.minutes * 69_000 ? "clay" : "sage"} />
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <section>
          <div className="mb-1 flex items-end justify-between">
            <h2 className="display text-[26px]">Recommended for you</h2>
            <Link href="/discover" className="link-more text-[14.5px]">
              <span>Discover</span>
              <Icon name="arrowRight" size={14} />
            </Link>
          </div>
          <p className="mb-3 text-[14px] text-ink-3">Based on the songs everyone loves so far. Add sends them to Unsorted or straight to a section.</p>
          <SuggestionList items={space.songs} max={8} empty="Add a few songs you love and recommendations will start here." />
        </section>
        <aside className="grid content-start gap-6">
          <section className="card p-4">
            <h3 className="mb-3 font-semibold">Just added</h3>
            {recent.length === 0 ? (
              <p className="text-[14.5px] text-ink-3">Nothing yet. Start with the zaffe or the first dance.</p>
            ) : (
              <ul className="grid gap-2.5">
                {recent.map((s) => {
                  const by = space.people.find((p) => p.id === s.addedBy);
                  return (
                    <li key={s.id} className="flex items-center gap-2.5">
                      <Artwork track={s.track} size={40} />
                      <button className="min-w-0 flex-1 text-left" onClick={() => openSong(s.id)}>
                        <span className="block truncate text-[14.5px] font-semibold">{s.track.title}</span>
                        <span className="flex items-center gap-1 overflow-hidden">
                          <SectionChips song={s} max={1} />
                        </span>
                      </button>
                      <Face p={by} size={22} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="card p-4">
            <h3 className="mb-3 font-semibold">Activity</h3>
            {space.activity.length === 0 ? (
              <p className="text-[14.5px] text-ink-3">What everyone does shows up here.</p>
            ) : (
              <ul className="grid gap-2.5">
                {space.activity.slice(0, 7).map((a) => {
                  const p = space.people.find((x) => x.id === a.by);
                  return (
                    <li key={a.id} className="flex gap-2.5 text-[14px]">
                      <Face p={p} size={22} />
                      <span className="min-w-0 flex-1 text-ink-2">
                        <b className="font-semibold text-ink">{p?.name ?? "Someone"}</b> {a.text}
                        <span className="block text-[12.5px] text-ink-3">{ago(a.at)}</span>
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

function Tile({ icon, tone, n, title, body, action, href }: { icon: IconName; tone: "ink" | "ochre" | "sage"; n: number; title: string; body: string; action?: { label: string; run: () => void }; href: string }) {
  const bg = { ink: "bg-ink text-ivory", ochre: "bg-ochre text-white", sage: "bg-sage-600 text-white" }[tone];
  return (
    <div className="card flex items-center gap-3.5 p-4">
      <Link href={href} className={cx("grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-md)]", n ? bg : "bg-linen text-ink-3")}>
        <Icon name={icon} size={21} />
      </Link>
      <Link href={href} className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="num display text-[26px] leading-none">{n}</span>
          <span className="font-semibold">{title}</span>
        </p>
        <p className="truncate text-[13.5px] text-ink-3">{body}</p>
      </Link>
      {action && (
        <button className="btn btn-sm btn-primary" onClick={action.run}>
          {action.label}
        </button>
      )}
    </div>
  );
}

function ago(t: number) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}
