"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { SimpleFormState } from "@/lib/form-state";
import { field } from "@/lib/validation";

export async function savePlan(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  await requireSuperAdmin();
  const id = field(formData, "id");
  const name = field(formData, "name");
  const slug = field(formData, "slug");
  const amount = parseInt(field(formData, "amount") || "0", 10);
  const periodDays = parseInt(field(formData, "periodDays") || "365", 10);
  const maxShops = parseInt(field(formData, "maxShops") || "1", 10);
  const description = field(formData, "description");
  const features = field(formData, "features");
  const isActive = formData.get("isActive") === "on";

  if (!name || !slug) return { status: "error", message: "Name and slug are required." };

  try {
    if (id) {
      await prisma.plan.update({
        where: { id },
        data: { name, slug, amount, periodDays, maxShops, description, features, isActive },
      });
    } else {
      await prisma.plan.create({
        data: { name, slug, amount, periodDays, maxShops, description, features, isActive },
      });
    }
  } catch (e: any) {
    if (e.code === "P2002") return { status: "error", message: "A plan with that slug already exists." };
    return { status: "error", message: "Could not save plan." };
  }

  revalidatePath("/admin/subscriptions");
  redirect("/admin/subscriptions?flash=" + encodeURIComponent(id ? "Plan updated" : "Plan created"));
}

export async function createSubscription(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
  await requireSuperAdmin();
  const userId = field(formData, "userId");
  const planId = field(formData, "planId");
  const days = parseInt(field(formData, "days") || "365", 10);
  const isFree = formData.get("free") === "on";

  if (!userId || !planId) return { status: "error", message: "User and plan are required." };

  const plan = await prisma.plan.findUnique({ where: { id: planId } });
  if (!plan) return { status: "error", message: "Plan not found." };

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { status: "error", message: "User not found." };

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + days);

  await prisma.subscription.create({
    data: {
      userId,
      planId: plan.id,
      planName: plan.name,
      amount: isFree ? 0 : plan.amount,
      status: "ACTIVE",
      expiresAt,
    },
  });

  revalidatePath("/admin/subscriptions");
  redirect("/admin/subscriptions?flash=" + encodeURIComponent(`Subscription created for ${user.displayName || user.loginName}`));
}

export async function updateSubscriptionStatus(subscriptionId: string, status: "ACTIVE" | "EXPIRED" | "CANCELLED") {
  await requireSuperAdmin();
  await prisma.subscription.update({
    where: { id: subscriptionId },
    data: { status },
  });
  revalidatePath("/admin/subscriptions");
}

export async function extendSubscription(subscriptionId: string, days: number) {
  await requireSuperAdmin();
  const sub = await prisma.subscription.findUnique({ where: { id: subscriptionId } });
  if (!sub) return;
  const base = sub.expiresAt > new Date() ? sub.expiresAt : new Date();
  const expiresAt = new Date(base);
  expiresAt.setDate(expiresAt.getDate() + days);
  await prisma.subscription.update({
    where: { id: subscriptionId },
    data: { expiresAt, status: "ACTIVE" },
  });
  revalidatePath("/admin/subscriptions");
}
