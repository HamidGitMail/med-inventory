"use client";

import { useActionState } from "react";
import { ArrowRight, LockKeyhole, User } from "lucide-react";
import * as yup from "yup";

import { Button } from "@/components/ui/button";
import { Field, Input, RequiredFieldsNote } from "@/components/ui/form-controls";
import { AppForm, bind, fieldError, useServerForm } from "@/components/ui/app-form";
import { login, type LoginState } from "./actions";

const schema = yup.object({
  loginName: yup.string().trim().required("Login name is required"),
  password: yup.string().required("Password is required"),
  remember: yup.boolean(),
});

type Values = yup.InferType<typeof schema>;

export function LoginForm({ defaultLoginName = "" }: { defaultLoginName?: string }) {
  const [state, formAction] = useActionState(login, {} as LoginState);

  const form = useServerForm<Values>({
    initialValues: {
      loginName: defaultLoginName,
      password: "",
      remember: Boolean(defaultLoginName),
    },
    validationSchema: schema,
    action: formAction,
    state: { status: state.error ? "error" : "idle", message: state.error },
    validateOnMount: true,
  });

  return (
    <AppForm form={form} className="space-y-5" data-guide="login-form">
      <RequiredFieldsNote />
      <Field label="Login name" htmlFor="loginName" error={fieldError(form, "loginName")} required>
        <div className="relative">
          <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input {...bind(form, "loginName")} autoComplete="username" placeholder="admin" className="pl-10" />
        </div>
      </Field>

      <Field label="Password" htmlFor="password" error={fieldError(form, "password")} required>
        <div className="relative">
          <LockKeyhole size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input {...bind(form, "password")} type="password" autoComplete="current-password" placeholder="Enter your password" className="pl-10" />
        </div>
      </Field>

      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input
          type="checkbox"
          name="remember"
          checked={Boolean(form.values.remember)}
          onChange={form.handleChange}
          onBlur={form.handleBlur}
          className="h-4 w-4 rounded border-[var(--border)] text-[var(--color-teal)] focus:ring-[var(--color-teal)]"
        />
        Remember my login name
      </label>

      {state.error ? (
        <p role="alert" className="rounded-[var(--radius-sm)] border border-rose-200/70 bg-rose-50/80 px-3 py-2 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={form.isSubmitting || !form.isValid} className="w-full py-3">
        {form.isSubmitting ? "Signing in..." : "Sign in"}
        {!form.isSubmitting && <ArrowRight size={16} />}
      </Button>
    </AppForm>
  );
}

