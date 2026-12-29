"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { CATEGORIES, CategoryTile, CoverCard, LinkBox, PageTop, Problem, TargetPicker, useLive, type Collection } from "@/components/catalog";
import { Skeleton } from "@/components/skeleton";
import { cx } from "@/components/ui";

/** Every playlist: the most-followed ones, any topic, any search, or a pasted link. */
export default function Playlists() {
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    setCat(u.get("c"));
    if (u.get("q")) setQ(u.get("q")!), setTyped(u.get("q")!);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setQ(typed), 350);
    return () => clearTimeout(t);
  }, [typed]);
  const c = CATEGORIES.find((x) => x.id === cat);
  const query = q.trim().length >= 2 ? q.trim() : c?.q ?? null;
  const { data, err } = useLive<{ playlists: Collection[] }>(query ? `/api/music?kind=playlists&q=${encodeURIComponent(query)}&n=60` : `/api/music?kind=topplaylists`);
  const pick = (id: string | null) => {
    setCat(id);
    setTyped("");
    setQ("");
    window.history.replaceState(null, "", id ? `/playlists?c=${id}` : "/playlists");
  };
  return (
    <div className="grid gap-6">
      <PageTop title="Playlists" right={<TargetPicker compact />} />
      <div className="-mt-4 grid gap-3">
        <div className="relative">
          <Icon name="search" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input className="search-field" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search millions of playlists" aria-label="Search playlists" enterKeyHint="search" />
        </div>
        <LinkBox />
      </div>
      <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 md:-mx-6 md:px-6">
        <button className="chip !h-8 shrink-0 !text-[13.5px]" data-on={!cat && !q} onClick={() => pick(null)}>Most followed</button>
        {CATEGORIES.map((x) => (
          <button key={x.id} className="chip !h-8 shrink-0 !text-[13.5px]" data-on={cat === x.id && !q} onClick={() => pick(x.id)}>{x.name}</button>
        ))}
      </div>
      <section>
        <h2 className="shelf-title mb-3">{q.trim().length >= 2 ? `“${q.trim()}”` : c ? c.name : "Most followed right now"}</h2>
        {err && <Problem text={err} />}
        {!data && !err && (
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="aspect-square w-full !rounded-[10px]" />)}
          </div>
        )}
        {data && data.playlists.length === 0 && <p className="py-8 text-center text-ink-3">No playlists for that. Try other words.</p>}
        {data && (
          <div className={cx("grid grid-cols-2 gap-x-3.5 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6")}>
            {data.playlists.map((p) => <CoverCard key={p.id} c={p} wide />)}
          </div>
        )}
      </section>
      {!cat && !q && (
        <section>
          <h2 className="shelf-title mb-3">Browse by topic</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORIES.map((x) => <CategoryTile key={x.id} c={x} onClick={() => (pick(x.id), window.scrollTo({ top: 0, behavior: "smooth" }))} />)}
          </div>
        </section>
      )}
      <p className="text-[13px] text-ink-3">
        Playlists come from Deezer&apos;s public catalogue, made by its editors and millions of listeners. Have one on Spotify or Apple Music? Paste its link above. <Link href="/find" className="text-sage-700 hover:underline">Back to search</Link>
      </p>
    </div>
  );
}
