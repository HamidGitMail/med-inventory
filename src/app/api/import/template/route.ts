import { NextResponse } from "next/server";

import { requireSession } from "@/lib/auth";
import { buildTemplate } from "@/lib/excel";

type ColumnDef = { header: string; required: boolean; note: string; example: string };

const itemColumns: ColumnDef[] = [
  { header: "name", required: true, note: "Item name. Must be unique per shop.", example: "Paracetamol 500mg" },
  { header: "pack", required: false, note: "Pack size, e.g. 1*10", example: "1*10" },
  { header: "location", required: false, note: "Shelf or rack location", example: "Rack A3" },
  { header: "manufacturer", required: false, note: "Manufacturer or brand", example: "ABC Pharma" },
  { header: "description", required: false, note: "Free-text description", example: "" },
  { header: "group", required: false, note: "Item group name (must already exist)", example: "Tablets" },
  { header: "barcode", required: false, note: "Barcode. Must be unique if provided.", example: "8901234567890" },
  { header: "reorder_level", required: false, note: "Reorder alert threshold", example: "50" },
  { header: "batch", required: false, note: "Stock batch name (adds stock if qty > 0)", example: "B2024" },
  { header: "qty", required: false, note: "Stock quantity to add", example: "100" },
  { header: "units", required: false, note: "Number of units", example: "10" },
  { header: "mrp", required: false, note: "Maximum retail price", example: "12.50" },
  { header: "exp_date", required: false, note: "Expiry date in YYYY-MM-DD", example: "2025-12-31" },
];

const accountColumns: ColumnDef[] = [
  { header: "type", required: false, note: "CUSTOMER or DISTRIBUTOR. Defaults to CUSTOMER.", example: "CUSTOMER" },
  { header: "code", required: false, note: "Account code. Used to match existing accounts for update.", example: "C001" },
  { header: "first_name", required: true, note: "First name", example: "Rahul" },
  { header: "last_name", required: true, note: "Last name", example: "Sharma" },
  { header: "middle_name", required: false, note: "Middle name or initial", example: "" },
  { header: "salutation", required: false, note: "Mr, Mrs, Dr, etc.", example: "Mr" },
  { header: "parent", required: false, note: "Parent company or alias", example: "Sharma & Sons" },
  { header: "group", required: false, note: "Account group name (must already exist)", example: "Retailers" },
  { header: "phone", required: false, note: "Phone number", example: "011-23456789" },
  { header: "mobile", required: false, note: "Mobile number", example: "9876543210" },
  { header: "email", required: false, note: "Email address", example: "rahul@example.com" },
  { header: "address1", required: false, note: "Street address", example: "123 Main St" },
  { header: "city", required: false, note: "City", example: "Delhi" },
  { header: "state", required: false, note: "State", example: "Delhi" },
  { header: "zip", required: false, note: "PIN or ZIP code", example: "110001" },
  { header: "opening_balance", required: false, note: "Opening balance amount (>= 0)", example: "5000" },
  { header: "opening_date", required: false, note: "Opening balance date YYYY-MM-DD", example: "2024-01-01" },
  { header: "credit_days", required: false, note: "Credit period in days", example: "30" },
  { header: "gstin", required: false, note: "GSTIN / TIN number", example: "07AAACB1234F1Z5" },
  { header: "cst", required: false, note: "CST number", example: "" },
  { header: "licence", required: false, note: "Licence / registration number", example: "" },
  { header: "status", required: false, note: "ACTIVE, INACTIVE, or CLOSED. Defaults to ACTIVE.", example: "ACTIVE" },
  { header: "memo", required: false, note: "Notes", example: "" },
];

export async function GET(request: Request) {
  await requireSession();
  const url = new URL(request.url);
  const entity = url.searchParams.get("entity") ?? "";

  if (entity !== "items" && entity !== "accounts") {
    return new NextResponse("Unknown entity", { status: 400 });
  }

  const columns = entity === "items" ? itemColumns : accountColumns;
  const buffer = await buildTemplate(entity, columns);

  return new NextResponse(new Blob([buffer as BlobPart]), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${entity}-template.xlsx"`,
      "cache-control": "no-store",
    },
  });
}
