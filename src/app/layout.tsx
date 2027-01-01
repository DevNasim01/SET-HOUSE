import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';
import { AppProvider } from '@/components/app-provider';
import { Navbar, MobileBottomNav, Footer } from '@/components/navbar';
import { isClerkConfigured } from '@/lib/clerk-config';

export const dynamic = 'force-dynamic';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'SetHouse — Gear, Crew & Studio Booking',
  description:
    'Production equipment rental, crew hiring, studio booking, and shoot location marketplace across India.',
  openGraph: {
    title: 'SetHouse — Gear, Crew & Studio Booking',
    description:
      'Production equipment rental, crew hiring, studio booking, and shoot location marketplace across India.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SetHouse — Gear, Crew & Studio Booking',
    description:
      'Production equipment rental, crew hiring, studio booking, and shoot location marketplace across India.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const clerkEnabled = isClerkConfigured();

  const shell = (
    <AppProvider clerkEnabled={clerkEnabled}>
      <Navbar />
      <main
        id="main"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6"
      >
        {children}
      </main>
      <Footer />
      <MobileBottomNav />
    </AppProvider>
  );

  return (
    <html
      lang="en"
      className={`dark ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0A0D12] font-sans text-slate-100 antialiased selection:bg-amber-500/30 selection:text-amber-200 flex flex-col"
      >
        {clerkEnabled ? (
          <ClerkProvider
            publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY}
            signInUrl="/login"
            signUpUrl="/login?mode=signup"
            signInFallbackRedirectUrl="/account"
            signUpFallbackRedirectUrl="/account"
            appearance={{
              variables: {
                colorPrimary: '#f59e0b',
                colorBackground: '#11161F',
                colorForeground: '#f1f5f9',
                colorInput: '#0D1118',
                colorInputForeground: '#f1f5f9',
              },
            }}
          >
            {shell}
          </ClerkProvider>
        ) : (
          shell
        )}
      </body>
    </html>
  );
}
