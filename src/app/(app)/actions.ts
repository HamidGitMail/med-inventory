"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { destroySession, requireSession } from "@/lib/auth";

export async function logout() {
  await destroySession();
  redirect("/login");
}

/** Small helper for dashboard refresh actions. */
export async function refreshDashboard() {
  await requireSession();
  revalidatePath("/dashboard");
}
