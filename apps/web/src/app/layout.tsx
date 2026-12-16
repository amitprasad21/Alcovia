import type { Metadata } from 'next';
import { Providers } from '@/components/providers';
import './globals.css';

export const metadata: Metadata = {
  title: 'Alcovia — Zero-Touch Student Onboarding & Engagement Engine',
  description: 'Automated student onboarding, parent registration, IST reminder scheduling, and adaptive engagement.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-[#f8f9f7] text-[#1a1f1c]" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
