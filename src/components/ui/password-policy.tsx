"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { evaluatePolicy, calcStrength, type PolicyRules, type Strength } from "@/lib/password-policy";

const colors: Record<Strength, string> = {
  "": "bg-gray-200",
  weak: "bg-rose-500",
  fair: "bg-orange-500",
  good: "bg-amber-400",
  strong: "bg-emerald-500",
};

export function PasswordPolicy({
  loginName = "",
  inputName = "newPassword",
}: {
  loginName?: string;
  inputName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [rules, setRules] = useState<PolicyRules>({ minLength: false, maxLength: true, complexity: false, noName: true });
  const [strength, setStrength] = useState<{ level: Strength; label: string }>({ level: "", label: "" });
  const [typed, setTyped] = useState(false);

  const evaluate = useCallback((pw: string) => {
    if (!typed && pw) setTyped(true);
    setRules(evaluatePolicy(pw, loginName));
    setStrength(calcStrength(pw, loginName));
  }, [loginName, typed]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const form = el.closest("form");
    if (!form) return;
    const input = form.querySelector<HTMLInputElement>(`input[name="${inputName}"]`);
    if (!input) return;
    const handler = () => evaluate(input.value);
    input.addEventListener("input", handler);
    return () => input.removeEventListener("input", handler);
  }, [inputName, evaluate]);

  const level = strength.level === "weak" ? 1 : strength.level === "fair" ? 2 : strength.level === "good" ? 3 : strength.level === "strong" ? 4 : 0;

  return (
    <div ref={ref} className={typed ? "mt-2 space-y-2" : ""}>
      {typed && (
        <>
          <div className="flex items-center gap-2">
            <div className="flex flex-1 gap-1">
              {[1, 2, 3, 4].map((s) => (
                <div
                  key={s}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${s <= level ? colors[strength.level] : "bg-gray-200"}`}
                />
              ))}
            </div>
            {strength.label && (
              <span className="text-xs font-medium text-[var(--text-muted)]">{strength.label}</span>
            )}
          </div>
          <ul className="space-y-0.5 text-xs">
            <Rule ok={rules.minLength} label="At least 8 characters" />
            <Rule ok={rules.maxLength} label="At most 128 characters" />
            <Rule ok={rules.complexity} label="3 of 4: uppercase, lowercase, number, special" />
            {loginName && <Rule ok={rules.noName} label="Does not contain your login name" />}
          </ul>
        </>
      )}
    </div>
  );
}

function Rule({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`flex items-center gap-1.5 ${ok ? "text-emerald-600" : "text-[var(--text-muted)]"}`}>
      <span className="text-[10px]">{ok ? "✓" : "○"}</span>
      {label}
    </li>
  );
}
