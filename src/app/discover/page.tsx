import { redirect } from "next/navigation";

/** Discover is now part of Find songs. */
export default function Discover() {
  redirect("/find");
}
