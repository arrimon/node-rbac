'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { Icon } from '@/src/components/ui/Icon';
import { ThemeToggle } from '@/src/components/theme/ThemeToggle';

const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };
const input =
  'w-full rounded-xl border border-line bg-input px-4 py-3 text-foreground placeholder-subtle outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30';

const FIELDS = [
  { name: 'name', label: 'Full name', type: 'text', autoComplete: 'name', minLength: 2 },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Password (8+ characters)', type: 'password', autoComplete: 'new-password', minLength: 8 },
];

export default function RegisterPage() {
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Registration failed');
      setDone(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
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

      <motion.div
        initial="hidden"
        animate="show"
        variants={{
          hidden: { opacity: 0, scale: 0.95 },
          show: { opacity: 1, scale: 1, transition: { staggerChildren: 0.08 } },
        }}
        className="relative w-full max-w-sm rounded-3xl border border-line bg-card p-6 shadow-2xl backdrop-blur-xl sm:p-8"
      >
        <motion.div variants={item} className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-on-primary">
            <Icon name="Users" className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">Create account</h1>
            <p className="text-xs text-muted">An admin will give you access</p>
          </div>
        </motion.div>

        {done ? (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 rounded-xl border border-success/30 bg-success/10 px-3 py-3 text-sm text-success"
          >
            {done}
          </motion.p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {FIELDS.map(({ label, ...field }) => (
              <motion.label key={field.name} variants={item} className="block space-y-1.5">
                <span className="text-xs font-medium text-muted">{label}</span>
                <input className={input} required {...field} />
              </motion.label>
            ))}
            <AnimatePresence>
              {error && (
                <motion.p
                  role="alert"
                  initial={{ opacity: 0 }}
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
              className="w-full rounded-xl bg-gradient-to-r from-primary to-accent py-3 text-sm font-semibold text-on-primary disabled:opacity-60"
            >
              {loading ? 'Creating...' : 'Create account'}
            </motion.button>
          </form>
        )}

        <Link href="/login" className="mt-5 block text-center text-xs text-accent-text hover:text-accent-text">
          Back to sign in
        </Link>
      </motion.div>
    </main>
  );
}
