import Link from "next/link";
import { ArrowLeft, CheckCircle, Lock, LockOpen, Warning, XCircle, Trophy } from "@phosphor-icons/react";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/*
  Radius scale: controls 12px, cards 16px, tags 6px. Circles only for round things.
  Circles are only for round things (the attendance badge and the gauges).
*/

/* ---------- Buttons ---------- */
type Variant = "primary" | "action" | "secondary" | "ghost" | "danger";
type Size = "md" | "sm";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  // Touch targets: 44px on phones (Apple and Android guidance), a little tighter from 640px where a mouse is likely.
  const base =
    "motion-base inline-flex cursor-pointer select-none items-center justify-center gap-2 rounded-xl px-4 py-2 text-center active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 aria-busy:cursor-progress";
  const text = size === "md" ? "button-md min-h-11 sm:min-h-10" : "button-sm min-h-10 sm:min-h-9 px-3";
  const tone = {
    primary: "bg-primary text-on-primary hover:bg-primary-hover",
    // The main action of a form. Same indigo as every other action: one accent, lime is only for Ready.
    action: "bg-primary text-on-primary hover:bg-primary-hover",
    secondary: "border border-line bg-raised text-ink hover:bg-hover",
    ghost: "text-ink-2 hover:bg-hover hover:text-ink",
    danger: "border border-bad-line/60 bg-bad/10 text-bad hover:bg-bad/20",
  }[variant];
  return cx(base, text, tone, extra);
}

export function Button({
  variant,
  size,
  className,
  busy,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; busy?: boolean }) {
  return (
    <button
      {...props}
      type={props.type ?? "button"}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
      className={buttonClass(variant, size, className)}
    >
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  variant,
  size,
  className,
  children,
  "aria-label": ariaLabel,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: React.ReactNode;
  "aria-label"?: string;
}) {
  return (
    <Link href={href} aria-label={ariaLabel} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

/* ---------- Form fields ---------- */
// 16px text so iOS Safari does not zoom in on focus; 44px tall on phones.
export const inputClass =
  "motion-base h-11 w-full min-w-0 rounded-xl border border-line bg-canvas px-3 body-3 text-ink placeholder:text-muted hover:border-muted focus:bg-surface focus-visible:border-primary disabled:cursor-not-allowed disabled:opacity-50 sm:h-10";

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cx("flex flex-col gap-1", className)}>
      <span className="caption-1 text-ink-2">{label}</span>
      {children}
      {hint && <span className="caption-5 text-muted">{hint}</span>}
    </label>
  );
}

/* ---------- Surfaces ---------- */
export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cx("rounded-2xl border border-line bg-surface", className)}>{children}</section>;
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="heading-5 md:heading-4 text-ink">{title}</h1>
        {subtitle && <p className="body-5 max-w-170 text-ink-2">{/\.\s/.test(subtitle) ? subtitle : subtitle.replace(/\.$/, "")}</p>}
      </div>
      {action}
    </header>
  );
}

/* ---------- Badges: only for real, distinct states ---------- */
type Tone = "ready" | "neutral" | "open" | "present" | "absent";

const toneClass: Record<Tone, string> = {
  ready: "border-go bg-go text-ink",
  present: "border-accent/60 bg-accent/15 text-accent-ink",
  absent: "border-bad-line/60 bg-bad/10 text-bad",
  open: "border-accent/60 bg-accent/15 text-accent-ink",
  neutral: "border-line bg-raised text-ink-2",
};

export function Badge({ tone = "neutral", icon, children }: { tone?: Tone; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-md border px-2 py-0.5 caption-3", toneClass[tone])}>
      {icon}
      {children}
    </span>
  );
}

// The signature detail: each sport has one bright colour. Colour marks the sport and nothing else.
export const SPORT_DOT: Record<string, string> = {
  Football: "bg-sport-football",
  Cricket: "bg-sport-cricket",
  Badminton: "bg-sport-badminton",
  Volleyball: "bg-sport-volleyball",
  Kabaddi: "bg-sport-kabaddi",
  Hockey: "bg-sport-hockey",
  "Table Tennis": "bg-sport-table-tennis",
};

/** The sport bar's buttons: a light tint of the sport's colour, solid when chosen. Light fills take dark text. */
export const SPORT_TAB: Record<string, { on: string; off: string }> = {
  Football: { on: "bg-sport-football text-dark-deep", off: "bg-sport-football/15 text-ink hover:bg-sport-football/30" },
  Cricket: { on: "bg-sport-cricket text-on-primary", off: "bg-sport-cricket/10 text-ink hover:bg-sport-cricket/20" },
  Badminton: { on: "bg-sport-badminton text-on-primary", off: "bg-sport-badminton/10 text-ink hover:bg-sport-badminton/20" },
  Volleyball: { on: "bg-sport-volleyball text-dark-deep", off: "bg-sport-volleyball/20 text-ink hover:bg-sport-volleyball/40" },
  Kabaddi: { on: "bg-sport-kabaddi text-on-primary", off: "bg-sport-kabaddi/10 text-ink hover:bg-sport-kabaddi/20" },
  Hockey: { on: "bg-sport-hockey text-dark-deep", off: "bg-sport-hockey/15 text-ink hover:bg-sport-hockey/30" },
  "Table Tennis": { on: "bg-sport-table-tennis text-on-primary", off: "bg-sport-table-tennis/10 text-ink hover:bg-sport-table-tennis/20" },
};

export function SportTag({ sport, onDark }: { sport: string; onDark?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 caption-4", onDark ? "text-on-dark/80" : "text-ink-2")}>
      <span aria-hidden className={cx("size-2 shrink-0 rounded-full ring-1 ring-ink/15", SPORT_DOT[sport] ?? "bg-raised")} />
      {sport}
    </span>
  );
}

export const ReadyBadge = ({ ready }: { ready: boolean }) =>
  ready ? (
    <Badge tone="ready" icon={<Trophy size={14} weight="fill" aria-hidden />}>
      Ready
    </Badge>
  ) : (
    <Badge>Not ready</Badge>
  );

export const MarkBadge = ({ mark }: { mark: "present" | "absent" | null }) =>
  mark === "present" ? (
    <Badge tone="present" icon={<CheckCircle size={14} weight="fill" aria-hidden />}>
      Present
    </Badge>
  ) : mark === "absent" ? (
    <Badge tone="absent" icon={<XCircle size={14} weight="fill" aria-hidden />}>
      Absent
    </Badge>
  ) : (
    <Badge>Not marked</Badge>
  );

export const StatusBadge = ({ status }: { status: "open" | "closed" }) =>
  status === "open" ? (
    <Badge tone="open" icon={<LockOpen size={14} aria-hidden />}>
      Open
    </Badge>
  ) : (
    <Badge icon={<Lock size={14} aria-hidden />}>Closed and locked</Badge>
  );

/* ---------- States: loading, empty, error ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("animate-pulse rounded-lg bg-raised", className)} />;
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" aria-busy className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        // Fading rows read as a list that is arriving, not as solid blocks.
        <Skeleton key={i} className={cx("h-16 w-full rounded-xl", i === 1 && "opacity-80", i >= 2 && "opacity-60")} />
      ))}
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface px-4 py-10 text-center sm:py-14">
      {icon && <div className="mb-1 flex size-14 items-center justify-center rounded-2xl bg-hover text-accent-ink">{icon}</div>}
      <h2 className="heading-6 text-ink">{title}</h2>
      <p className="body-5 max-w-130 text-ink-2">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children, onRetry }: { children: React.ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-lg border-l-4 border-bad-line bg-alert px-3 py-2 text-bad"
    >
      <Warning size={20} weight="fill" aria-hidden className="shrink-0 text-bad" />
      <p className="body-5 min-w-0 flex-1 wrap-break-word">{children}</p>
      {onRetry && (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** "← All sessions": the way back from a single record to its list. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="motion-base -ml-2 mb-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-2 caption-1 text-ink-2 hover:bg-hover hover:text-ink"
    >
      <ArrowLeft size={16} aria-hidden />
      {children}
    </Link>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="flex items-center gap-2 rounded-lg border border-accent/60 bg-accent/15 px-3 py-2 text-accent-ink">
      <CheckCircle size={20} weight="fill" aria-hidden className="shrink-0 text-accent-ink" />
      <p className="body-5">{children}</p>
    </div>
  );
}
