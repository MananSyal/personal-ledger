"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "./button";

// Open overlays, innermost last: only the top one reacts to Escape and Tab.
const stack: symbol[] = [];

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Overlay({ open, onClose, title, description, variant = "dialog", children, footer, width = "max-w-md" }: {
  open: boolean; onClose: () => void; title: string; description?: string; variant?: "dialog" | "sheet";
  children: React.ReactNode; footer?: React.ReactNode; width?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const prevFocus = useRef<Element | null>(null);

  // Kept in a ref so a parent re-render (new callback identity) never re-runs the focus logic.
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const id = Symbol();
    stack.push(id);
    prevFocus.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Focus immediately: a delayed focus could pull the user out of a field they had already
    // moved to, sending their typing into the wrong input.
    if (!panel.current?.contains(document.activeElement)) {
      const first = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>("input,select,textarea") ?? panel.current;
      first?.focus({ preventScroll: true });
    }
    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === "Escape") { e.stopImmediatePropagation(); close.current(); return; }
      if (e.key === "Tab" && panel.current) {
        const els = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      stack.splice(stack.indexOf(id), 1);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      (prevFocus.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  const sheet = variant === "sheet";
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="anim-fade absolute inset-0 bg-black/40 backdrop-blur-[1px]" onClick={onClose} aria-hidden />
      <div className={cn("absolute inset-0 flex", sheet ? "justify-end" : "items-end justify-center sm:items-center sm:p-4")} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
          className={cn("relative flex w-full flex-col bg-surface shadow-pop outline-none",
            sheet ? cn("anim-right h-full border-l border-line sm:max-w-[460px]") : cn("anim-pop max-h-[92vh] rounded-t-2xl border border-line sm:rounded-xl", width))}>
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
              {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
            </div>
            <IconButton label="Close" onClick={onClose} className="-mr-1.5 -mt-1"><X className="size-4" /></IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
          {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2 px-5 py-3.5 sm:rounded-b-xl">{footer}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = "Delete", loading, children }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: string; confirmLabel?: string; loading?: boolean; children?: React.ReactNode;
}) {
  return (
    <Overlay open={open} onClose={onClose} title={title} width="max-w-sm"
      footer={<><Button variant="secondary" onClick={onClose} data-autofocus>Cancel</Button><Button variant="danger" onClick={onConfirm} loading={loading}>{confirmLabel}</Button></>}>
      <p className="text-sm text-muted">{body}</p>
      {children}
    </Overlay>
  );
}
