'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
import { APP_CONFIG } from '@/src/config/app.config';
import { Icon } from '@/src/components/ui/Icon';
import { ThemeToggle } from '@/src/components/theme/ThemeToggle';

const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };
const input =
  'w-full rounded-xl border border-line bg-input px-4 py-3 text-foreground placeholder-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30';

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [canRegister, setCanRegister] = useState(false);

  useEffect(() => {
    fetch('/api/register')
      .then((res) => res.json())
      .then((data) => setCanRegister(Boolean(data.enabled)))
      .catch(() => {});
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Login failed');
      router.push('/welcome');
      router.refresh();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="absolute right-4 top-4 z-20"><ThemeToggle /></div>
      <motion.div
        className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-primary/30 blur-3xl"
        animate={{ x: [0, 80, 0], y: [0, 50, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-accent/20 blur-3xl"
        animate={{ x: [0, -80, 0], y: [0, -50, 0] }}
        transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
      />

      <motion.form
        onSubmit={handleSubmit}
        initial="hidden"
        animate="show"
        variants={{
          hidden: { opacity: 0, scale: 0.95 },
          show: { opacity: 1, scale: 1, transition: { staggerChildren: 0.08 } },
        }}
        className="relative w-full max-w-sm space-y-4 rounded-3xl border border-line bg-card p-6 shadow-2xl backdrop-blur-xl sm:p-8"
      >
        <motion.div variants={item} className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-on-primary shadow-lg shadow-primary/50">
            <Icon name="Shield" className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">{APP_CONFIG.name}</h1>
            <p className="text-xs text-muted">Sign in to access your workspace</p>
          </div>
        </motion.div>

        <motion.div variants={item} className="space-y-1.5 pt-2">
          <label htmlFor="email" className="text-xs font-medium text-muted">Email</label>
          <input
            id="email"
            className={input}
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
          />
        </motion.div>

        <motion.div variants={item} className="space-y-1.5">
          <label htmlFor="password" className="text-xs font-medium text-muted">Password</label>
          <div className="relative">
            <input
              id="password"
              className={`${input} pr-11`}
              name="password"
              type={showPass ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter password"
              required
            />
            <button
              type="button"
              onClick={() => setShowPass((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted transition hover:text-foreground"
              aria-label={showPass ? 'Hide password' : 'Show password'}
            >
              <Icon name={showPass ? 'EyeOff' : 'Eye'} className="h-4 w-4" />
            </button>
          </div>
        </motion.div>

        <AnimatePresence>
          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, x: 0 }}
              animate={{ opacity: 1, x: [0, -8, 8, -4, 4, 0] }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <motion.button
          variants={item}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          disabled={loading}
          className="w-full rounded-xl bg-gradient-to-r from-primary to-accent py-3 text-sm font-semibold text-on-primary shadow-lg shadow-primary/40 transition hover:brightness-110 disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </motion.button>

        {canRegister && (
          <Link href="/register" className="block text-center text-xs text-accent-text hover:text-accent-text">
            Create an account
          </Link>
        )}
      </motion.form>
    </main>
  );
}
