import crypto from "crypto";

const KEY_ID = process.env.RAZORPAY_KEY_ID || "";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "";

function authHeader() {
  return "Basic " + Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString("base64");
}

export function getRazorpayKeyId() {
  return KEY_ID;
}

export async function createRazorpayOrder(amount: number, receipt: string) {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: authHeader() },
    body: JSON.stringify({ amount, currency: "INR", receipt }),
  });
  if (!res.ok) throw new Error(`Razorpay order failed: ${await res.text()}`);
  return res.json() as Promise<{ id: string; amount: number; currency: string }>;
}

export async function createRazorpaySubscription(planId: string, totalCount = 10) {
  const res = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: authHeader() },
    body: JSON.stringify({
      plan_id: planId,
      total_count: totalCount,
      quantity: 1,
    }),
  });
  if (!res.ok) throw new Error(`Razorpay subscription failed: ${await res.text()}`);
  return res.json() as Promise<{ id: string; plan_id: string; status: string }>;
}

export function verifyRazorpayPayment(orderId: string, paymentId: string, signature: string): boolean {
  if (!KEY_SECRET) return false;
  const body = orderId + "|" + paymentId;
  const expected = crypto.createHmac("sha256", KEY_SECRET).update(body).digest("hex");
  return expected === signature;
}

export function verifyRazorpaySubscription(subscriptionId: string, paymentId: string, signature: string): boolean {
  if (!KEY_SECRET) return false;
  const body = paymentId + "|" + subscriptionId;
  const expected = crypto.createHmac("sha256", KEY_SECRET).update(body).digest("hex");
  return expected === signature;
}

export function verifyWebhookSignature(payload: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || KEY_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return expected === signature;
}
