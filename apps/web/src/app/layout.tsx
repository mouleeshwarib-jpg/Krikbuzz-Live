import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { ToastProvider } from '@/components/ToastProvider';

export const metadata: Metadata = {
  title: 'Krikbuzz Live — AI Powered Real-Time Cricket Match Centre',
  description:
    'Live ball-by-ball cricket scores, AI commentary, grounded match Q&A, over predictions, real-time leaderboard, and moderated fan chat.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-stadium-bg text-slate-50 selection:bg-accent-neon/30 selection:text-white">
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
