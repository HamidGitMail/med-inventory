"use client";

import { createContext, useContext, type ReactNode } from"react";

export type LabelMap = {
 ITEM: string;
 CODE: string;
 MARKUP: string;
 MARKUPAMOUNT: string;
 HSNCODE: string;
};

const defaults: LabelMap = {
 ITEM: "Item",
 CODE: "Batch",
 MARKUP: "Markup",
 MARKUPAMOUNT: "Markup Amount",
 HSNCODE: "HSN Code",
};

const LabelsCtx = createContext<LabelMap>(defaults);

export function LabelsProvider({ labels, children }: { labels: Partial<LabelMap>; children: ReactNode }) {
 const merged: LabelMap = { ...defaults, ...labels };
 return <LabelsCtx value={merged}>{children}</LabelsCtx>;
}

export function useLabels() {
 return useContext(LabelsCtx);
}

export { defaults as labelDefaults };
