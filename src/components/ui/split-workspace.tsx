"use client";

import { Children, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import { useIsMobile } from "@/components/ui/mobile-line-editor";
import { Maximize2, Minimize2, PanelRightOpen, X } from "lucide-react";

import { cn } from "@/lib/utils";

const DRAWER_WIDTH = 560;

export function SplitWorkspace({
  children,
  toolbar,
  actions,
  editorLabel,
}: {
  children: React.ReactNode;
  toolbar?: React.ReactNode;
  actions?: React.ReactNode;
  /** Show a named button to open the drawer (e.g. "Reconcile" on Stock).
   *  When omitted, clicking any action in the toolbar opens the drawer instead. */
  editorLabel?: string;
}) {
  const params = useSearchParams();
  const edit = params.get("edit");
  const isNew = params.get("new");
  const med = params.get("med");
  const defaults = params.get("defaults");
  const [list, form] = Children.toArray(children);
  const [open, setOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (edit || isNew || med || defaults) setOpen(true);
  }, [edit, isNew, med, defaults]);

  const isFullscreen = isMobile || fullscreen;

  const handleClose = useCallback(() => {
    setOpen(false);
    setFullscreen(false);
  }, []);

  return (
    <div>
      {/* Toolbar: stacks vertically on mobile, inline on desktop */}
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:gap-2">
        {toolbar ? (
          <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
            {toolbar}
          </div>
        ) : null}
        <div className="flex flex-shrink-0 items-center gap-2 md:ml-auto">
          {editorLabel && (
            <button
              type="button"
              aria-label="Open editor panel"
              onClick={() => setOpen(true)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
                "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] border border-[var(--border)]",
              )}
            >
              <PanelRightOpen size={14} />
              <span className="hidden sm:inline">{editorLabel}</span>
            </button>
          )}
          {actions && (
            <div
              data-testid="workspace-actions"
              onClick={!editorLabel ? () => setOpen(true) : undefined}
            >
              {actions}
            </div>
          )}
        </div>
      </div>

      <div data-panel="list">{list}</div>

      <Drawer
        anchor="right"
        open={open}
        onClose={handleClose}
        variant="temporary"
        keepMounted
        slotProps={{
          paper: {
            sx: {
              width: isFullscreen ? "100%" : { xs: "100%", sm: "100%", md: `${DRAWER_WIDTH}px` },
              maxWidth: "100%",
              bgcolor: "var(--background)",
              backgroundImage: "none",
            },
          },
        }}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5">
          <span className="text-sm font-semibold text-[var(--text)]">
            {editorLabel ?? (med ? "Add from catalog" : edit ? "Edit" : defaults ? "Defaults" : "New")}
          </span>
          <div className="flex items-center gap-1">
            {!isMobile && (
              <IconButton
                size="small"
                onClick={() => setFullscreen((f) => !f)}
                title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                sx={{ color: "var(--text-muted)" }}
              >
                {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </IconButton>
            )}
            <IconButton
              size="small"
              onClick={handleClose}
              title="Close"
              sx={{ color: "var(--text-muted)" }}
            >
              <X size={16} />
            </IconButton>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {form}
        </div>
      </Drawer>
    </div>
  );
}
