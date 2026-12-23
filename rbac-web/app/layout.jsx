import { Geist, Geist_Mono } from 'next/font/google';
import { MotionConfig } from 'motion/react';
import { APP_CONFIG } from '@/src/config/app.config';
import { THEME, buildThemeCss } from '@/src/config/theme';
import { ThemeProvider } from '@/src/components/theme/ThemeProvider';
import { ToastProvider } from '@/src/components/ui/Toast';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const themeCss = buildThemeCss();

const themeInitScript = `(function(){try{
var k=${JSON.stringify(THEME.storageKey)};
var s=localStorage.getItem(k);
var m=s==='light'||s==='dark'?s:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':${JSON.stringify(THEME.defaultMode)});
var d=document.documentElement;
d.dataset.theme=m;
d.style.colorScheme=m;
}catch(e){}})();`;

export const metadata = {
  title: {
    default: APP_CONFIG.name,
    template: `%s · ${APP_CONFIG.name}`,
  },
  description: 'Reusable role-based access control starter and admin panel.',
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      data-theme={THEME.defaultMode}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <style dangerouslySetInnerHTML={{ __html: themeCss }} />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            <ToastProvider>{children}</ToastProvider>
          </ThemeProvider>
        </MotionConfig>
      </body>
    </html>
  );
}
