"use client";

/**
 * Small UI building blocks for the website editor: buttons, ⋯ menu, drawer/sheet,
 * toast, switch and auto-growing textarea. Presentation only — no data logic here.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, CircleCheck, Ellipsis, X } from "lucide-react";
import { cn } from "@/lib/utils";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/* ── Buttons ───────────────────────────────────────────────── */
const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white";

export const btn = {
  base: cn(
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors select-none disabled:cursor-not-allowed",
    focusRing,
  ),
  /** 44px touch target on phones, 40px from sm up */
  md: "h-11 px-4 sm:h-10",
  sm: "h-9 px-3 text-[13px]",
  primary: "bg-brand-600 text-white shadow-sm hover:bg-brand-700 disabled:bg-brand-600/45 disabled:shadow-none",
  secondary: "border border-line-strong bg-white text-ink-800 shadow-sm hover:border-ink-300 hover:bg-surface disabled:opacity-50",
  ghost: "text-ink-600 hover:bg-surface hover:text-ink-900 disabled:opacity-40",
};

export function IconButton({
  label,
  onClick,
  children,
  className,
  ...rest
}: { label: string; onClick?: () => void; children: React.ReactNode; className?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn("grid size-11 shrink-0 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-surface hover:text-ink-900 disabled:opacity-30 sm:size-9", focusRing, className)}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ── ⋯ Menu ────────────────────────────────────────────────── */
export type MenuItem =
  | { label: string; icon?: React.ReactNode; onSelect: () => void; danger?: boolean; disabled?: boolean; href?: undefined }
  | { label: string; icon?: React.ReactNode; href: string; danger?: undefined; disabled?: boolean; onSelect?: undefined };

export function Menu({ label, items, className }: { label: string; items: MenuItem[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!button.current?.contains(t) && !list.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    const raf = requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus());
    return () => {
      document.removeEventListener("pointerdown", onDown);
      cancelAnimationFrame(raf);
    };
  }, [open]);

  const entries = () => [...(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [])];

  function toggle(e: React.MouseEvent) {
    e.stopPropagation();
    if (!open && button.current) setUp(window.innerHeight - button.current.getBoundingClientRect().bottom < 240);
    setOpen((o) => !o);
  }
  function close() {
    setOpen(false);
    button.current?.focus();
  }
  function onKeyDown(e: React.KeyboardEvent) {
    const els = entries();
    const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      els[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      els[els.length - 1]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  const itemCls = (danger?: boolean, disabled?: boolean) =>
    cn(
      "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm outline-none sm:min-h-9",
      disabled ? "cursor-not-allowed text-ink-300" : danger ? "text-red-600 hover:bg-red-50 focus:bg-red-50" : "text-ink-700 hover:bg-surface focus:bg-surface",
    );

  return (
    <div className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
        className={cn("grid size-11 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-surface hover:text-ink-900 sm:size-9", open && "bg-surface text-ink-900", focusRing)}
      >
        <Ellipsis size={18} aria-hidden />
      </button>
      {open && (
        <div
          ref={list}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          onClick={(e) => e.stopPropagation()}
          className={cn("absolute right-0 z-50 min-w-48 rounded-xl border border-line bg-white p-1 shadow-[var(--shadow-lift)]", up ? "bottom-full mb-1" : "top-full mt-1")}
        >
          {items.map((it) =>
            it.href !== undefined ? (
              <a key={it.label} role="menuitem" tabIndex={-1} href={it.href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className={itemCls()}>
                {it.icon}
                {it.label}
              </a>
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={it.disabled || undefined}
                onClick={() => {
                  if (it.disabled) return;
                  setOpen(false);
                  it.onSelect();
                }}
                className={itemCls(it.danger, it.disabled)}
              >
                {it.icon}
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/* ── Drawer / sheet ────────────────────────────────────────── */
export function Drawer({
  open,
  onClose,
  side = "right",
  labelledBy,
  label,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  side?: "left" | "right";
  labelledBy?: string;
  label?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const restore = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => panel.current?.focus());
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = overflow;
      if (restore?.isConnected) restore.focus();
    };
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(
      (el) => el.offsetParent !== null,
    );
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const fromX = side === "right" ? "100%" : "-100%";
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            className="absolute inset-0 bg-ink-950/35 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            aria-label={labelledBy ? undefined : label}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            initial={{ x: fromX }}
            animate={{ x: 0 }}
            exit={{ x: fromX }}
            transition={{ type: "tween", ease: [0.32, 0.72, 0, 1], duration: 0.3 }}
            className={cn(
              "absolute inset-y-0 flex flex-col bg-paper shadow-2xl outline-none",
              side === "right" ? "right-0 w-full border-line sm:max-w-[640px] sm:border-l" : "left-0 w-[86%] max-w-[300px] border-r border-line bg-white",
              className,
            )}
          >
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ── Toast ─────────────────────────────────────────────────── */
export function ToastView({
  toast,
  onClose,
  action,
  raised,
}: {
  toast: { kind: "ok" | "error"; text: string } | null;
  onClose: () => void;
  action?: { label: string; onClick: () => void };
  /** Lift above the mobile save bar */
  raised?: boolean;
}) {
  return (
    <div
      aria-live="polite"
      className={cn(
        "pointer-events-none fixed inset-x-3 z-[60] flex justify-end sm:inset-x-auto sm:right-5",
        raised ? "bottom-24 lg:bottom-5" : "bottom-3 sm:bottom-5",
        // While a drawer is open, sit above its footer (Done / Save) instead of covering it.
        "[body:has([role=dialog][aria-modal=true])_&]:bottom-24 sm:[body:has([role=dialog][aria-modal=true])_&]:bottom-24 lg:[body:has([role=dialog][aria-modal=true])_&]:bottom-24",
      )}
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.text}
            role={toast.kind === "error" ? "alert" : "status"}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto flex w-full items-start gap-3 rounded-xl border border-line bg-white p-3.5 pr-2 text-sm shadow-[var(--shadow-lift)] sm:w-[380px]"
          >
            {toast.kind === "ok" ? (
              <CircleCheck size={18} className="mt-px shrink-0 text-success" aria-hidden />
            ) : (
              <CircleAlert size={18} className="mt-px shrink-0 text-red-600" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium text-ink-900">{toast.kind === "ok" ? "Saved" : "Something needs attention"}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-600">{toast.text}</p>
              {action && (
                <button type="button" onClick={action.onClick} className={cn(btn.base, btn.sm, btn.secondary, "mt-2.5")}>
                  {action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={onClose}
              className={cn("grid size-8 shrink-0 place-items-center rounded-md text-ink-400 hover:bg-surface hover:text-ink-700", focusRing)}
            >
              <X size={15} aria-hidden />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── Switch ────────────────────────────────────────────────── */
export function Switch({ id, checked, onChange, describedBy }: { id: string; checked: boolean; onChange: (v: boolean) => void; describedBy?: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", checked ? "bg-brand-600" : "bg-ink-400", focusRing)}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
    </button>
  );
}

/* ── Auto-growing textarea ─────────────────────────────────── */
export function AutoTextarea({ minRows = 3, value, className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { minRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);
  return <textarea ref={ref} rows={minRows} value={value} className={cn("resize-none overflow-hidden", className)} {...props} />;
}

/* ── Misc ──────────────────────────────────────────────────── */
export function UnsavedBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200", className)}>
      <span className="size-1.5 rounded-full bg-amber-500" aria-hidden />
      Unsaved changes
    </span>
  );
}
