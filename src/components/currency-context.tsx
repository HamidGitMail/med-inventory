"use client";

import { createContext, useContext, type ReactNode } from "react";

const CurrencyCtx = createContext("Rs");

export function CurrencyProvider({ symbol, children }: { symbol: string; children: ReactNode }) {
  return <CurrencyCtx value={symbol}>{children}</CurrencyCtx>;
}

export function useCurrency() {
  return useContext(CurrencyCtx);
}
