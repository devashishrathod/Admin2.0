import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Loader2, X } from "lucide-react";
import useBackLayer from "../../../lib/useBackLayer";
import { CardHeader } from "../BrandDetails/components/Bento";
import { cardClass, innerTile, tints } from "../BrandDetails/components/bentoStyles";

/* -------------------------------------------------------------------------
 * Small shared components for the brand detail's onboarding v2 sections
 * (admin guide §4–§13). Plain helpers live in ./util.js.
 * ---------------------------------------------------------------------- */

/** Glass card with the bento header — one per section. */
export function V2Card({ icon, tint = "emerald", title, subtitle, action, children, className = "" }) {
  return (
    <section className={`${cardClass} ${className}`}>
      <CardHeader icon={icon} tint={tint} title={title} subtitle={subtitle} action={action} />
      {children}
    </section>
  );
}

const CHIP_TONES = {
  emerald: tints.emerald,
  amber: tints.amber,
  sky: tints.sky,
  violet: tints.violet,
  red: tints.red,
  neutral: tints.neutral,
};

export function Chip({ tone = "neutral", title, children }) {
  return (
    <span title={title} className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${CHIP_TONES[tone] || CHIP_TONES.neutral}`}>
      {children}
    </span>
  );
}

/** Label + value tile. `empty` shows when the value is missing. */
export function KV({ label, value, empty = "Not set", mono = false, children }) {
  const has = value != null && value !== "";
  return (
    <div className={`${innerTile} min-w-0 px-3 py-2.5`}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">{label}</p>
      <div className={`mt-0.5 truncate text-[13px] font-semibold text-neutral-800 dark:text-neutral-100 ${mono ? "font-mono" : ""}`}>
        {children ?? (has ? value : <span className="font-normal text-neutral-400">{empty}</span>)}
      </div>
    </div>
  );
}

const BTN_TONES = {
  primary: "bg-emerald-400 text-neutral-950 hover:bg-emerald-300",
  dark: "bg-neutral-900 text-white hover:bg-black dark:bg-white dark:text-neutral-900",
  danger: "bg-red-500 text-white hover:bg-red-400",
  warn: "bg-amber-400 text-neutral-950 hover:bg-amber-300",
  ghost:
    "border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800",
};

export function Btn({ tone = "ghost", busy = false, disabled = false, onClick, type = "button", title, children }) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled || busy}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${BTN_TONES[tone] || BTN_TONES.ghost}`}
    >
      {busy && <Loader2 size={13} className="animate-spin" />}
      {children}
    </button>
  );
}

/** Counter for capped text fields. */
export function Count({ value, max }) {
  const n = String(value || "").trim().length;
  return <span className={`text-[10.5px] tabular-nums ${n > max ? "text-red-500" : "text-neutral-400"}`}>{n}/{max}</span>;
}

/** Small square icon button — e.g. the edit pencil on a section header. */
export function IconBtn({ icon: Icon, label, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-500 transition-colors hover:border-emerald-400/60 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:text-emerald-400"
    >
      <Icon size={13} />
    </button>
  );
}

/**
 * Modal for the v2 sections: header (icon, title, subtitle), scrolling body,
 * footer. Portalled to <body> — the cards are glass (backdrop-filter), which
 * would make `fixed` relative to the card. The body is a <form>, so Enter
 * runs `onSubmit`. Browser Back always closes; ✕ / backdrop / Esc wait while
 * `busy`.
 */
export function V2Modal({ icon: Icon, tint = "sky", title, subtitle, busy = false, onClose, onSubmit, footer, children }) {
  const titleId = useId();
  useBackLayer(true, onClose);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  const close = () => {
    if (!busy) onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 normal-case backdrop-blur-sm" onClick={close}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        noValidate
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-neutral-900"
      >
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200/70 px-6 py-5 dark:border-white/5">
          <div className="flex min-w-0 items-start gap-3">
            {Icon && (
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tints[tint] || tints.sky}`}>
                <Icon size={18} />
              </span>
            )}
            <div className="min-w-0">
              <h2 id={titleId} className="text-[16px] font-semibold text-neutral-900 dark:text-neutral-50">
                {title}
              </h2>
              {subtitle && <p className="mt-0.5 text-[12.5px] text-neutral-500">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 text-neutral-500 transition-colors hover:text-neutral-800 disabled:opacity-50 dark:border-neutral-800 dark:hover:text-neutral-200"
          >
            <X size={15} />
          </button>
        </div>

        {/* gap, not space-y: space-y's margin loses to any m-* class on a child
            (e.g. an <ol className="m-0">), and the blocks would touch. */}
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5 [&>*]:shrink-0">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-neutral-200/70 bg-neutral-50/70 px-6 py-4 dark:border-white/5 dark:bg-neutral-950/30">
            {footer}
          </div>
        )}
      </form>
    </div>,
    document.body
  );
}

/** Error / warning line inside a V2Modal (no outer margin — the body spaces it). */
export function ModalAlert({ tone = "error", children }) {
  const cls = tone === "error" ? "bg-red-500/5 text-red-600 dark:text-red-400" : "bg-amber-400/10 text-amber-800 dark:text-amber-300";
  return (
    <div role={tone === "error" ? "alert" : undefined} className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] ${cls}`}>
      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/** Label + control + hint, or the field's error in place of the hint. `aside` sits right of the label (e.g. a Count). */
export function FormField({ label, required = false, hint, error, aside, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-neutral-700 dark:text-neutral-300">
          {label}
          {required && <span className="ml-0.5 text-red-600 dark:text-red-400">*</span>}
        </span>
        {aside}
      </span>
      {children}
      {error ? (
        <span className="mt-1 flex items-center gap-1 text-[11.5px] text-red-600 dark:text-red-400">
          <AlertTriangle size={11} className="shrink-0" /> {error}
        </span>
      ) : hint ? (
        <span className="mt-1 block text-[11.5px] text-neutral-500">{hint}</span>
      ) : null}
    </label>
  );
}
