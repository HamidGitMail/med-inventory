"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from"react";
import { usePathname, useRouter } from"next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleHelp,
  Compass,
  ListChecks,
  Route,
  X,
} from"lucide-react";

import { cn } from"@/lib/utils";
import { globalTour, guideForPath } from"./guide-data";

type Mode ="screen" |"global";
type Highlight = { top: number; left: number; width: number; height: number };

const DISMISSED_KEY = "hb-guide-dismissed";
const NEVER_SHOW_KEY = "hb-guide-never";

function getDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

function setDismissed(path: string) {
  const set = getDismissed();
  set.add(path);
  localStorage.setItem(DISMISSED_KEY, JSON.stringify([...set]));
}

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("screen");
  const [stepIndex, setStepIndex] = useState(0);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [autoOffered, setAutoOffered] = useState(false);
  const [neverShow, setNeverShow] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(NEVER_SHOW_KEY) === "1") setNeverShow(true);
  }, []);

  const screenGuide = useMemo(() => guideForPath(pathname), [pathname]);
  const steps = mode ==="global" ? globalTour : screenGuide.steps;
  const clampedIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const step = steps[clampedIndex];
  const current = step ? clampedIndex + 1 : 0;
  const total = steps.length;
  const activeHighlight = open && step?.target ? highlight : null;
  const launchRef = useRef<HTMLButtonElement>(null);

  const dismiss = useCallback(() => {
  const root = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  setDismissed(root);
  setOpen(false);
  }, [pathname]);

  const dismissForever = useCallback(() => {
  localStorage.setItem(NEVER_SHOW_KEY, "1");
  setNeverShow(true);
  setOpen(false);
  }, []);

  useEffect(() => {
  function onKey(event: KeyboardEvent) {
  if (event.key ==="Escape") dismiss();
  }
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
  }, [dismiss]);

  useEffect(() => {
  if (open || autoOffered || neverShow) return;
  const root = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  if (getDismissed().has(root)) return;
  const timer = window.setTimeout(() => {
  setMode("screen");
  setStepIndex(0);
  setOpen(true);
  setAutoOffered(true);
  }, 800);
  return () => window.clearTimeout(timer);
  }, [pathname, open, autoOffered, neverShow]);

  useEffect(() => {
  if (!open || !step?.target) return;

  const selector = `[data-guide="${step.target}"]`;
  let cancelled = false;

  function locate() {
  const node = document.querySelector(selector);
  if (!node) {
  if (!cancelled) setHighlight(null);
  return;
  }
  const rect = node.getBoundingClientRect();
  if (!cancelled) {
  setHighlight({ top: rect.top, left: rect.left, width: rect.width, height: rect.height });
  }
  }

  const timer = window.setTimeout(() => {
  document.querySelector(selector)?.scrollIntoView({ behavior:"smooth", block:"center" });
  locate();
  }, 90);

  window.addEventListener("resize", locate);
  window.addEventListener("scroll", locate, true);
  return () => {
  cancelled = true;
  window.clearTimeout(timer);
  window.removeEventListener("resize", locate);
  window.removeEventListener("scroll", locate, true);
  };
  }, [open, step?.id, step?.target, pathname]);

  const goTo = useCallback((index: number) => {
  const next = steps[index];
  if (!next) return;
  setStepIndex(index);
  if (next.href && next.href !== pathname) router.push(next.href);
  }, [steps, pathname, router]);

  function start(nextMode: Mode) {
  setMode(nextMode);
  setStepIndex(0);
  setOpen(true);
  const first = nextMode ==="global" ? globalTour[0] : undefined;
  if (first?.href && first.href !== pathname) router.push(first.href);
  }

  function next() {
  if (current >= total) {
  setOpen(false);
  return;
  }
  goTo(current);
  }

  if (neverShow) return <>{children}</>;

  return (
  <>
  {children}

  <button
  ref={launchRef}
  type="button"
  onClick={() => { if (open) dismiss(); else setOpen(true); }}
  aria-expanded={open}
  aria-label="Open walk me guide"
  className={cn(
  "fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text)] shadow-lift transition-all hover:-translate-y-px hover:border-[var(--color-teal)] hover:text-[var(--color-teal)]",
  open &&"border-[var(--color-teal)] text-[var(--color-teal)]"
  )}
  >
  {open ? <X size={16} /> : <Compass size={16} />}
  <span className="hidden sm:inline">{open ?"Close guide" :"Walk me"}</span>
  </button>

  {open ? (
  <>
  {activeHighlight ? (
  <div className="pointer-events-none fixed inset-0 z-[60]" aria-hidden>
  <div
  className="absolute rounded-[var(--radius)] border-2 border-[var(--color-teal)] shadow-[0_0_0_9999px_rgba(9,22,20,.5)] transition-[top,left,width,height] duration-200"
  style={{
  top: Math.max(8, activeHighlight.top - 8),
  left: Math.max(8, activeHighlight.left - 8),
  width: activeHighlight.width + 16,
  height: activeHighlight.height + 16,
  }}
  />
  </div>
  ) : null}

  <div
  role="dialog"
  aria-label="Walk me guide"
  className="fixed bottom-[4.75rem] right-4 z-[70] w-[min(94vw,390px)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] shadow-heavy md:right-5"
  >
  <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] bg-[var(--card-head)] px-4 py-3">
  <div className="flex min-w-0 items-start gap-2.5">
  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--color-teal)]/10 text-[var(--color-teal)]">
  <Compass size={17} />
  </span>
  <div className="min-w-0">
  <p className="text-[13px] font-semibold leading-tight text-[var(--text)]">Walk me through MedStock</p>
  <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">
  {mode ==="global" ?"The full workflow, in order" : screenGuide.label}
  </p>
  </div>
  </div>
  <button
  type="button"
  onClick={dismiss}
  aria-label="Close guide"
  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--row-hover)] hover:text-[var(--text)]"
  >
  <X size={16} />
  </button>
  </div>

  <div className="flex gap-1 border-b border-[var(--border)] px-4 pt-2">
  <button
  type="button"
  onClick={() => start("screen")}
  className={cn(
  "flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-[12px] font-semibold transition-colors",
  mode ==="screen"
  ?"border-[var(--color-teal)] text-[var(--color-teal)]"
  :"border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
  )}
  >
  <ListChecks size={14} /> This screen
  </button>
  <button
  type="button"
  onClick={() => start("global")}
  className={cn(
  "flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-[12px] font-semibold transition-colors",
  mode ==="global"
  ?"border-[var(--color-teal)] text-[var(--color-teal)]"
  :"border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
  )}
  >
  <Route size={14} /> Full tour
  </button>
  </div>

  <div className="max-h-[min(52vh,380px)] overflow-y-auto px-4 py-4">
  <div className="mb-3 flex items-center justify-between gap-2">
  <p className="text-[10px] font-bold uppercase tracking-[.1em] text-[var(--text-faint)]">
  Step {current} of {total}
  </p>
  {mode ==="global" && step?.href ? (
  <button
  type="button"
  onClick={() => router.push(step.href!)}
  className="text-[11px] font-semibold text-[var(--color-teal)] hover:underline"
  >
  Open this screen
  </button>
  ) : null}
  </div>

  {step ? (
  <>
  <div className="flex items-start gap-3">
  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-teal)] text-[11px] font-bold text-white">
  {current}
  </span>
  <div className="min-w-0">
  <h3 className="text-[14px] font-semibold leading-snug text-[var(--text)]">{step.title}</h3>
  {mode ==="screen" && stepIndex === 0 ? (
  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">{screenGuide.summary}</p>
  ) : null}
  <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--text)]/85">{step.detail}</p>
  {step.tip ? (
  <p className="mt-2 rounded-lg bg-[var(--surface-alt)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
  <CircleHelp size={12} className="mr-1 inline align-[-2px]" /> {step.tip}
  </p>
  ) : null}
  </div>
  </div>

  <div className="mt-4 flex flex-wrap gap-1.5">
  {steps.map((item, index) => (
  <button
  key={item.id}
  type="button"
  onClick={() => goTo(index)}
  title={item.title}
  aria-label={`Step ${index + 1}: ${item.title}`}
  className={cn(
  "h-2 rounded-full transition-all",
  index === clampedIndex
  ?"w-6 bg-[var(--color-teal)]"
  :index < clampedIndex
  ?"w-2 bg-[var(--color-success)]"
  :"w-2 bg-[var(--border)] hover:bg-[var(--text-faint)]"
  )}
  />
  ))}
  </div>
  </>
  ) : (
  <p className="text-[12.5px] text-[var(--text-muted)]">No guide steps are available for this screen yet.</p>
  )}
  </div>

  <div className="flex items-center gap-2 border-t border-[var(--border)] bg-[var(--card-head)] px-4 py-3">
  <button
  type="button"
  onClick={() => goTo(Math.max(0, clampedIndex - 1))}
  disabled={clampedIndex === 0}
  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-[12px] font-semibold text-[var(--text)] disabled:opacity-40"
  >
  <ArrowLeft size={13} /> Back
  </button>
  <button
  type="button"
  onClick={dismissForever}
  className="px-2 py-2 text-[11px] font-medium text-[var(--text-faint)] hover:text-[var(--color-danger)]"
  >
  Don&apos;t ask me
  </button>
  <button
  type="button"
  onClick={() => { dismiss(); launchRef.current?.focus(); }}
  className="ml-auto px-2 py-2 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
  >
  Skip
  </button>
  <button
  type="button"
  onClick={() => { if (current >= total) dismiss(); else next(); }}
  className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-teal)] px-3 py-2 text-[12px] font-semibold text-white shadow-glow hover:bg-[var(--color-teal-light)]"
  >
  {current >= total ? <Check size={13} /> : null}
  {current >= total ?"Finish" :"Next"}
  {current < total ? <ArrowRight size={13} /> : null}
  </button>
  </div>
  </div>
  </>
  ) : null}
  </>
  );
}
