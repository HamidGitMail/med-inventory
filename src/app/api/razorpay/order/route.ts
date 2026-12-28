import { NextResponse } from "next/server";
import { createRazorpayOrder, createRazorpaySubscription, getRazorpayKeyId } from "@/lib/razorpay";
import { prisma } from "@/lib/prisma";

const PLAN_AMOUNTS: Record<string, number> = {
  trial: 100,
  monthly: 50000,
};

export async function POST(request: Request) {
  const { plan } = await request.json();

  if (plan === "yearly") {
    const planId = process.env.RAZORPAY_YEARLY_PLAN_ID;
    if (!planId) {
      return NextResponse.json({ error: "Yearly plan not configured" }, { status: 500 });
    }
    try {
      const sub = await createRazorpaySubscription(planId);
      return NextResponse.json({
        subscription_id: sub.id,
        key: getRazorpayKeyId(),
        type: "subscription",
      });
    } catch (err: any) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  const amount = PLAN_AMOUNTS[plan];
  if (!amount) {
    return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
  }

  try {
    const receipt = `hb_${plan}_${Date.now()}`;
    const order = await createRazorpayOrder(amount, receipt);

    await prisma.razorpayOrder.create({
      data: {
        orderId: order.id,
        amount: order.amount,
        status: "created",
        receipt,
      },
    });

    return NextResponse.json({
      id: order.id,
      amount: order.amount,
      currency: order.currency,
      key: getRazorpayKeyId(),
      type: "order",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
