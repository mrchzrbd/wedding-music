import { NextResponse } from "next/server";

/**
 * The team's shared music plan, stored as one JSON document in Supabase
 * (free tier). Only this server talks to Supabase, with the service key,
 * so the table needs no public policies.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, optional MUSIC_SPACE_ID.
 * Without them the app runs in "saved on this device" mode (501 here).
 */
export const dynamic = "force-dynamic";

const URL_ = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_KEY;
const SPACE = process.env.MUSIC_SPACE_ID || "wedding";
const TABLE = "music_space";

function headers(extra: Record<string, string> = {}) {
  // New-style secret keys (sb_secret_…) go in apikey only; legacy JWT keys also need the Bearer header.
  const auth: Record<string, string> = KEY!.startsWith("eyJ") ? { authorization: `Bearer ${KEY}` } : {};
  return { apikey: KEY!, ...auth, "content-type": "application/json", ...extra };
}

export async function GET() {
  // says which settings are missing (never their values), to make setup easy to check
  if (!URL_ || !KEY) return NextResponse.json({ error: "not configured", missing: [!URL_ && "SUPABASE_URL", !KEY && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean) }, { status: 501 });
  const r = await fetch(`${URL_}/rest/v1/${TABLE}?id=eq.${encodeURIComponent(SPACE)}&select=data,rev`, {
    headers: headers(),
    cache: "no-store",
  });
  if (!r.ok) return NextResponse.json({ error: await r.text() }, { status: 502 });
  const rows = (await r.json()) as { data: unknown; rev: number }[];
  return NextResponse.json(rows[0] ?? { data: null, rev: 0 }, { headers: { "cache-control": "no-store" } });
}

export async function PUT(req: Request) {
  if (!URL_ || !KEY) return NextResponse.json({ error: "not configured" }, { status: 501 });
  const { data, baseRev } = (await req.json()) as { data: unknown; baseRev: number | null };
  if (!data || typeof data !== "object") return NextResponse.json({ error: "bad body" }, { status: 400 });
  const size = JSON.stringify(data).length;
  if (size > 2_000_000) return NextResponse.json({ error: "too large" }, { status: 413 });

  if (!baseRev) {
    // first save: create the row if nobody did yet
    const ins = await fetch(`${URL_}/rest/v1/${TABLE}?on_conflict=id`, {
      method: "POST",
      headers: headers({ prefer: "resolution=ignore-duplicates,return=representation" }),
      body: JSON.stringify({ id: SPACE, data, rev: 1 }),
    });
    const rows = ins.ok ? ((await ins.json()) as { rev: number }[]) : [];
    if (rows.length) return NextResponse.json({ rev: rows[0].rev });
    return conflict();
  }

  const next = baseRev + 1;
  const r = await fetch(`${URL_}/rest/v1/${TABLE}?id=eq.${encodeURIComponent(SPACE)}&rev=eq.${baseRev}`, {
    method: "PATCH",
    headers: headers({ prefer: "return=representation" }),
    body: JSON.stringify({ data, rev: next, updated_at: new Date().toISOString() }),
  });
  if (!r.ok) return NextResponse.json({ error: await r.text() }, { status: 502 });
  const rows = (await r.json()) as unknown[];
  if (!rows.length) return conflict();
  return NextResponse.json({ rev: next });
}

async function conflict() {
  const r = await fetch(`${URL_}/rest/v1/${TABLE}?id=eq.${encodeURIComponent(SPACE)}&select=data,rev`, {
    headers: headers(),
    cache: "no-store",
  });
  const rows = (await r.json()) as { data: unknown; rev: number }[];
  return NextResponse.json(rows[0] ?? { data: null, rev: 0 }, { status: 409 });
}
