'use client';

import { motion } from 'motion/react';
import { Icon } from './Icon';

export function GlassCard({ children, className = '', ...props }) {
  return (
    <div
      className={`rounded-2xl border border-line bg-card backdrop-blur-xl ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function PageHeader({ title, description, icon, actions }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
        {icon && (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-gradient-to-br from-primary/30 to-accent/20 text-primary-text">
            <Icon name={icon} className="h-5 w-5" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="break-words text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled = false,
  icon,
  type = 'button',
  ...props
}) {
  const variants = {
    primary: 'bg-gradient-to-r from-primary to-accent text-on-primary shadow-lg shadow-primary/40 hover:brightness-110',
    secondary: 'border border-line bg-card text-foreground hover:bg-card-hover',
    danger: 'border border-danger/30 bg-danger/15 text-danger hover:bg-danger/25',
    ghost: 'text-muted hover:bg-card hover:text-foreground',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-xl gap-1.5',
    md: 'px-4 py-2 text-sm rounded-xl gap-2',
    lg: 'px-5 py-2.5 text-sm rounded-xl gap-2',
  };

  return (
    <motion.button
      type={type}
      whileTap={disabled || loading ? undefined : { scale: 0.97 }}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : icon ? (
        <Icon name={icon} className="h-4 w-4 shrink-0" />
      ) : null}
      {children}
    </motion.button>
  );
}

export function Input({ className = '', ...props }) {
  return (
    <input
      className={`w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-foreground placeholder-subtle outline-none transition focus:border-primary/70 focus:ring-2 focus:ring-primary/25 ${className}`}
      {...props}
    />
  );
}

export function Select({ className = '', children, ...props }) {
  return (
    <select
      className={`w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-primary/70 focus:ring-2 focus:ring-primary/25 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className = '', ...props }) {
  return (
    <textarea
      className={`w-full rounded-xl border border-line bg-input px-3.5 py-2.5 text-sm text-foreground placeholder-subtle outline-none transition focus:border-primary/70 focus:ring-2 focus:ring-primary/25 ${className}`}
      {...props}
    />
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-subtle">{hint}</span>}
    </label>
  );
}

export function Badge({ children, tone = 'slate', className = '' }) {
  const tones = {
    slate: 'border-line bg-card text-muted',
    violet: 'border-primary/30 bg-primary/15 text-primary-text',
    cyan: 'border-accent/30 bg-accent/15 text-accent-text',
    emerald: 'border-success/30 bg-success/15 text-success',
    amber: 'border-warning/30 bg-warning/15 text-warning',
    rose: 'border-danger/30 bg-danger/15 text-danger',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Switch({ checked, onChange, disabled = false, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-40 ${
        checked
          ? 'border-accent/40 bg-gradient-to-r from-primary to-accent'
          : 'border-line bg-card-hover'
      }`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 500, damping: 32 }}
        className={`h-4 w-4 rounded-full bg-on-primary shadow ${checked ? 'ml-6' : 'ml-1'}`}
      />
    </button>
  );
}

export function EmptyState({ icon = 'Layers', title = 'Nothing here yet', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-card-2 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-card text-muted">
        <Icon name={icon} className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-medium text-foreground">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message = 'Something went wrong', onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-danger/20 bg-danger/5 px-6 py-10 text-center">
      <Icon name="AlertTriangle" className="h-6 w-6 text-danger" />
      <p className="mt-2 text-sm text-danger">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon="RefreshCw" onClick={onRetry} className="mt-4">
          Retry
        </Button>
      )}
    </div>
  );
}

export function SkeletonRows({ rows = 5 }) {
  return (
    <div className="space-y-2.5 p-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-xl bg-card" />
      ))}
    </div>
  );
}
