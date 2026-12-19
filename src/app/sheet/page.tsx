"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { useStore } from "@/lib/store";
import { savePlaylist, appleConfigured } from "@/lib/musickit";
import { LANG, clockAdd, fmtDur, fmtMin, laneSongs, songMs as itemMs, totalMs, uid, type Space } from "@/lib/model";

/** What the DJ gets for a section: sure songs in order, "not sure" ones as backups. */
function segmentStats(space: Space, id: string) {
  const all = laneSongs(space, id);
  const inSet = all.filter((s) => !s.unsure);
  return { inSet, backups: all.filter((s) => s.unsure), ms: totalMs(inSet) };
}
import { useEffect } from "react";

/** The run of show for the DJ: printable, exportable, and saveable to Apple Music. */
export default function Sheet() {
  const { space, toast } = useStore();
  const [apple, setApple] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  useEffect(() => {
    appleConfigured().then(setApple);
  }, []);

  const rows = space.segments.flatMap((s) => {
    let clock = 0;
    return segmentStats(space, s.id).inSet.map((i, n) => {
      const at = clockAdd(s.start, clock / 60_000);
      clock += itemMs(i);
      return { seg: s.name, n: n + 1, at, item: i };
    });
  });

  const csv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      ["Moment", "#", "Starts", "Title", "Artist", "Language", "Length", "Must play", "DJ note", "Apple Music"].join(","),
      ...rows.map((r) => [r.seg, String(r.n), r.at, r.item.track.title, r.item.track.artist, LANG[r.item.lang].short, fmtDur(itemMs(r.item)), r.item.must ? "yes" : "", r.item.note ?? "", r.item.track.url ?? ""].map(esc).join(",")),
    ];
    download(`wedding-music-${space.date}.csv`, "text/csv", "\ufeff" + lines.join("\n"));
  };
  const text = () => {
    const t = space.segments
      .map((s) => {
        const st = segmentStats(space, s.id);
        if (!st.inSet.length) return "";
        return `${s.start} ${s.name.toUpperCase()}\n` + st.inSet.map((i, n) => `${n + 1}. ${i.track.title} - ${i.track.artist}${i.must ? " (MUST)" : ""}${i.note ? ` [${i.note}]` : ""}`).join("\n");
      })
      .filter(Boolean)
      .join("\n\n");
    navigator.clipboard.writeText(t + (space.banned.length ? `\n\nDO NOT PLAY: ${space.banned.map((b) => b.text).join(", ")}` : "")).then(() => toast("Copied, paste it anywhere", { tone: "success" }));
  };
  const backup = () => download(`wedding-music-backup-${new Date().toISOString().slice(0, 10)}.json`, "application/json", JSON.stringify(space, null, 2));

  const toApple = async (segId: string | null) => {
    const segs = segId ? space.segments.filter((s) => s.id === segId) : space.segments;
    const ids = segs.flatMap((s) => segmentStats(space, s.id).inSet.map((i) => i.track.appleId).filter(Boolean)) as string[];
    if (!ids.length) return toast("No Apple Music songs in there yet", { tone: "error" });
    setSaving(segId ?? "all");
    try {
      const name = segId ? `Wedding · ${segs[0].name}` : "Wedding · full night";
      await savePlaylist(name, `${space.title}, ${space.date}`, ids);
      toast(`“${name}” is in your Apple Music library`, { tone: "success" });
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    } finally {
      setSaving(null);
    }
  };

  const total = rows.reduce((a, r) => a + itemMs(r.item), 0);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="flex-1">
          <p className="eyebrow">For the DJ</p>
          <h1 className="display text-[36px] leading-tight md:text-[44px]">The DJ sheet</h1>
          <p className="mt-1 text-[16px] text-ink-2">
            Every section in your order, with start times and DJ notes. “Not sure” songs are listed as backups. {rows.length} songs · {fmtMin(total / 60_000)}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>
            <Icon name="printer" size={15} /> Print or PDF
          </button>
          <button className="btn btn-secondary btn-sm" onClick={csv}>
            <Icon name="download" size={15} /> Spreadsheet
          </button>
          <button className="btn btn-secondary btn-sm" onClick={text}>
            <Icon name="copy" size={15} /> Copy as text
          </button>
          {apple && (
            <button className="btn btn-primary btn-sm" onClick={() => toApple(null)} disabled={!!saving}>
              {saving === "all" ? <span className="spinner" /> : <Icon name="music" size={15} />} Save to Apple Music
            </button>
          )}
        </div>
      </div>

      <article className="mt-6 rounded-[var(--radius-xl)] bg-white p-6 shadow-[var(--shadow-1)] md:p-10 print:p-0 print:shadow-none">
        <header className="border-b border-line pb-4">
          <p className="eyebrow">{new Date(`${space.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <h2 className="display text-[30px]">{space.title}</h2>
          <p className="text-[14.5px] text-ink-3">{space.venue}</p>
        </header>
        {space.segments.map((s) => {
          const st = segmentStats(space, s.id);
          const backups = st.backups;
          let clock = 0;
          return (
            <section key={s.id} className="break-inside-avoid border-b border-line py-5 last:border-0">
              <div className="flex items-baseline gap-3">
                <span className="num w-[86px] shrink-0 text-[14px] font-semibold text-ink-3">
                  {s.start}–{clockAdd(s.start, s.minutes)}
                </span>
                <h3 className="display flex-1 text-[21px]">{s.name}</h3>
                {apple && st.inSet.length > 0 && (
                  <button className="btn btn-ghost btn-sm !h-8 print:hidden" onClick={() => toApple(s.id)} disabled={!!saving}>
                    {saving === s.id ? <span className="spinner" /> : <Icon name="music" size={14} />} Playlist
                  </button>
                )}
                <span className="num text-[13px] text-ink-3">
                  {fmtMin(st.ms / 60_000)} / {fmtMin(s.minutes)}
                </span>
              </div>
              {st.inSet.length === 0 ? (
                <p className="mt-2 pl-[98px] text-[14px] text-ink-3 italic">DJ&apos;s choice{s.mood ? `: ${s.mood}` : ""}</p>
              ) : (
                <ol className="mt-2 grid gap-1">
                  {st.inSet.map((i, n) => {
                    const at = clockAdd(s.start, clock / 60_000);
                    clock += itemMs(i);
                    return (
                      <li key={i.id} className="grid grid-cols-[86px_22px_1fr_auto] items-baseline gap-x-3 text-[14.5px]">
                        <span className="num text-[13px] text-ink-3">{at}</span>
                        <span className="num text-right text-[13px] text-ink-3">{n + 1}</span>
                        <span className="min-w-0">
                          <b className="font-semibold">{i.track.title}</b> <span className="text-ink-2">· {i.track.artist}</span>
                          {i.must && <span className="ml-2 rounded bg-ochre-50 px-1.5 text-[11.5px] font-bold text-[#6e4f12] uppercase">must</span>}
                          {i.note && <span className="block text-[13.5px] text-clay-700 italic">↳ {i.note}</span>}
                        </span>
                        <span className="num text-[13px] text-ink-3">
                          {LANG[i.lang].short} · {fmtDur(itemMs(i))}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
              {backups.length > 0 && (
                <p className="mt-2 pl-[98px] text-[13px] text-ink-3">
                  If time allows: {backups.map((b) => `${b.track.title} (${b.track.artist})`).join(", ")}
                </p>
              )}
            </section>
          );
        })}
        <DoNotPlay />
      </article>
      <p className="mt-4 text-center text-[13px] text-ink-3 print:hidden">
        <button className="underline underline-offset-2 hover:text-ink" onClick={backup}>
          Download a full backup
        </button>{" "}
        (everything, as a file you can keep).
      </p>
    </div>
  );
}

function download(name: string, type: string, body: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function DoNotPlay() {
  const { space, update, me } = useStore();
  const [text, setText] = useState("");
  return (
    <section className="mt-4 rounded-[var(--radius-md)] bg-brick-50 p-4 break-inside-avoid">
      <h3 className="flex items-center gap-2 font-semibold text-brick">
        <Icon name="ban" size={16} /> Do not play
      </h3>
      {space.banned.length === 0 && <p className="mt-1 text-[14px] text-ink-3 print:hidden">Songs or artists the DJ must never play. Anyone adding one gets a warning.</p>}
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {space.banned.map((b) => (
          <li key={b.id} className="badge !h-8 bg-white !pr-1 !text-[13.5px] text-brick">
            {b.text}
            <button className="grid h-6 w-6 place-items-center rounded-full hover:bg-brick/10 print:hidden" aria-label={`Remove ${b.text}`} onClick={() => update((s) => ({ ...s, banned: s.banned.filter((x) => x.id !== b.id) }))}>
              <Icon name="close" size={13} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex max-w-md gap-2 print:hidden"
        onSubmit={(e) => {
          e.preventDefault();
          const t = text.trim();
          if (!t || !me) return;
          update((s) => ({ ...s, banned: [...s.banned, { id: uid(), text: t, by: me.id }] }), `added “${t}” to do-not-play`);
          setText("");
        }}
      >
        <input className="field !h-10 flex-1 text-[14.5px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Song or artist" />
        <button className="btn btn-sm btn-secondary !h-10" disabled={!text.trim()}>
          Add
        </button>
      </form>
    </section>
  );
}
