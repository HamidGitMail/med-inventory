"use client";

import { useActionState } from "react";
import { submitFormAction } from "@/lib/form-action";
import { ArrowRight, LockKeyhole, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { login, type LoginState } from "./actions";

const initialState: LoginState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <form onSubmit={submitFormAction(formAction)} className="space-y-4">
      <div>
        <Label htmlFor="loginName">Login name</Label>
        <div className="relative">
          <User
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="loginName"
            name="loginName"
            autoComplete="username"
            placeholder="admin"
            required
            className="pl-9"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="password">Password</Label>
        <div className="relative">
          <LockKeyhole
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
            required
            className="pl-9"
          />
        </div>
      </div>

      {state.error ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Signing inâ€¦" : "Sign in"}
        {!pending && <ArrowRight size={16} />}
      </Button>
    </form>
  );
}
