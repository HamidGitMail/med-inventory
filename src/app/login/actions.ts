"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createSession } from "@/lib/auth";
import { loginLookup } from "@/lib/procedures";

export type LoginState = {
  error?: string;
};

const loginSchema = z.object({
  loginName: z.string().trim().min(1, "Enter your login name."),
  password: z.string().min(1, "Enter your password."),
});

export async function login(
  _prev: LoginState,
  formData: FormData
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    loginName: String(formData.get("loginName") ?? ""),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    return { error: "Enter your login name and password." };
  }

  const user = await loginLookup(parsed.data.loginName);

  const passwordOk = user
    ? await bcrypt.compare(parsed.data.password, user.password_hash)
    : false;

  if (!user || !user.is_active || !passwordOk) {
    return { error: "Invalid login name or password." };
  }

  await createSession({
    userId: user.user_id,
    shopId: user.shop_id,
    role: user.role,
    loginName: user.login_name,
  });

  redirect("/dashboard");
}
