import { redirect } from "next/navigation";

/** The board used to live here; keep old links working. */
export default async function Library({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  redirect(view ? `/board?view=${encodeURIComponent(view)}` : "/board");
}
