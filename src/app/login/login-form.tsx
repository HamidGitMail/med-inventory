"use client";

import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { ArrowRight, LockKeyhole, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm({ defaultLoginName = "" }: { defaultLoginName?: string }) {
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-5">
      <div>
        <Label htmlFor="loginName">Login name</Label>
        <div className="relative">
          <User
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="loginName"
            name="loginName"
            autoComplete="username"
            placeholder="admin"
            defaultValue={defaultLoginName}
            required
            className="pl-10"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <LockKeyhole
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            required
            className="pl-10"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          name="remember"
          defaultChecked={Boolean(defaultLoginName)}
          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
        />
        Remember my login name
      </label>

      {state.error ? (
        <p className="rounded-xl border border-rose-200/70 bg-rose-50/80 px-3 py-2 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full py-3">
        {pending ? "Signing in…" : "Sign in"}
        {!pending && <ArrowRight size={16} />}
      </Button>
    </form>
  );
}
