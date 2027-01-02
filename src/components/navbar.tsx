'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ClerkFailed, ClerkLoading, Show, UserButton } from '@clerk/nextjs';
import {
  Search,
  CalendarCheck2,
  PlusCircle,
  MessageSquare,
  UserCheck,
} from 'lucide-react';
import { useApp } from '@/components/app-provider';

export function Navbar() {
  const pathname = usePathname();
  const { clerkEnabled } = useApp();

  const navLinks = [
    { href: '/', label: 'Explore' },
    { href: '/bookings', label: 'Bookings' },
    { href: '/shortlist', label: 'Shortlist' },
    { href: '/messages', label: 'Messages' },
    { href: '/account', label: 'My Account' },
  ];

  const authLinks = (
    <>
      <Link
        href="/login"
        className="inline-flex h-9 items-center justify-center rounded-lg border border-[#242E3D] bg-[#11161F] px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-500/60 hover:text-white whitespace-nowrap shrink-0"
      >
        Sign in
      </Link>
      <Link
        href="/login?mode=signup"
        className="hidden sm:inline-flex h-9 items-center justify-center rounded-lg border border-[#242E3D] bg-[#151C28] px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-500/60 hover:text-white whitespace-nowrap shrink-0"
      >
        Sign up
      </Link>
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-[#1E2633] bg-[#0A0D12]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single text element Brand wordmark */}
        <Link
          href="/"
          className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Set<span className="text-amber-500">House</span>
        </Link>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          {navLinks.map((link) => {
            const isOwnerListingRoute =
              pathname.includes('/listing') && !pathname.startsWith('/listing');
            const isActive =
              link.href === '/'
                ? pathname === '/' || pathname.startsWith('/listing/')
                : link.href === '/account'
                  ? pathname.startsWith('/account') || isOwnerListingRoute
                  : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={link.href}
                className={`transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                  isActive
                    ? 'border-amber-500 text-white font-semibold'
                    : 'border-transparent hover:text-slate-100 hover:border-slate-700'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Auth controls + primary action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {clerkEnabled ? (
            <>
              <ClerkLoading>{authLinks}</ClerkLoading>
              <ClerkFailed>{authLinks}</ClerkFailed>
              <Show when="signed-out">{authLinks}</Show>
              <Show when="signed-in">
                <UserButton />
              </Show>
            </>
          ) : (
            authLinks
          )}

          <Link
            href="/listings/new"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-[#0A0D12] shadow-sm transition-all duration-150 hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            + New Listing
          </Link>
        </div>
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const isOwnerListingRoute =
    pathname.includes('/listing') && !pathname.startsWith('/listing');

  const items = [
    {
      href: '/',
      label: 'Explore',
      icon: Search,
      active: pathname === '/' || pathname.startsWith('/listing/'),
    },
    {
      href: '/bookings',
      label: 'Bookings',
      icon: CalendarCheck2,
      active: pathname.startsWith('/bookings'),
    },
    {
      href: '/listings/new',
      label: 'New Listing',
      icon: PlusCircle,
      active:
        pathname.startsWith('/listings/new') ||
        pathname.startsWith('/account/listings/new'),
    },
    {
      href: '/messages',
      label: 'Messages',
      icon: MessageSquare,
      active: pathname.startsWith('/messages'),
    },
    {
      href: '/account',
      label: 'Account',
      icon: UserCheck,
      active:
        pathname.startsWith('/account') ||
        isOwnerListingRoute ||
        pathname.startsWith('/shortlist') ||
        pathname.startsWith('/community'),
    },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1E2633] bg-[#0A0D12]/95 backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                  item.active
                    ? 'text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="mt-20 border-t border-[#1E2633] bg-[#080B0F] pb-20 md:pb-10">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <div className="text-lg font-extrabold tracking-tight text-white">
              Set<span className="text-amber-500">House</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Hire cinema gear, verified crew, sound stages and shoot locations
              across India.
            </p>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-200">Explore</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link href="/" className="hover:text-amber-400 transition-colors">
                  Explore Listings
                </Link>
              </li>
              <li>
                <Link
                  href="/bookings"
                  className="hover:text-amber-400 transition-colors"
                >
                  My Bookings
                </Link>
              </li>
              <li>
                <Link
                  href="/shortlist"
                  className="hover:text-amber-400 transition-colors"
                >
                  Saved Shortlist
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-200">Provider</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link
                  href="/account"
                  className="hover:text-amber-400 transition-colors"
                >
                  My Account & Listings
                </Link>
              </li>
              <li>
                <Link
                  href="/listings/new"
                  className="hover:text-amber-400 transition-colors"
                >
                  Publish a Listing
                </Link>
              </li>
              <li>
                <Link
                  href="/messages"
                  className="hover:text-amber-400 transition-colors"
                >
                  Messages
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-200">
              Marketplace Model
            </h2>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Free membership (₹0). 4% transaction fee split evenly (2% buyer +
              2% provider), verified studio photos &amp; walkthrough video on
              signup, GSTIN on first transaction, self-pickup at provider bays.
            </p>
          </div>
        </div>

        <div className="mt-8 border-t border-[#1E2633] pt-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
          <span>
            © 2026 SetHouse India. Connecting verified production vendors, crew
            and producers.
          </span>
          <span>Self-Pickup Marketplace · Platform Escrow</span>
        </div>
      </div>
    </footer>
  );
}
