import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AlertIcon, CheckIcon, InfoIcon } from './icons';

export function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(' ');
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-[var(--color-on-primary)] hover:opacity-95 active:opacity-90',
  secondary: 'bg-surface-2 text-ink border border-line hover:bg-primary-soft',
  ghost: 'bg-transparent text-primary hover:bg-primary-soft',
  danger: 'bg-danger text-[var(--color-on-danger)] hover:opacity-95',
  accent: 'bg-accent text-[var(--color-on-accent)] hover:opacity-95',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  block?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  block,
  icon,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        size === 'lg' ? 'min-h-14 px-6 text-base' : 'min-h-11 px-4 text-sm',
        block && 'w-full',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-ink transition-colors',
        'hover:bg-primary-soft',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({ className, children, id }: { className?: string; children: ReactNode; id?: string }) {
  return (
    <section
      id={id}
      className={cx('rounded-[var(--radius-card)] border border-line bg-surface p-4', className)}
      style={{ boxShadow: 'var(--shadow-soft)' }}
    >
      {children}
    </section>
  );
}

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: 'neutral' | 'primary' | 'success' | 'danger' | 'accent' | 'warning';
  children: ReactNode;
  className?: string;
}) {
  const tones = {
    neutral: 'bg-surface-2 text-ink-soft',
    primary: 'bg-primary-soft text-primary-ink',
    success: 'bg-success-soft text-success',
    danger: 'bg-danger-soft text-danger',
    accent: 'bg-accent-soft text-accent',
    warning: 'bg-warning-soft text-warning',
  } as const;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', tones[tone], className)}>
      {children}
    </span>
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label?: string }) {
  const percent = max <= 0 ? 0 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label ?? '進度'}
      className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
    >
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function ProgressRing({
  value,
  max,
  label,
  size = 108,
}: {
  value: number;
  max: number;
  label: string;
  size?: number;
}) {
  const safeMax = Math.max(1, max);
  const ratio = Math.min(1, value / safeMax);
  const radius = size / 2 - 8;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * ratio;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--color-surface-2)" strokeWidth="10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-xl font-bold">
          {value}
          <span className="text-sm font-medium text-ink-soft">/{max}</span>
        </div>
        <div className="text-xs text-ink-soft">今日</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-dashed border-line bg-surface px-6 py-10 text-center">
      {icon ? <div aria-hidden>{icon}</div> : null}
      <h2 className="text-base font-semibold">{title}</h2>
      {description ? <p className="max-w-sm text-sm text-ink-soft">{description}</p> : null}
      {action}
    </div>
  );
}

export function Spinner({ label = '載入中' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-soft" role="status">
      <span
        aria-hidden
        className="size-4 animate-spin rounded-full border-2 border-line"
        style={{ borderTopColor: 'var(--color-primary)' }}
      />
      {label}
    </span>
  );
}

export function Alert({
  tone = 'info',
  title,
  children,
  role = 'status',
}: {
  tone?: 'info' | 'success' | 'danger' | 'warning';
  title?: string;
  children: ReactNode;
  role?: 'status' | 'alert';
}) {
  const tones = {
    info: 'border-primary bg-primary-soft text-primary-ink',
    success: 'border-success bg-success-soft text-success',
    danger: 'border-danger bg-danger-soft text-danger',
    warning: 'border-warning bg-warning-soft text-warning',
  } as const;
  const Icons = { info: InfoIcon, success: CheckIcon, danger: AlertIcon, warning: AlertIcon } as const;
  const ToneIcon = Icons[tone];
  return (
    <div role={role} className={cx('flex gap-2 rounded-xl border px-3 py-2 text-sm', tones[tone])}>
      <ToneIcon size={18} className="mt-0.5 shrink-0" />
      <div className="flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      {children}
      {hint ? <span className="text-xs text-ink-soft">{hint}</span> : null}
    </label>
  );
}
