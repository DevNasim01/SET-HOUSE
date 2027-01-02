'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  Suspense,
} from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import {
  KINDS,
  KIND_SECTION,
  TAXONOMY_SECTIONS,
  INDIAN_CITIES,
} from '@/lib/taxonomy';
import { CURRENT_USER, CurrentUserProfile } from '@/lib/current-user';
import { slugifyOwnerName } from '@/lib/clerk-config';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  text: string;
  tone: ToastTone;
}

interface TaxonomyData {
  kinds: typeof KINDS;
  kind_section: typeof KIND_SECTION;
  sections: typeof TAXONOMY_SECTIONS;
  cities: string[];
}

interface AppContextValue {
  currentUser: CurrentUserProfile;
  clerkEnabled: boolean;
  isAuthenticated: boolean;
  taxonomy: TaxonomyData;
  toast: (text: string, tone?: ToastTone) => void;
  startLoader: () => void;
  stopLoader: () => void;
  isNavigating: boolean;
  refreshProfile: () => void;
}

const DEFAULT_TAXONOMY: TaxonomyData = {
  kinds: KINDS,
  kind_section: KIND_SECTION,
  sections: TAXONOMY_SECTIONS,
  cities: INDIAN_CITIES,
};

const AppContext = createContext<AppContextValue>({
  currentUser: CURRENT_USER,
  clerkEnabled: false,
  isAuthenticated: false,
  taxonomy: DEFAULT_TAXONOMY,
  toast: () => {},
  startLoader: () => {},
  stopLoader: () => {},
  isNavigating: false,
  refreshProfile: () => {},
});

export function useApp() {
  return useContext(AppContext);
}

function RouteChangeDetector({
  onRouteSettled,
  onRouteStart,
}: {
  onRouteSettled: () => void;
  onRouteStart: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prevKeyRef = useRef('');

  useEffect(() => {
    const key = `${pathname}?${searchParams?.toString() || ''}`;
    if (prevKeyRef.current && prevKeyRef.current !== key) {
      onRouteSettled();
    }
    prevKeyRef.current = key;
  }, [pathname, searchParams, onRouteSettled]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest('a');
      if (!target) return;
      const href = target.getAttribute('href');
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('http') ||
        target.target === '_blank'
      ) {
        return;
      }
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (href !== currentUrl) {
        onRouteStart();
      }
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [onRouteStart]);

  return null;
}

function ClerkUserSync({
  onSync,
}: {
  onSync: (user: CurrentUserProfile, signedIn: boolean) => void;
}) {
  const { isLoaded, isSignedIn, user } = useUser();

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn || !user) {
      onSync(CURRENT_USER, false);
      return;
    }

    const name =
      user.fullName?.trim() ||
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.username ||
      'SetHouse Member';
    const email =
      user.primaryEmailAddress?.emailAddress ||
      user.emailAddresses?.[0]?.emailAddress ||
      '';

    onSync(
      {
        id: user.id,
        slug: slugifyOwnerName(user.username || name || user.id),
        name,
        studioName: name,
        city: 'Mumbai',
        pickupAddress: '',
        email,
        bio: 'Complete provider verification to publish listings.',
        gstNumber: null,
        verificationStatus: 'incomplete',
      },
      true
    );
  }, [isLoaded, isSignedIn, user, onSync]);

  return null;
}

export function AppProvider({
  children,
  clerkEnabled = false,
}: {
  children: React.ReactNode;
  clerkEnabled?: boolean;
}) {
  const [resolvedUser, setResolvedUser] =
    useState<CurrentUserProfile>(CURRENT_USER);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [profileRefreshSeq, setProfileRefreshSeq] = useState(0);

  const handleSyncUser = useCallback(
    (nextUser: CurrentUserProfile, signedIn: boolean) => {
      setResolvedUser(nextUser);
      setIsAuthenticated(signedIn);
    },
    []
  );

  const refreshProfile = useCallback(() => {
    setProfileRefreshSeq((seq) => seq + 1);
  }, []);

  const [taxonomy, setTaxonomy] = useState<TaxonomyData>(DEFAULT_TAXONOMY);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [progress, setProgress] = useState<number>(0);
  const [visible, setVisible] = useState<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (trickleRef.current) clearInterval(trickleRef.current);
  }, []);

  const startLoader = useCallback(() => {
    clearTimers();
    setVisible(true);
    setProgress(28);
    trickleRef.current = setInterval(() => {
      setProgress((prev) =>
        prev < 86 ? prev + Math.max(2, (90 - prev) * 0.18) : prev
      );
    }, 140);
  }, [clearTimers]);

  const stopLoader = useCallback(() => {
    clearTimers();
    setProgress(100);
    timerRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 220);
  }, [clearTimers]);

  const toast = useCallback((text: string, tone: ToastTone = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(
      () => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      },
      tone === 'error' ? 5500 : 3600
    );
  }, []);

  useEffect(() => {
    fetch('/api/taxonomy')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setTaxonomy(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (clerkEnabled && !isAuthenticated) return;
    const controller = new AbortController();

    fetch('/api/profile', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const p = data?.profile;
        if (!p) return;
        setResolvedUser((prev) => {
          if (p.user_id && prev.id !== p.user_id) return prev;
          return {
            ...prev,
            slug: p.slug || prev.slug,
            studioName: p.studio_name || prev.studioName,
            city: p.city || prev.city,
            pickupAddress: p.pickup_address ?? prev.pickupAddress,
            bio: p.about_bio || prev.bio,
            gstNumber: p.gst_number ?? prev.gstNumber,
            verificationStatus:
              p.verification_status === 'verified' ? 'verified' : 'incomplete',
          };
        });
      })
      .catch(() => {});

    return () => controller.abort();
  }, [clerkEnabled, isAuthenticated, resolvedUser.id, profileRefreshSeq]);

  return (
    <AppContext.Provider
      value={{
        currentUser: resolvedUser,
        clerkEnabled,
        isAuthenticated,
        taxonomy,
        toast,
        startLoader,
        stopLoader,
        isNavigating: visible,
        refreshProfile,
      }}
    >
      {clerkEnabled && <ClerkUserSync onSync={handleSyncUser} />}
      <Suspense fallback={null}>
        <RouteChangeDetector
          onRouteStart={startLoader}
          onRouteSettled={stopLoader}
        />
      </Suspense>

      {/* Universal Top Progress Bar Loader */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden"
        role="progressbar"
        aria-hidden={!visible}
        aria-valuenow={Math.round(progress)}
      >
        <AnimatePresence>
          {visible && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                width: `${progress}%`,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="h-full bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-400 shadow-[0_0_12px_rgba(245,158,11,0.8)]"
            />
          )}
        </AnimatePresence>
      </div>

      {children}

      {/* Floating Toast Stack */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6"
        aria-live="polite"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-2xl ${
                t.tone === 'error'
                  ? 'border-rose-500/40 bg-[#231216] text-rose-200'
                  : t.tone === 'info'
                    ? 'border-sky-500/40 bg-[#111C2A] text-sky-100'
                    : 'border-emerald-500/40 bg-[#0F241D] text-emerald-200'
              }`}
            >
              {t.tone === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              ) : t.tone === 'info' ? (
                <Info className="h-4 w-4 shrink-0 text-sky-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              )}
              <span className="flex-1">{t.text}</span>
              <button
                type="button"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== t.id))
                }
                aria-label="Dismiss notification"
                className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppContext.Provider>
  );
}
