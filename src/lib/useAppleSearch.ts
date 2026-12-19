"use client";

import { useEffect, useRef, useState } from "react";
import type { Track } from "./model";

/** Search Apple Music as you type (debounced; old answers are dropped). */
export function useAppleSearch(q: string, cc: string) {
  const [res, setRes] = useState<Track[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      seq.current++;
      setRes(null);
      setErr(null);
      setBusy(false);
      return;
    }
    const n = ++seq.current;
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}&cc=${cc}`);
        const j = await r.json();
        if (n !== seq.current) return;
        if (!r.ok) throw new Error(j.error ?? "Search failed");
        setRes(j.tracks);
        setErr(null);
      } catch (e) {
        if (n === seq.current) setErr(String((e as Error).message ?? e));
      } finally {
        if (n === seq.current) setBusy(false);
      }
    }, 260);
    return () => clearTimeout(t);
  }, [q, cc]);
  return { res, err, busy };
}
