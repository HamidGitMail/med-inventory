import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/razorpay";

export async function POST(request: Request) {
  const payload = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";

  if (!signature || !verifyWebhookSignature(payload, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let data: any;
  try {
    data = JSON.parse(payload);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  // Log every webhook (like HCS RazorpayWebhook table)
  await prisma.razorpayWebhook.create({
    data: {
      entity: data.entity ?? "event",
      accountId: data.account_id ?? null,
      event: data.event ?? "unknown",
      payload,
      contains: data.contains ? JSON.stringify(data.contains) : null,
    },
  });

  const event = data.event as string;
  const paymentEntity = data.payload?.payment?.entity;
  const orderEntity = data.payload?.order?.entity;

  // --- payment.captured: save payment + extend subscription if browser closed ---
  if (event === "payment.captured" && paymentEntity) {
    await upsertPayment(paymentEntity);
    await completeSubscriptionFromWebhook(paymentEntity.order_id, paymentEntity.id);
  }

  // --- payment.authorized: save payment record ---
  if (event === "payment.authorized" && paymentEntity) {
    await upsertPayment(paymentEntity);
  }

  // --- payment.failed: save payment record ---
  if (event === "payment.failed" && paymentEntity) {
    await upsertPayment(paymentEntity);
  }

  // --- order.paid: update order status ---
  if (event === "order.paid" && orderEntity) {
    await upsertOrder(orderEntity);
  }

  // --- subscription.charged: auto-renew yearly subscription ---
  if (event === "subscription.charged" && paymentEntity) {
    await upsertPayment(paymentEntity);
    const subscriptionEntity = data.payload?.subscription?.entity;
    if (subscriptionEntity?.id) {
      await renewSubscription(subscriptionEntity.id, paymentEntity.id);
    }
  }

  // --- refund.created ---
  if (event === "refund.created" && data.payload?.refund?.entity) {
    const r = data.payload.refund.entity;
    await prisma.razorpayRefund.upsert({
      where: { refundId: r.id },
      update: { status: r.status, amount: r.amount },
      create: {
        refundId: r.id,
        entity: r.entity ?? "refund",
        amount: r.amount,
        currency: r.currency ?? "INR",
        status: r.status,
        paymentId: r.payment_id,
        notes: r.notes ? JSON.stringify(r.notes) : null,
      },
    });
  }

  return NextResponse.json({ ok: true });
}

async function upsertPayment(p: any) {
  await prisma.razorpayPayment.upsert({
    where: { razorpayPaymentId: p.id },
    update: {
      status: p.status,
      captured: p.captured ?? false,
      amountRefunded: p.amount_refunded ?? 0,
      refundStatus: p.refund_status ?? null,
      fee: p.fee ?? null,
      tax: p.tax ?? null,
      errorCode: p.error_code ?? null,
      errorDescription: p.error_description ?? null,
    },
    create: {
      razorpayPaymentId: p.id,
      entity: p.entity ?? "payment",
      amount: p.amount,
      currency: p.currency ?? "INR",
      status: p.status,
      orderId: p.order_id ?? "",
      invoiceId: p.invoice_id ?? null,
      international: p.international ?? false,
      method: p.method ?? "unknown",
      amountRefunded: p.amount_refunded ?? 0,
      refundStatus: p.refund_status ?? null,
      captured: p.captured ?? false,
      description: p.description ?? null,
      cardId: p.card_id ?? null,
      email: p.email ?? null,
      contact: p.contact ?? null,
      notes: p.notes ? JSON.stringify(p.notes) : null,
      fee: p.fee ?? null,
      tax: p.tax ?? null,
      errorCode: p.error_code ?? null,
      errorDescription: p.error_description ?? null,
      errorSource: p.error_source ?? null,
      errorStep: p.error_step ?? null,
      errorReason: p.error_reason ?? null,
      reward: p.reward ?? null,
      baseAmount: p.base_amount ?? 0,
      bank: p.bank ?? null,
      wallet: p.wallet ?? null,
      vpa: p.vpa ?? null,
    },
  });
}

async function upsertOrder(o: any) {
  await prisma.razorpayOrder.upsert({
    where: { orderId: o.id },
    update: {
      status: o.status,
      amountPaid: o.amount_paid ?? 0,
      amountDue: o.amount_due ?? 0,
      attempts: o.attempts ?? 0,
    },
    create: {
      orderId: o.id,
      entity: o.entity ?? "order",
      amount: o.amount,
      amountPaid: o.amount_paid ?? 0,
      amountDue: o.amount_due ?? 0,
      currency: o.currency ?? "INR",
      receipt: o.receipt ?? null,
      status: o.status,
      attempts: o.attempts ?? 0,
    },
  });
}

// If the browser closed before CompletePurchase, the webhook creates the subscription
async function completeSubscriptionFromWebhook(orderId: string, paymentId: string) {
  if (!orderId) return;
  const sub = await prisma.subscription.findFirst({
    where: { razorpayOrderId: orderId },
  });
  // Subscription already created by the browser flow — just update payment ID
  if (sub && !sub.razorpayPaymentId) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: { razorpayPaymentId: paymentId },
    });
  }
}

// Yearly auto-pay: extend expiresAt by 365 days on successful charge
async function renewSubscription(razorpaySubscriptionId: string, paymentId: string) {
  const sub = await prisma.subscription.findFirst({
    where: { razorpaySubscriptionId },
    orderBy: { createdAt: "desc" },
  });
  if (!sub) return;

  const newExpiry = new Date(sub.expiresAt);
  newExpiry.setDate(newExpiry.getDate() + 365);

  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      expiresAt: newExpiry,
      status: "ACTIVE",
      razorpayPaymentId: paymentId,
    },
  });
}
