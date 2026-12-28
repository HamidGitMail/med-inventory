import { NextResponse } from "next/server";

import { requireAccess } from "@/lib/auth";
import { ACCESS, MODULE } from "@/lib/modules";
import { getSettings, gstr3bSummary } from "@/lib/procedures";

const dateParam = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

const r2 = (n: number) => Math.round(n * 100) / 100;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const session = await requireAccess(MODULE.REPORTS, ACCESS.READ);
  const from = dateParam(url.searchParams.get("from"));
  const to = dateParam(url.searchParams.get("to"));
  if (!from || !to) return NextResponse.json({ error: "from and to date params required" }, { status: 400 });

  const [summary, settings] = await Promise.all([
    gstr3bSummary(session.shopId, from, to),
    getSettings(session.shopId),
  ]);

  const payload = {
    gstin: settings?.gst_tin_number ?? "",
    ret_period: from.slice(0, 7).replace("-", ""),
    "3.1": {
      description: "Outward taxable supplies (other than zero rated, nil rated and exempted)",
      taxable_value: r2(summary.outward_taxable),
      igst: r2(summary.outward_igst),
      cgst: r2(summary.outward_cgst),
      sgst: r2(summary.outward_sgst),
      cess: 0,
    },
    "4": {
      description: "Eligible ITC",
      "4A": {
        description: "ITC Available — Import of goods, Import of services, Inward supplies (ISD), All other ITC",
        igst: r2(summary.inward_igst),
        cgst: r2(summary.inward_cgst),
        sgst: r2(summary.inward_sgst),
        cess: 0,
      },
      "4B": {
        description: "ITC Reversed — As per rules 42 & 43, Others",
        igst: 0, cgst: 0, sgst: 0, cess: 0,
      },
      net_itc: {
        igst: r2(summary.inward_igst),
        cgst: r2(summary.inward_cgst),
        sgst: r2(summary.inward_sgst),
        cess: 0,
      },
    },
    "5": {
      description: "Tax payable and paid",
      tax_payable: {
        igst: r2(summary.net_igst),
        cgst: r2(summary.net_cgst),
        sgst: r2(summary.net_sgst),
        cess: 0,
      },
      total_payable: r2(summary.net_tax),
    },
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="GSTR3B_${from}_${to}.json"`,
    },
  });
}
