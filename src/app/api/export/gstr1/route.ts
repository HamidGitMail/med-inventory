import { NextResponse } from"next/server";

import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { gstr1B2b, gstr1B2c, gstr1Hsn, getSettings } from"@/lib/procedures";

const dateParam = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

export async function GET(request: Request) {
 const url = new URL(request.url);
 const session = await requireAccess(MODULE.REPORTS, ACCESS.READ);
 const from = dateParam(url.searchParams.get("from"));
 const to = dateParam(url.searchParams.get("to"));
 if (!from || !to) return NextResponse.json({ error:"from and to date params required" }, { status: 400 });

 const [b2b, b2c, hsn, settings] = await Promise.all([
   gstr1B2b(session.shopId, from, to),
   gstr1B2c(session.shopId, from, to),
   gstr1Hsn(session.shopId, from, to),
   getSettings(session.shopId),
 ]);

 const payload = {
   gstin: settings?.gst_tin_number ?? "",
   fp: from.slice(0, 7).replace("-",""),
   b2b: b2b.map((r) => ({
     ctin: r.buyer_gstin,
     inv: [{
       inum: String(r.invoice_number),
       idt: fmt(r.invoice_date),
       val: Number(r.invoice_value),
       pos: r.place_of_supply,
       rchrg: r.reverse_charge,
       itms: [{ num: 1, itm_det: { hsn_sc: r.hsn_code, txval: Number(r.taxable_value), irt: Number(r.igst), crt: Number(r.cgst), srt: Number(r.sgst), rt: Number(r.gst_rate) } }],
     }],
   })),
   b2cs: b2c.map((r) => ({
     pos: r.place_of_supply,
     typ: "OE",
     txval: Number(r.taxable_value),
     irt: Number(r.igst),
     crt: Number(r.cgst),
     srt: Number(r.sgst),
     rt: Number(r.gst_rate),
   })),
   hsn: { data: hsn.map((r) => ({
     hsn_sc: r.hsn_code,
     desc: r.description,
     uqc: r.uqc,
     qty: Number(r.total_qty),
     txval: Number(r.taxable_value),
     iamt: Number(r.igst),
     camt: Number(r.cgst),
     samt: Number(r.sgst),
     val: Number(r.total_value),
   })) },
 };

 return new NextResponse(JSON.stringify(payload, null, 2), {
   headers: {
     "Content-Type":"application/json",
     "Content-Disposition":`attachment; filename="GSTR1_${from}_${to}.json"`,
   },
 });
}

function fmt(d: Date | string) {
 const dt = new Date(d);
 return `${String(dt.getDate()).padStart(2,"0")}-${String(dt.getMonth() + 1).padStart(2,"0")}-${dt.getFullYear()}`;
}
