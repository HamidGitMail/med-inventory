"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

type HelpState = { open: boolean; toggle: () => void; close: () => void };

const Ctx = createContext<HelpState>({ open: false, toggle() {}, close() {} });

export function HelpProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((v) => !v), []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "F1") {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return <Ctx value={{ open, toggle, close }}>{children}</Ctx>;
}

export function useHelp() {
  return useContext(Ctx);
}
