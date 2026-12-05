import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Search, Inbox, X } from "lucide-react";
import { classNames } from "../lib/format";

/* ---------------- Button ---------------- */
type ButtonVariant = "default" | "primary" | "danger" | "ghost";

export function Button({
  variant = "default",
  size,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" }) {
  return (
    <button
      className={classNames(
        "btn",
        variant === "primary" && "btn-primary",
        variant === "danger" && "btn-danger",
        variant === "ghost" && "btn-ghost",
        size === "sm" && "btn-sm",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------------- Card ---------------- */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={classNames("card", className)}>{children}</div>;
}

export function CardHead({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="card-head">
      <div>
        <div className="card-title">{title}</div>
        {subtitle ? <div className="card-sub">{subtitle}</div> : null}
      </div>
      {actions ? <div className="row wrap gap-sm">{actions}</div> : null}
    </div>
  );
}

/* ---------------- Badge ---------------- */
const TONE_GROUPS: Record<string, string[]> = {
  success: ["ACTIVE", "OPERATIONAL", "VERIFIED", "RESOLVED", "LOW", "TRUE", "ONLINE", "POTABLE", "SAFE"],
  info: ["INFO", "TESTED", "INVESTIGATING", "MAINTENANCE", "SCHEDULED", "PENDING", "MEDIUM"],
  warn: ["MEDIUM", "LOW", "HIGH", "ONGOING", "DEGRADED", "WARNING", "NON_POTABLE", "INACTIVE"],
  danger: ["HIGH", "CRITICAL", "REJECTED", "OFFLINE", "FAILED", "DISMISSED"],
  neutral: [],
};

export function statusTone(value?: string | null): string {
  const key = String(value ?? "").toUpperCase();
  for (const [tone, values] of Object.entries(TONE_GROUPS)) {
    if (values.includes(key)) return tone;
  }
  return "neutral";
}

export function Badge({
  children,
  tone,
  value,
}: {
  children?: ReactNode;
  tone?: string;
  value?: string | null;
}) {
  const resolvedTone = tone ?? statusTone(value) ?? "neutral";
  const label = children ?? value ?? "—";
  return <span className={classNames("badge", resolvedTone)}>{label}</span>;
}

/* ---------------- Stat ---------------- */
export function Stat({
  icon,
  value,
  label,
  hint,
}: {
  icon?: ReactNode;
  value: ReactNode;
  label: string;
  hint?: ReactNode;
}) {
  return (
    <div className="stat">
      {icon ? <div className="stat-icon">{icon}</div> : null}
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
        {hint ? <div className="stat-hint">{hint}</div> : null}
      </div>
    </div>
  );
}

/* ---------------- Form fields ---------------- */
export function Field({
  label,
  hint,
  full,
  children,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={classNames("field", full && "full")}>
      {label ? <label className="label">{label}</label> : null}
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={classNames("input", props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={classNames("select", props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={classNames("textarea", props.className)} />;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search">
      <Search size={16} />
      <input
        className="input"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

/* ---------------- States ---------------- */
export function Spinner({ large }: { large?: boolean }) {
  return <span className={classNames("spinner", large && "lg")} />;
}

export function LoadingBlock({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="loading-block">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title = "Nothing here yet",
  hint,
  icon,
}: {
  title?: string;
  hint?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon ?? <Inbox size={30} />}
      <div className="strong" style={{ color: "var(--text-dim)" }}>
        {title}
      </div>
      {hint ? <div className="small">{hint}</div> : null}
    </div>
  );
}

export function Alert({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "error" | "success";
}) {
  return <div className={classNames("alert", tone)}>{children}</div>;
}

export function Notice({
  children,
  tone,
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "danger";
}) {
  return <div className={classNames("notice", tone && `notice-${tone}`)}>{children}</div>;
}

/* ---------------- Tabs ---------------- */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="tabs">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          className={classNames("tab", value === tab.value && "active")}
          onClick={() => onChange(tab.value)}
          type="button"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={classNames("modal", wide && "wide")} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={17} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ---------------- Progress ---------------- */
export function Progress({ value, tone }: { value: number; tone?: "warn" | "danger" }) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="progress">
      <div className={classNames("progress-bar", tone)} style={{ width: `${clamped}%` }} />
    </div>
  );
}

/* ---------------- Page head ---------------- */
export function PageHead({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle ? <div className="page-sub">{subtitle}</div> : null}
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}
