"use server";

import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";
import { createSession, getSession } from "@/lib/auth";
import { verifyRazorpayPayment, verifyRazorpaySubscription } from "@/lib/razorpay";

export type SubscribeState = {
  status: "idle" | "error";
  message?: string;
};

const PLAN_CONFIG = {
  trial: { days: 14, amount: 100, plan: "TRIAL" as const },
  monthly: { days: 30, amount: 50000, plan: "MONTHLY" as const },
  yearly: { days: 365, amount: 500000, plan: "YEARLY" as const },
} as const;

export async function subscribe(
  _prev: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const planKey = (formData.get("plan") as string) || "trial";
  const config = PLAN_CONFIG[planKey as keyof typeof PLAN_CONFIG];
  if (!config) return { status: "error", message: "Invalid plan." };

  const shopName = (formData.get("shopName") as string)?.trim();
  const city = (formData.get("city") as string)?.trim() || null;
  if (!shopName) return { status: "error", message: "Shop name is required." };

  // Verify payment
  const paymentId = (formData.get("razorpayPaymentId") as string) || "";
  const orderId = (formData.get("razorpayOrderId") as string) || "";
  const subscriptionId = (formData.get("razorpaySubscriptionId") as string) || "";
  const signature = (formData.get("razorpaySignature") as string) || "";

  if (!paymentId || !signature) {
    return { status: "error", message: "Payment not completed." };
  }

  if (planKey === "yearly") {
    if (!subscriptionId || !verifyRazorpaySubscription(subscriptionId, paymentId, signature)) {
      return { status: "error", message: "Subscription verification failed." };
    }
  } else {
    if (!orderId || !verifyRazorpayPayment(orderId, paymentId, signature)) {
      return { status: "error", message: "Payment verification failed." };
    }
  }

  // Create user if not logged in
  const existingSession = await getSession();
  let userId = existingSession?.userId;

  if (!userId) {
    const ownerName = (formData.get("ownerName") as string)?.trim();
    const email = (formData.get("email") as string)?.trim();
    const phone = (formData.get("phone") as string)?.trim();
    const loginName = (formData.get("loginName") as string)?.trim();
    const password = (formData.get("password") as string) || "";

    if (!ownerName || !email || !loginName || !password) {
      return { status: "error", message: "All fields are required." };
    }
    if (password.length < 6) {
      return { status: "error", message: "Password must be at least 6 characters." };
    }

    const existing = await prisma.user.findUnique({ where: { loginName } });
    if (existing) {
      return { status: "error", message: "That username is already taken." };
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        loginName,
        passwordHash: hash,
        displayName: ownerName,
        email,
        phone,
      },
    });
    userId = user.id;
  }

  // Create shop + owner role
  const shop = await prisma.shop.create({
    data: { name: shopName, city },
  });

  const modules = await prisma.module.findMany();
  const role = await prisma.role.create({
    data: {
      shopId: shop.id,
      name: "Owner",
      isSystem: true,
      moduleAccess: {
        create: modules.map((m) => ({
          moduleId: m.id,
          access: 7,
        })),
      },
    },
  });

  await prisma.userShop.create({
    data: { userId, shopId: shop.id, roleId: role.id },
  });

  // Create subscription
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + config.days);

  await prisma.subscription.create({
    data: {
      userId,
      shopId: shop.id,
      plan: config.plan,
      amount: config.amount,
      razorpayOrderId: orderId || null,
      razorpayPaymentId: paymentId || null,
      razorpaySubscriptionId: subscriptionId || null,
      expiresAt,
    },
  });

  await createSession({
    userId,
    shopId: shop.id,
    roleId: role.id,
    loginName: (formData.get("loginName") as string) || existingSession?.loginName || "",
    isSuperAdmin: false,
  });

  redirect("/dashboard?flash=" + encodeURIComponent("Welcome to MedStock!"));
}
