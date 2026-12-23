"use server";

import bcrypt from"bcryptjs";
import { revalidatePath } from"next/cache";
import { redirect } from"next/navigation";

import { requireSession } from"@/lib/auth";
import type { SimpleFormState } from"@/lib/form-state";
import { policyError } from"@/lib/password-policy";
import { loginLookup, setUserPassword } from"@/lib/procedures";
import { field } from"@/lib/validation";

/** A signed-in user changes their own password by confirming the current one. */
export async function changeMyPassword(_prev: SimpleFormState, formData: FormData): Promise<SimpleFormState> {
 const session = await requireSession();
 const current = field(formData,"currentPassword");
 const next = field(formData,"newPassword");
 const confirm = field(formData,"confirmPassword");

 if (!current) return { status:"error", message:"Enter your current password." };
 if (next !== confirm) return { status:"error", message:"The new passwords do not match." };
 if (next === current) return { status:"error", message:"Choose a password different from the current one." };
 const pwErr = policyError(next, session.loginName);
 if (pwErr) return { status:"error", message: pwErr };

 const user = await loginLookup(session.loginName);
 const valid = user ? await bcrypt.compare(current, user.password_hash) : false;
 if (!valid) return { status:"error", message:"The current password is not correct." };

 const result = await setUserPassword(session.shopId, session.userId, await bcrypt.hash(next, 12));
 revalidatePath("/account");
 if (!result.ok) return { status:"error", message:"The password could not be changed." };

 redirect("/account?flash=Password%20changed");
}
