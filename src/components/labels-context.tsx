"use client";

import { createContext, useContext, type ReactNode } from"react";

import { DEFAULT_LABELS } from"@/lib/labels";

export type LabelMap = {
 ITEM: string;
 CODE: string;
 MARKUP: string;
 MARKUPAMOUNT: string;
 HSNCODE: string;
};

const defaults: LabelMap = DEFAULT_LABELS;

const LabelsCtx = createContext<LabelMap>(defaults);

export function LabelsProvider({ labels, children }: { labels: Partial<LabelMap>; children: ReactNode }) {
 const merged: LabelMap = { ...defaults, ...labels };
 return <LabelsCtx value={merged}>{children}</LabelsCtx>;
}

export function useLabels() {
 return useContext(LabelsCtx);
}

export { defaults as labelDefaults };
