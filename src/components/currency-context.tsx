"use client";

import { createContext, useContext, type ReactNode } from"react";

import { setCurrency } from"@/lib/utils";

const CurrencyCtx = createContext("Rs");

export function CurrencyProvider({ symbol, children }: { symbol: string; children: ReactNode }) {
  setCurrency(symbol);
 return <CurrencyCtx value={symbol}>{children}</CurrencyCtx>;
}

export function useCurrency() {
 return useContext(CurrencyCtx);
}
