import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth";

// Every route in this app reads the session cookie and the database at request
// time, so it is allowed to block instead of prerendering a static shell.
export const instant = false;

export default async function Home() {
  const session = await getSession();
  redirect(session ? "/dashboard" : "/login");
}
