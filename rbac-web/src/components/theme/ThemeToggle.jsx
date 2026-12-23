'use client';

import { useTheme } from './ThemeProvider';
import { Icon } from '@/src/components/ui/Icon';

export function ThemeToggle({ className = '' }) {
  const { mode, toggle } = useTheme();
  const next = mode === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-muted transition hover:bg-card-hover hover:text-foreground ${className}`}
    >
      <Icon name={mode === 'dark' ? 'Sun' : 'Moon'} className="h-4 w-4" />
    </button>
  );
}
