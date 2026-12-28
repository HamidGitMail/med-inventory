"use client";

import { useActionState, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form-controls";

import { subscribe, type SubscribeState } from "./actions";

declare global {
  interface Window {
    Razorpay: any;
  }
}

async function loadRazorpayScript() {
  if (document.querySelector('script[src*="razorpay"]')) return;
  const s = document.createElement("script");
  s.src = "https://checkout.razorpay.com/v1/checkout.js";
  document.head.appendChild(s);
  await new Promise((resolve) => { s.onload = resolve; });
}

export function SubscribeForm({
  planKey,
  planName,
  amount,
  isLoggedIn,
}: {
  planKey: string;
  planName: string;
  amount: number;
  isLoggedIn: boolean;
}) {
  const [state, formAction, pending] = useActionState<SubscribeState, FormData>(subscribe, { status: "idle" });
  const [paying, setPaying] = useState(false);

  const displayAmount = planKey === "trial" ? 1 : amount / 100;
  const ctaLabel = planKey === "trial"
    ? "Pay ₹1 to verify & start trial"
    : planKey === "yearly"
    ? `Subscribe ₹${displayAmount.toLocaleString("en-IN")}/yr (auto-renew)`
    : `Pay ₹${displayAmount.toLocaleString("en-IN")} & create shop`;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);

    setPaying(true);
    try {
      const res = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planKey }),
      });
      const data = await res.json();
      if (data.error) {
        setPaying(false);
        return;
      }

      await loadRazorpayScript();

      if (data.type === "subscription") {
        const options = {
          key: data.key,
          subscription_id: data.subscription_id,
          name: "MedStock",
          description: `${planName} — auto-renewing`,
          handler: (response: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }) => {
            fd.set("razorpayPaymentId", response.razorpay_payment_id);
            fd.set("razorpaySubscriptionId", response.razorpay_subscription_id);
            fd.set("razorpaySignature", response.razorpay_signature);
            formAction(fd);
            setPaying(false);
          },
          prefill: {
            name: fd.get("shopName") as string,
            email: fd.get("email") as string,
            contact: fd.get("phone") as string,
          },
          theme: { color: "#1A7A6E" },
          modal: { ondismiss: () => setPaying(false) },
        };
        new window.Razorpay(options).open();
      } else {
        const options = {
          key: data.key,
          amount: data.amount,
          currency: "INR",
          name: "MedStock",
          description: planKey === "trial" ? "₹1 card verification" : `${planName} subscription`,
          order_id: data.id,
          handler: (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
            fd.set("razorpayPaymentId", response.razorpay_payment_id);
            fd.set("razorpayOrderId", response.razorpay_order_id);
            fd.set("razorpaySignature", response.razorpay_signature);
            formAction(fd);
            setPaying(false);
          },
          prefill: {
            name: fd.get("shopName") as string,
            email: fd.get("email") as string,
            contact: fd.get("phone") as string,
          },
          theme: { color: "#1A7A6E" },
          modal: { ondismiss: () => setPaying(false) },
        };
        new window.Razorpay(options).open();
      }
    } catch {
      setPaying(false);
    }
  }

  const busy = pending || paying;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input type="hidden" name="plan" value={planKey} />

      {state.status === "error" ? (
        <p className="rounded-[var(--radius-sm)] border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {state.message}
        </p>
      ) : null}

      {planKey === "trial" ? (
        <p className="rounded-[var(--radius-sm)] border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          A ₹1 charge verifies your payment method. Your 14-day trial is completely free after that.
        </p>
      ) : null}

      {planKey === "yearly" ? (
        <p className="rounded-[var(--radius-sm)] border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800">
          Auto-renewing subscription. You can cancel anytime from your account settings.
        </p>
      ) : null}

      {!isLoggedIn ? (
        <>
          <Field label="Your name" htmlFor="ownerName" required>
            <Input name="ownerName" required placeholder="Full name" maxLength={120} />
          </Field>
          <Field label="Email" htmlFor="email" required>
            <Input name="email" type="email" required placeholder="you@example.com" maxLength={120} />
          </Field>
          <Field label="Phone" htmlFor="phone" required>
            <Input name="phone" type="tel" required placeholder="10-digit mobile" maxLength={15} />
          </Field>
          <Field label="Choose a login username" htmlFor="loginName" required>
            <Input name="loginName" required placeholder="e.g. myshop" maxLength={60} />
          </Field>
          <Field label="Password" htmlFor="password" required>
            <Input name="password" type="password" required placeholder="Min 6 characters" minLength={6} maxLength={120} />
          </Field>
        </>
      ) : null}

      <Field label="Shop name" htmlFor="shopName" required>
        <Input name="shopName" required placeholder="Your shop / pharmacy name" maxLength={120} />
      </Field>
      <Field label="City" htmlFor="city">
        <Input name="city" placeholder="City" maxLength={80} />
      </Field>

      <Button type="submit" variant="primary" className="w-full" disabled={busy}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : null}
        {ctaLabel}
      </Button>
    </form>
  );
}
