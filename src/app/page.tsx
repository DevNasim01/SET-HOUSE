'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Search,
  MapPin,
  SlidersHorizontal,
  ArrowLeft,
  Play,
  Pause,
  PlusCircle,
  RotateCcw,
} from 'lucide-react';
import { ListingRecord } from '@/lib/rules';
import { SearchInterpretation, INDIAN_CITIES } from '@/lib/taxonomy';
import { ListingCard } from '@/components/listing-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ListingGridSkeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

const QUICK_CHIPS = [
  'Camera',
  'Lights',
  'Microphone',
  'Cinematographer',
  'Studio',
  'Farmhouse',
  'Gaffer',
  'Lenses',
];

const HIGHLIGHTS = [
  {
    title: 'Equipment hire',
    text: 'Cinema cameras, anamorphic lenses, LED lighting, sync audio and grip from verified vendors near you.',
    q: 'Camera',
    gradient: 'from-amber-500/20 via-[#131A26] to-[#11161F]',
  },
  {
    title: 'Creative professionals & crew',
    text: 'Directors of Photography, gaffers, 1st ACs, Steadicam operators, sound recordists and DI colourists.',
    q: 'Cinematographer',
    gradient: 'from-sky-500/20 via-[#131A26] to-[#11161F]',
  },
  {
    title: 'Studios & shoot locations',
    text: 'Acoustic sound stages, 3-wall cycloramas, green screen floors, brutalist villas and heritage havelis.',
    q: 'Studio',
    gradient: 'from-emerald-500/20 via-[#131A26] to-[#11161F]',
  },
  {
    title: 'Buy & sell production gear',
    text: 'Inspected cinema lenses, camera bodies and grip packages directly from working rental houses.',
    q: 'Lenses',
    gradient: 'from-orange-500/20 via-[#131A26] to-[#11161F]',
  },
];

function HighlightsCarousel({
  onPickQuery,
}: {
  onPickQuery: (query: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % HIGHLIGHTS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [paused]);

  const current = HIGHLIGHTS[index];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="SetHouse highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative overflow-hidden rounded-xl border border-[#1E2633] bg-gradient-to-r ${current.gradient} p-5 sm:p-6 transition-all duration-300`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div aria-live="polite" className="space-y-1">
          <p className="text-xs font-semibold tracking-wide text-amber-400">
            On SetHouse
          </p>
          <h2 className="text-xl font-bold text-white">{current.title}</h2>
          <p className="text-sm text-slate-300 max-w-2xl">{current.text}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => onPickQuery(current.q)}
          >
            Explore
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Resume rotation' : 'Pause rotation'}
          >
            {paused ? (
              <Play className="h-3.5 w-3.5" />
            ) : (
              <Pause className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      <div className="mt-4 flex gap-1.5">
        {HIGHLIGHTS.map((h, i) => (
          <button
            key={h.title}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Show ${h.title}`}
            className={`h-1.5 rounded-full transition-all cursor-pointer ${
              i === index ? 'w-7 bg-amber-400' : 'w-3 bg-slate-700 hover:bg-slate-500'
            }`}
          />
        ))}
      </div>
    </section>
  );
}

function HomeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { startLoader, stopLoader, toast } = useApp();

  const qParam = searchParams.get('q') || '';
  const cityParam = searchParams.get('city') || '';
  const kindParam = searchParams.get('kind') || '';
  const categoryParam = searchParams.get('category') || '';
  const sortParam = searchParams.get('sort') || 'relevant';

  const [queryInput, setQueryInput] = useState(qParam);
  const [cityInput, setCityInput] = useState(cityParam);
  const [interpretations, setInterpretations] = useState<
    SearchInterpretation[] | null
  >(null);
  const [listings, setListings] = useState<ListingRecord[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [listingError, setListingError] = useState<string>('');
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  const [maxPrice, setMaxPrice] = useState(searchParams.get('max_price') || '');
  const [minRating, setMinRating] = useState(
    searchParams.get('min_rating') || ''
  );
  const [verifiedOnly, setVerifiedOnly] = useState(
    searchParams.get('verified') === '1'
  );
  const [condition, setCondition] = useState(
    searchParams.get('condition') || ''
  );
  const [availableFrom, setAvailableFrom] = useState(
    searchParams.get('available_from') || ''
  );
  const [geoStatus, setGeoStatus] = useState<string>('');

  const updateUrlParams = useCallback(
    (updates: Record<string, string | null>) => {
      startLoader();
      setLoading(true);
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(updates)) {
        if (v) {
          next.set(k, v);
        } else {
          next.delete(k);
        }
      }
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, pathname, router, startLoader]
  );

  // Interpret query when q is set without a locked category
  useEffect(() => {
    let cancelled = false;
    if (!qParam || categoryParam) {
      Promise.resolve().then(() => {
        if (!cancelled) setInterpretations(null);
      });
      return () => {
        cancelled = true;
      };
    }
    fetch(`/api/search/interpret?q=${encodeURIComponent(qParam)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.detected_city && !cityParam) {
          setQueryInput(data.cleanedQuery);
          setCityInput(data.detected_city);
          updateUrlParams({
            q: data.cleanedQuery,
            city: data.detected_city,
          });
          return;
        }
        if (data.interpretations?.length === 1) {
          const single = data.interpretations[0];
          updateUrlParams({
            kind: single.kind,
            category: single.category,
          });
        } else {
          setInterpretations(data.interpretations || []);
        }
      })
      .catch(() => {
        if (!cancelled) setInterpretations([]);
      });

    return () => {
      cancelled = true;
    };
  }, [qParam, categoryParam, cityParam, updateUrlParams]);

  // Fetch listings matching current parameters
  useEffect(() => {
    let cancelled = false;

    const params = new URLSearchParams();
    params.set('sort', sortParam);
    if (categoryParam) params.set('category', categoryParam);
    if (kindParam) params.set('kind', kindParam);
    if (qParam && !categoryParam) params.set('q', qParam);
    if (cityParam) params.set('city', cityParam);

    for (const key of [
      'max_price',
      'min_rating',
      'condition',
      'available_from',
    ]) {
      const val = searchParams.get(key);
      if (val) params.set(key, val);
    }
    if (searchParams.get('verified') === '1') {
      params.set('verified_only', 'true');
    }

    fetch(`/api/listings?${params.toString()}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.detail || `Request failed (${r.status}).`);
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setListings(data.results || []);
        setTotalCount(data.total || 0);
        setListingError('');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setListings([]);
        setTotalCount(0);
        setListingError(
          err instanceof Error
            ? err.message
            : 'Could not load listings. Check your connection and try again.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          stopLoader();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    qParam,
    cityParam,
    kindParam,
    categoryParam,
    sortParam,
    searchParams,
    stopLoader,
  ]);

  function handleSearchSubmit(e?: React.FormEvent, overrideQuery?: string) {
    if (e) e.preventDefault();
    const nextQ = (overrideQuery !== undefined ? overrideQuery : queryInput).trim();
    updateUrlParams({
      q: nextQ || null,
      city: cityInput.trim() || null,
      kind: null,
      category: null,
    });
  }

  function handleClearAll() {
    setQueryInput('');
    setCityInput('');
    setMaxPrice('');
    setMinRating('');
    setVerifiedOnly(false);
    setCondition('');
    setAvailableFrom('');
    updateUrlParams({
      q: null,
      city: null,
      kind: null,
      category: null,
      max_price: null,
      min_rating: null,
      verified: null,
      condition: null,
      available_from: null,
    });
  }

  const hasActiveSearch = Boolean(
    qParam || categoryParam || kindParam || cityParam
  );

  return (
    <div className="space-y-8">
      {/* Hero & Search Section */}
      <section className={hasActiveSearch ? 'pt-1' : 'pt-4 sm:pt-8'}>
        {!hasActiveSearch && (
          <div className="mb-7 text-center">
            <h1 className="mx-auto text-3xl font-extrabold tracking-tight text-white sm:text-5xl [text-wrap:balance]">
              Find <span className="text-amber-400">gear</span>,{' '}
              <span className="text-sky-400">crew</span> &{' '}
              <span className="text-emerald-400">spaces</span> for your shoot
            </h1>
            <p className="mt-3 text-base text-slate-400 sm:text-lg">
              Cameras, lights, professionals, studios and shoot locations across
              India.
            </p>
          </div>
        )}

        <form
          onSubmit={(e) => handleSearchSubmit(e)}
          className="flex flex-col gap-2 rounded-xl border border-[#242E3D] bg-[#11161F] p-2 shadow-lg sm:flex-row sm:items-center"
        >
          <div className="relative flex-[2]">
            <label htmlFor="q" className="sr-only">
              What do you need?
            </label>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="q"
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Try “FX6”, “Alexa”, “gaffer”, “farmhouse”, “studio”…"
              className="h-11 w-full rounded-lg bg-transparent pl-10 pr-3 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <div className="relative flex-1 sm:border-l sm:border-[#242E3D] sm:pl-2">
            <label htmlFor="city" className="sr-only">
              City
            </label>
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="city"
              type="text"
              list="home-cities"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="City (e.g. Mumbai)"
              className="h-11 w-full rounded-lg bg-transparent pl-10 pr-3 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            <datalist id="home-cities">
              {INDIAN_CITIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={loading}
            loadingText="Searching…"
            className="sm:w-auto w-full px-7"
          >
            Search
          </Button>
        </form>

        {/* Quick Search Chips */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {QUICK_CHIPS.map((chip) => {
            const activeChip =
              qParam.toLowerCase() === chip.toLowerCase();
            return (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setQueryInput(chip);
                  handleSearchSubmit(undefined, chip);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 ${
                  activeChip
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-[#242E3D] bg-[#11161F] text-slate-300 hover:border-amber-500/50 hover:text-white'
                }`}
              >
                {chip}
              </button>
            );
          })}
          {hasActiveSearch && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Reset search
            </button>
          )}
        </div>
      </section>

      {/* Semantic Disambiguation Cards ("What did you mean by ...?") */}
      {interpretations &&
        interpretations.length > 1 &&
        !categoryParam && (
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-100">
                What did you mean by “{qParam}”?
              </h2>
              <span className="text-xs text-slate-400">
                Select a specific category below to narrow down results
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {interpretations.map((interp) => (
                <button
                  key={`${interp.kind}-${interp.category}`}
                  type="button"
                  onClick={() =>
                    updateUrlParams({
                      kind: interp.kind,
                      category: interp.category,
                    })
                  }
                  className="flex flex-col items-start rounded-xl border border-[#1E2633] bg-[#11161F] p-4 text-left transition-all duration-150 hover:border-amber-500/60 hover:bg-[#151C28] active:scale-[0.99] cursor-pointer"
                >
                  <span className="text-xs font-semibold text-amber-400">
                    {interp.kind_label}
                  </span>
                  <span className="mt-1 text-base font-bold text-white">
                    {interp.label}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-400">
                    {interp.group}
                  </span>
                </button>
              ))}
            </div>
          </motion.section>
        )}

      {/* Filter & Sort Controls Bar */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {categoryParam && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateUrlParams({ kind: null, category: null })
                }
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change category meaning
              </Button>
            )}

            <div className="flex items-center gap-2">
              <label htmlFor="sort-select" className="text-xs text-slate-400">
                Sort:
              </label>
              <select
                id="sort-select"
                aria-label="Sort"
                value={sortParam}
                onChange={(e) => updateUrlParams({ sort: e.target.value })}
                className="h-9 rounded-lg border border-[#242E3D] bg-[#11161F] px-3 text-xs font-medium text-slate-200 focus:outline-none focus:border-amber-500"
              >
                <option value="relevant">Newest</option>
                <option value="cheapest">Cheapest</option>
                <option value="best_rated">Best rated</option>
                <option value="closest">Closest</option>
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filters
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setGeoStatus('Using Mumbai production corridor (Andheri West)');
                toast('Location set to Mumbai production hub', 'info');
              }}
            >
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              Use my location
            </Button>

            {geoStatus && (
              <span className="text-xs text-slate-400">{geoStatus}</span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
            <span>
              <strong className="text-slate-100">{totalCount}</strong>{' '}
              {totalCount === 1 ? 'listing' : 'listings'} available
              {cityParam ? ` · ${cityParam}` : ''}
            </span>
          </div>
        </div>

        {/* Expandable Advanced Filters Drawer */}
        {filtersOpen && (
          <Card className="p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label
                  htmlFor="maxp"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Max budget (₹)
                </label>
                <Input
                  id="maxp"
                  type="number"
                  min={0}
                  placeholder="e.g. 25000"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="avail"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Available on date
                </label>
                <Input
                  id="avail"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="minr"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Minimum rating
                </label>
                <select
                  id="minr"
                  value={minRating}
                  onChange={(e) => setMinRating(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 text-sm text-slate-100"
                >
                  <option value="">Any rating</option>
                  <option value="3">3.0★ and above</option>
                  <option value="4">4.0★ and above</option>
                  <option value="4.5">4.5★ and above</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="cond-filter"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Sale condition
                </label>
                <select
                  id="cond-filter"
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 text-sm text-slate-100"
                >
                  <option value="">Any</option>
                  <option value="new">New</option>
                  <option value="used">Used</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="h-4 w-4 rounded accent-emerald-500"
                />
                <span>SetHouse Verified only</span>
              </label>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2 border-t border-[#1E2633] pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearAll}
              >
                Clear filters
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  updateUrlParams({
                    max_price: maxPrice || null,
                    min_rating: minRating || null,
                    verified: verifiedOnly ? '1' : null,
                    available_from: availableFrom || null,
                    condition: condition || null,
                  });
                  toast('Filters applied', 'info');
                }}
              >
                Apply filters
              </Button>
            </div>
          </Card>
        )}

        {/* Listings Grid or Loading Skeletons */}
        {loading ? (
          <ListingGridSkeleton count={6} />
        ) : listingError ? (
          <Card className="p-10 text-center">
            <p className="text-sm text-rose-300">{listingError}</p>
          </Card>
        ) : listings.length === 0 ? (
          <Card className="p-10 text-center space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-white">
                No listings matched this filter
              </h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Try resetting your filters or publish a new listing.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={handleClearAll}
              >
                Reset Search & Filters
              </Button>
              <Link href="/listings/new">
                <Button type="button">
                  <PlusCircle className="h-4 w-4" />
                  Publish New Listing
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        )}
      </section>

      {/* SetHouse Highlights Carousel */}
      <HighlightsCarousel
        onPickQuery={(q) => {
          setQueryInput(q);
          handleSearchSubmit(undefined, q);
        }}
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<ListingGridSkeleton count={6} />}>
      <HomeContent />
    </Suspense>
  );
}
