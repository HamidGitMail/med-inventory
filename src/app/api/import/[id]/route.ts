import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** GET: poll a single import job's progress. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;

  const job = await prisma.importJob.findFirst({
    where: { id, shopId: session.shopId },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json(job);
}
