import { NextResponse } from "next/server";
import { createRazorpayOrder, createRazorpaySubscription, getRazorpayKeyId } from "@/lib/razorpay";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  const { plan: slug } = await request.json();

  const dbPlan = await prisma.plan.findUnique({ where: { slug } });
  if (!dbPlan) return NextResponse.json({ error: "Invalid plan" }, { status: 400 });

  // Yearly uses Razorpay Subscriptions API for auto-renewal
  if (slug === "yearly") {
    const razorpayPlanId = process.env.RAZORPAY_YEARLY_PLAN_ID;
    if (!razorpayPlanId) {
      return NextResponse.json({ error: "Yearly plan not configured" }, { status: 500 });
    }
    try {
      const sub = await createRazorpaySubscription(razorpayPlanId);
      return NextResponse.json({
        subscription_id: sub.id,
        key: getRazorpayKeyId(),
        type: "subscription",
      });
    } catch (err: any) {
      return NextResponse.json({ error: err.message }, { status: 500 });
    }
  }

  // All other plans use one-time Razorpay Orders
  try {
    const receipt = `hb_${slug}_${Date.now()}`;
    const order = await createRazorpayOrder(dbPlan.amount, receipt);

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
