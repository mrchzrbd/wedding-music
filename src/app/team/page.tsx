"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { Face, Modal } from "@/components/ui";
import { useStore } from "@/lib/store";
import { freshSpace } from "@/lib/defaults";

/** Everyone edits and votes, so this is just people, the link and a few settings. */
export default function Team() {
  const { space, me, update, setMe, toast, sync } = useStore();
  const [reset, setReset] = useState(false);
  const added = (id: string) => space.songs.filter((s) => s.addedBy === id).length;
  const voted = (id: string) => space.songs.filter((s) => s.votes[id] != null).length;
  const link = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
      <div>
        <p className="eyebrow">Team</p>
        <h1 className="display text-[36px] leading-tight md:text-[44px]">Who&apos;s in</h1>
        <p className="mt-1 text-[16px] text-ink-2">Share the link. People open it, add their name, and can add, sort and vote straight away.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius-lg)] bg-white p-2 pl-4 shadow-[var(--shadow-1)]">
          <Icon name="link" size={16} className="text-ink-3" />
          <code className="min-w-0 flex-1 truncate text-[14.5px]">{link}</code>
          <button className="btn btn-primary btn-sm" onClick={() => navigator.clipboard.writeText(link).then(() => toast("Link copied", { tone: "success" }))}>
            Copy link
          </button>
        </div>
        {sync === "local" && <p className="mt-2 text-[13.5px] text-clay-700">Shared saving isn't connected yet, so changes stay on this device. Add the Supabase keys on Vercel (see the README).</p>}
      </div>

      <section>
        <ul className="grid gap-2">
          {space.people.map((p) => (
            <li key={p.id} className="card flex items-center gap-3 px-4 py-3">
              <Face p={p} size={40} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {p.name} {p.id === me?.id && <span className="text-[13px] font-normal text-ink-3">(you)</span>}
                </p>
                <p className="num text-[13.5px] text-ink-3">
                  {p.tag ? `${p.tag} · ` : ""}
                  {added(p.id)} added · {voted(p.id)} votes
                </p>
              </div>
              {p.id !== me?.id && (
                <button className="icon-btn h-9 w-9 hover:!text-brick" aria-label={`Remove ${p.name}`} title="Remove from the team (their songs stay)" onClick={() => update((s) => ({ ...s, people: s.people.filter((x) => x.id !== p.id) }))}>
                  <Icon name="trash" size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
        <button className="btn btn-ghost btn-sm mt-3" onClick={() => setMe(null)}>
          <Icon name="user" size={15} /> Not {me?.name}? Switch person
        </button>
      </section>

      <section className="card grid gap-4 p-5">
        <h2 className="display text-[22px]">Settings</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="label">Name of the site</span>
            <input className="field" defaultValue={space.title} onBlur={(e) => e.target.value.trim() && update((s) => ({ ...s, title: e.target.value.trim() }))} />
          </label>
          <label>
            <span className="label">Wedding day</span>
            <input type="date" className="field" defaultValue={space.date} onBlur={(e) => e.target.value && update((s) => ({ ...s, date: e.target.value }))} />
          </label>
          <label>
            <span className="label">Where</span>
            <input className="field" defaultValue={space.venue} onBlur={(e) => update((s) => ({ ...s, venue: e.target.value.trim() }))} />
          </label>
          <label>
            <span className="label">Apple Music country</span>
            <select className="field" value={space.settings.country} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, country: e.target.value } }))}>
              <option value="fr">France</option>
              <option value="lb">Lebanon</option>
              <option value="am">Armenia</option>
              <option value="gb">United Kingdom</option>
              <option value="us">United States</option>
            </select>
          </label>
        </div>
      </section>

      <section className="rounded-[var(--radius-lg)] p-5 hairline">
        <h2 className="font-semibold text-brick">Start over</h2>
        <p className="mt-1 text-[14.5px] text-ink-3">Clears every song, vote and person. Download a backup from the DJ sheet first.</p>
        <button className="btn btn-sm mt-3 text-brick hairline hover:bg-brick-50" onClick={() => setReset(true)}>
          Clear everything
        </button>
        <Modal
          open={reset}
          onClose={() => setReset(false)}
          title="Clear everything?"
          size="sm"
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setReset(false)}>
                Cancel
              </button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  const keep = me!;
                  update(() => ({ ...freshSpace(), people: [keep] }));
                  setReset(false);
                  toast("Cleared. Fresh start.");
                }}
              >
                Clear
              </button>
            </>
          }
        >
          <p className="text-[15px] text-ink-2">All {space.songs.length} songs, votes and notes, and the other {space.people.length - 1} people, go. You stay.</p>
        </Modal>
      </section>
    </div>
  );
}
