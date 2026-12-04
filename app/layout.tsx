import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import {
  Bricolage_Grotesque,
  JetBrains_Mono,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import PWARegister from '@/components/PWARegister';
import AuthProvider from '@/components/AuthProvider';
import './globals.css';

const fontDisplay = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const fontSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)', color: '#020617' },
  ],
};

export const metadata: Metadata = {
  title: 'LinuxLab — Maîtrise & Pratique GNU/Linux',
  description:
    'Plateforme interactive de maîtrise GNU/Linux : terminal bash simulé, cours complets, travaux pratiques corrigés, calculateurs de permissions et examen blanc.',
  applicationName: 'LinuxLab',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'LinuxLab',
  },
  formatDetection: {
    telephone: false,
    address: false,
    email: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  other: {
    HandheldFriendly: 'true',
  },
  openGraph: {
    title: 'LinuxLab — Maîtrise & Pratique GNU/Linux',
    description:
      'Plateforme interactive de maîtrise GNU/Linux : terminal bash simulé, cours complets, travaux pratiques corrigés et simulateurs visuels.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LinuxLab — Maîtrise & Pratique GNU/Linux',
    description:
      'Plateforme interactive de maîtrise GNU/Linux : terminal bash simulé, cours complets et travaux pratiques corrigés.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="fr"
      className={`dark ${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable}`}
      style={{ colorScheme: 'dark' }}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased"
        suppressHydrationWarning
      >
        <Script id="linuxlab-theme-init" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem('linuxlab-theme');var d=document.documentElement;if(t==='light'){d.classList.remove('dark');d.style.colorScheme='light';}else{d.classList.add('dark');d.style.colorScheme='dark';}}catch(e){}})();`}
        </Script>
        <Script id="linuxlab-pwa-capture" strategy="beforeInteractive">
          {`(function(){try{window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__linuxlabDeferredPrompt=e;window.dispatchEvent(new CustomEvent('linuxlab:pwa-ready'));});window.addEventListener('appinstalled',function(){window.__linuxlabDeferredPrompt=null;});}catch(e){}})();`}
        </Script>
        <PWARegister />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
