"use server";
import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import {
 ensureQuickAccount,
 getItem,
 itemLastCost,
 reconcileStock as reconcile,
 saveBill as saveBillProcedure,
 saveExpenseLog,
 saveInvoice as saveInvoiceProcedure,
} from"@/lib/procedures";
import { field, issuesToErrors, stockReconcileSchema } from"@/lib/validation";
import { prisma } from "@/lib/db";

export type FormState = { status:"idle" |"error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status:"idle" };

function todayIso() {
 const now = new Date();
 const pad = (v: number) => String(v).padStart(2,"0");
 return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function getItemMrp(shopId: string, itemId: string, batch: string) {
 const rows = await prisma.$queryRaw<{ mrp: unknown }[]>`
  select s.mrp from "ItemStock" s
  where s."shopId" = ${shopId} and s."itemId" = ${itemId}
    and ((s.batch is null and ${batch} = '') or s.batch = ${batch})
    and s.mrp is not null
  order by s."updatedAt" desc limit 1
 `;
 return Number(rows[0]?.mrp ?? 0);
}

export async function reconcileStock(_prev: FormState = idle, formData: FormData): Promise<FormState> {
 const session = await requireAccess(MODULE.STOCK, ACCESS.WRITE);
 const parsed = stockReconcileSchema.safeParse({
  itemId: field(formData,"itemId"),
  batch: field(formData,"batch"),
  newQty: field(formData,"newQty"),
  newUnits: field(formData,"newUnits") ||"0",
  reason: field(formData,"reason") || "adjust",
 });
 if (!parsed.success) return { status:"error", message:"Please fix the fields below.", errors: issuesToErrors(parsed.error.issues) };

 const { itemId, batch: rawBatch, newQty, newUnits, reason } = parsed.data;

 const item = await getItem(session.shopId, itemId);
 if (!item) return { status:"error", message:"Item not found." };

 // Resolve batch: if user didn't specify, use the item's only batch
 let batch = rawBatch;
 if (!batch) {
  const batchRows = await prisma.$queryRaw<{ batch: string | null }[]>`
   select distinct s.batch from "ItemStock" s
   where s."shopId" = ${session.shopId} and s."itemId" = ${itemId}
  `;
  if (batchRows.length === 1) batch = batchRows[0].batch ?? "";
 }

 // Read batch-level stock BEFORE reconciling
 const stockRows = await prisma.$queryRaw<{ qty: unknown }[]>`
  select coalesce(s.qty, 0) as qty from "ItemStock" s
  where s."shopId" = ${session.shopId} and s."itemId" = ${itemId}
    and ((s.batch is null and ${batch} = '') or s.batch = ${batch})
  order by s."updatedAt" desc limit 1
 `;
 const oldQty = Number(stockRows[0]?.qty ?? 0);
 const delta = newQty - oldQty;

 console.log("[reconcile]", { itemName: item.name, batch, oldQty, newQty, delta, reason, rawReason: formData.get("reason") });

 // Reconcile the stock
 const result = await reconcile({ shopId: session.shopId, itemId, batch, newQty, newUnits });
 if (!result.ok) return { status:"error", message:"Stock could not be reconciled." };

 const absDelta = Math.abs(delta);
 const today = todayIso();
 let docCreated = "";

 try {
  if (reason === "sold" && delta < 0) {
   const mrp = await getItemMrp(session.shopId, itemId, batch);
   const amount = Math.round(mrp * absDelta * 100) / 100;
   console.log("[reconcile] sold path", { mrp, amount, absDelta });
   if (amount <= 0) {
    return { status: "error", message: `Stock reconciled, but could not create invoice — MRP is ${mrp}. Set the item MRP first.` };
   }
   const accountId = await ensureQuickAccount(session.shopId, true);
   console.log("[reconcile] quick customer account", accountId);
   if (!accountId) {
    return { status: "error", message: "Stock reconciled, but Quick Customer account could not be created." };
   }
   const invoiceResult = await saveInvoiceProcedure({
    shopId: session.shopId,
    accountId,
    invoiceType: 3,
    invoiceDate: today,
    memo: `Stock reconciliation: ${item.name}${batch ? ` (${batch})` : ""} × ${absDelta}`,
    client: "",
    lines: [],
    amountPaid: 0,
    payMethod: 1,
    receiptNo: "",
    amount,
   });
   console.log("[reconcile] invoice result", invoiceResult);
   docCreated = "manual invoice";

  } else if (reason === "lost" && delta < 0) {
   const costRate = await itemLastCost(session.shopId, item.name, batch);
   const amount = Math.round(costRate * absDelta * 100) / 100;
   console.log("[reconcile] lost path", { costRate, amount, absDelta });
   if (amount <= 0) {
    return { status: "error", message: `Stock reconciled, but could not create expense — purchase cost is ${costRate}. No bill found for this item.` };
   }
   const expenseResult = await saveExpenseLog({
    shopId: session.shopId,
    expense: "Stock Loss",
    description: `${item.name}${batch ? ` (${batch})` : ""} × ${absDelta} — reconciliation`,
    entryDate: today,
    discount: 0,
    markup: 0,
    rate: costRate,
    qty: absDelta,
   });
   console.log("[reconcile] expense result", expenseResult);
   docCreated = "expense";

  } else if (reason === "newstock" && delta > 0) {
   const costRate = await itemLastCost(session.shopId, item.name, batch);
   const rate = costRate > 0 ? costRate : (await getItemMrp(session.shopId, itemId, batch));
   const amount = Math.round(rate * absDelta * 100) / 100;
   console.log("[reconcile] newstock path", { costRate, rate, amount, absDelta });
   if (amount <= 0) {
    return { status: "error", message: "Stock reconciled, but could not create bill — no purchase rate or MRP found." };
   }
   const accountId = await ensureQuickAccount(session.shopId, false);
   console.log("[reconcile] quick distributor account", accountId);
   if (!accountId) {
    return { status: "error", message: "Stock reconciled, but Quick Distributor account could not be created." };
   }
   const billResult = await saveBillProcedure({
    shopId: session.shopId,
    accountId,
    billNumber: `RECON-${Date.now()}`,
    billType: 3,
    billDate: today,
    memo: `Stock reconciliation: ${item.name}${batch ? ` (${batch})` : ""} × ${absDelta}`,
    client: "",
    lines: [],
    amountPaid: 0,
    payMethod: 1,
    receiptNo: "",
    amount,
   });
   console.log("[reconcile] bill result", billResult);
   docCreated = "manual bill";

  } else {
   console.log("[reconcile] no document path", { reason, delta });
  }
 } catch (err) {
  console.error("[reconcile] document creation failed", err);
  return { status: "error", message: `Stock reconciled, but document creation failed: ${err instanceof Error ? err.message : String(err)}` };
 }

 revalidatePath("/stock");
 revalidatePath("/items");
 revalidatePath("/invoices");
 revalidatePath("/bills");
 revalidatePath("/expenses");
 const flash = docCreated ? `Stock reconciled — ${docCreated} created` : "Stock reconciled";
 redirect(`/stock?flash=${encodeURIComponent(flash)}`);
}
