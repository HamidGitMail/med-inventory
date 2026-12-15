"use server";
import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";
import { requireAccess } from"@/lib/auth";
import { ACCESS, MODULE } from"@/lib/modules";
import { reconcileStock as reconcile } from"@/lib/procedures";
import { field, issuesToErrors, stockReconcileSchema } from"@/lib/validation";

export type FormState = { status:"idle" |"error"; message?: string; errors?: Record<string, string[]> };
const idle: FormState = { status:"idle" };

export async function reconcileStock(_prev: FormState = idle, formData: FormData): Promise<FormState> {
 const session = await requireAccess(MODULE.STOCK, ACCESS.WRITE);
 const parsed = stockReconcileSchema.safeParse({
 itemId: field(formData,"itemId"),
 batch: field(formData,"batch"),
 newQty: field(formData,"newQty"),
 newUnits: field(formData,"newUnits") ||"0",
 });
 if (!parsed.success) return { status:"error", message:"Please fix the fields below.", errors: issuesToErrors(parsed.error.issues) };
 const result = await reconcile({ shopId: session.shopId, ...parsed.data });
 if (!result.ok) return { status:"error", message:"Stock could not be reconciled." };
 revalidatePath("/stock");
 revalidatePath("/items");
 redirect(`/stock?flash=${encodeURIComponent("Stock reconciled")}`);
}
