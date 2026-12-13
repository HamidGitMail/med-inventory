import "server-only";

export function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function money(value: unknown) {
  const n = Number(value ?? 0);
  return `Rs ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function dateStr(value: unknown) {
  if (!value) return "—";
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export type PrintOptions = {
  paper?: "a4" | "thermal";
  toolbarExtra?: string;
};

const baseCss = `
  body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#0f172a;margin:24px;line-height:1.35}
  h1{font-size:22px;margin:0 0 4px} h2{font-size:14px;margin:0 0 12px;color:#475569;font-weight:500}
  .shop{display:flex;gap:14px;align-items:center}.logo{height:56px;max-width:140px;object-fit:contain}
  .meta{display:flex;flex-wrap:wrap;gap:8px 24px;margin:12px 0 18px;font-size:13px}
  .meta span{color:#64748b} table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{padding:8px 6px;border-bottom:1px solid #e2e8f0;vertical-align:top} th{text-align:left;color:#475569;font-size:11px;text-transform:uppercase;letter-spacing:.04em}
  .right{text-align:right} .totals{margin-top:16px;margin-left:auto;max-width:320px;font-size:13px}
  .totals div{display:flex;justify-content:space-between;padding:4px 0} .totals .grand{font-weight:700;border-top:1px solid #cbd5e1;margin-top:6px;padding-top:8px;font-size:15px}
  .muted{color:#64748b} .badge{display:inline-block;padding:2px 8px;border-radius:999px;background:#f1f5f9;font-size:11px}
  .footer{margin-top:18px;font-size:12px;color:#64748b;text-align:center}
  @media print{body{margin:0}.no-print{display:none}}
  .toolbar{margin-bottom:16px}.toolbar button,.toolbar a{font:inherit;font-size:13px;padding:8px 12px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;margin-right:8px;text-decoration:none;color:#0f172a}
`;

const thermalCss = `
  @page{size:80mm auto;margin:3mm}
  body{margin:0;width:74mm;font-size:11px}
  h1{font-size:14px} h2{font-size:11px}
  .meta{font-size:11px;gap:3px 10px;margin:8px 0 10px} .logo{height:36px}
  table{font-size:10px} th,td{padding:3px 2px}
  .totals{max-width:none;font-size:11px} .totals .grand{font-size:13px}
  .footer{font-size:10px}
`;

export function printPage(title: string, body: string, options: PrintOptions = {}) {
  const css = options.paper === "thermal" ? `${baseCss}${thermalCss}` : baseCss;
  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(title)}</title>
<style>${css}</style></head><body>
<div class="toolbar no-print"><button onclick="window.print()">Print / Save as PDF</button>${options.toolbarExtra ?? ""}<a href="javascript:window.close()">Close</a></div>
${body}
<script>window.addEventListener('load',()=>{setTimeout(()=>window.print(),250)});</script>
</body></html>`;
}

export function shopHeader(shop: {
  name: string;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  gstin?: string | null;
  greeting?: string | null;
  hasLogo: boolean;
}) {
  const address = [shop.address, shop.city].filter(Boolean).join(", ");
  return `<div class="shop">${shop.hasLogo ? '<img class="logo" src="/api/shop-logo" alt="" />' : ""}<div>
    <h1>${escapeHtml(shop.name)}</h1>
    ${address ? `<div class="muted">${escapeHtml(address)}</div>` : ""}
    ${shop.phone ? `<div class="muted">Phone ${escapeHtml(shop.phone)}</div>` : ""}
    ${shop.gstin ? `<div class="muted">GSTIN ${escapeHtml(shop.gstin)}</div>` : ""}
  </div></div>`;
}

export function partyRows(
  party:
    | {
        address1?: string | null;
        city?: string | null;
        state?: string | null;
        zip?: string | null;
        phone?: string | null;
        mobile?: string | null;
      }
    | null
    | undefined,
  quick?: { address?: string | null; phone?: string | null } | null
) {
  const address =
    quick?.address || [party?.address1, party?.city, party?.state, party?.zip].filter(Boolean).join(", ");
  const phone = quick?.phone || [party?.phone, party?.mobile].filter(Boolean).join(" / ");
  return [
    address ? `<div><span>Address:</span> ${escapeHtml(address)}</div>` : "",
    phone ? `<div><span>Phone:</span> ${escapeHtml(phone)}</div>` : "",
  ].join("");
}
