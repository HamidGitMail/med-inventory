import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";

export async function GET() {
  await requireSession();

  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION ?? "centralindia";
  if (!key) return NextResponse.json({ error: "Azure Speech not configured" }, { status: 503 });

  const res = await fetch(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, {
    method: "POST",
    headers: { "Ocp-Apim-Subscription-Key": key, "Content-Type": "application/x-www-form-urlencoded" },
  });

  if (!res.ok) return NextResponse.json({ error: "Token fetch failed" }, { status: 502 });

  const token = await res.text();
  return NextResponse.json({ token, region });
}
