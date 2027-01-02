'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  MapPin,
  SlidersHorizontal,
  ArrowLeft,
  Play,
  Pause,
  PlusCircle,
  RotateCcw,
  ArrowUpDown,
} from 'lucide-react';
import { ListingRecord, toLocalISODate } from '@/lib/rules';
import { SearchInterpretation, ListingKind } from '@/lib/taxonomy';
import { ListingCard } from '@/components/listing-card';
import { SearchCombobox } from '@/components/search-combobox';
import { CityCombobox } from '@/components/city-combobox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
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
    text: 'Verified cinema lenses, camera bodies and grip from working rental houses — free membership, 2%+2% platform fee, self-pickup.',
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
              i === index
                ? 'w-7 bg-amber-400'
                : 'w-3 bg-slate-700 hover:bg-slate-500'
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

  const maxPriceParam = searchParams.get('max_price') || '';
  const minRatingParam = searchParams.get('min_rating') || '';
  const verifiedParam = searchParams.get('verified') === '1';
  const conditionParam = searchParams.get('condition') || '';
  const availableFromParam = searchParams.get('available_from') || '';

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

  const [maxPrice, setMaxPrice] = useState(maxPriceParam);
  const [minRating, setMinRating] = useState(minRatingParam);
  const [verifiedOnly, setVerifiedOnly] = useState(verifiedParam);
  const [condition, setCondition] = useState(conditionParam);
  const [availableFrom, setAvailableFrom] = useState(availableFromParam);
  const [geoStatus, setGeoStatus] = useState<string>('');
  const [retryToken, setRetryToken] = useState(0);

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
    if (!qParam || categoryParam) return;
    const controller = new AbortController();

    fetch(`/api/search/interpret?q=${encodeURIComponent(qParam)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Interpret failed'))))
      .then((data) => {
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
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setInterpretations([]);
      });

    return () => {
      controller.abort();
    };
  }, [qParam, categoryParam, cityParam, updateUrlParams]);

  // Fetch listings matching current parameters with AbortController
  useEffect(() => {
    const controller = new AbortController();

    const params = new URLSearchParams();
    params.set('sort', sortParam);
    if (categoryParam) params.set('category', categoryParam);
    if (kindParam) params.set('kind', kindParam);
    if (qParam && !categoryParam) params.set('q', qParam);
    if (cityParam) params.set('city', cityParam);

    if (maxPriceParam) params.set('max_price', maxPriceParam);
    if (minRatingParam) params.set('min_rating', minRatingParam);
    if (conditionParam) params.set('condition', conditionParam);
    if (availableFromParam) params.set('available_from', availableFromParam);
    if (verifiedParam) params.set('verified_only', 'true');

    fetch(`/api/listings?${params.toString()}`, { signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.detail || `Request failed (${r.status}).`);
        }
        return data;
      })
      .then((data) => {
        setListings(data.results || []);
        setTotalCount(data.total || 0);
        setListingError('');
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setListings([]);
        setTotalCount(0);
        setListingError(
          err instanceof Error
            ? err.message
            : 'Could not load listings. Check your connection and try again.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          stopLoader();
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    qParam,
    cityParam,
    kindParam,
    categoryParam,
    sortParam,
    maxPriceParam,
    minRatingParam,
    verifiedParam,
    conditionParam,
    availableFromParam,
    retryToken,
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
    setFiltersOpen(false);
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

  const activeFiltersCount = [
    maxPriceParam,
    minRatingParam,
    verifiedParam ? '1' : '',
    conditionParam,
    availableFromParam,
  ].filter(Boolean).length;

  const hasActiveSearch = Boolean(
    qParam || categoryParam || kindParam || cityParam || activeFiltersCount > 0
  );

  const activeInterpretations =
    qParam && !categoryParam ? interpretations : null;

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
          <SearchCombobox
            id="q"
            className="flex-[2]"
            value={queryInput}
            onValueChange={setQueryInput}
            onQuickSearch={(q) => handleSearchSubmit(undefined, q)}
            onPickInterpretation={(interp, detectedCity) => {
              const targetCity = detectedCity || cityInput.trim() || null;
              if (detectedCity) setCityInput(detectedCity);
              setQueryInput(interp.label);
              updateUrlParams({
                q: interp.label,
                kind: interp.kind,
                category: interp.category,
                city: targetCity,
              });
            }}
            onPickQuickKind={(kind: ListingKind, category?: string) => {
              updateUrlParams({
                q: null,
                kind,
                category: category || null,
                city: cityInput.trim() || null,
              });
            }}
          />

          <div className="flex-1 sm:border-l sm:border-[#242E3D] sm:pl-2">
            <CityCombobox
              id="city"
              variant="hero"
              value={cityInput}
              placeholder="All cities"
              onChange={(nextCity) => {
                setCityInput(nextCity);
                updateUrlParams({ city: nextCity || null });
              }}
            />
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
            const activeChip = qParam.toLowerCase() === chip.toLowerCase();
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
      {activeInterpretations &&
        activeInterpretations.length > 1 && (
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
              {activeInterpretations.map((interp) => (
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
            {(categoryParam || kindParam) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  updateUrlParams({ kind: null, category: null })
                }
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change category
              </Button>
            )}

            {/* shadcn Select for Sort */}
            <div className="flex items-center gap-2">
              <Select
                value={sortParam}
                onValueChange={(val) => updateUrlParams({ sort: val })}
              >
                <SelectTrigger
                  id="sort-select"
                  aria-label="Sort listings"
                  className="h-9 w-[178px] bg-[#11161F] text-xs font-medium"
                >
                  <div className="flex min-w-0 items-center gap-1.5 truncate">
                    <ArrowUpDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <SelectValue placeholder="Sort by" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="relevant">Newest first</SelectItem>
                  <SelectItem value="cheapest">Price: Low to High</SelectItem>
                  <SelectItem value="best_rated">Best rated</SelectItem>
                  <SelectItem value="closest">Closest hub</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* shadcn Popover for Filters */}
            <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant={activeFiltersCount > 0 ? 'secondary' : 'outline'}
                  size="sm"
                  aria-expanded={filtersOpen}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Filters
                  {activeFiltersCount > 0 && (
                    <Badge variant="default" className="ml-0.5 px-1.5 py-0 text-[10px]">
                      {activeFiltersCount}
                    </Badge>
                  )}
                </Button>
              </PopoverTrigger>

              <PopoverContent
                align="start"
                sideOffset={8}
                className="w-[min(calc(100vw-1.5rem),460px)] p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3 border-b border-[#1E2633] pb-3">
                  <div>
                    <h2 className="text-sm font-bold text-white">
                      Filter Listings
                    </h2>
                    <p className="text-xs text-slate-400">
                      Narrow by budget, shoot date, rating, or gear condition.
                    </p>
                  </div>
                  {activeFiltersCount > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="shrink-0 text-xs font-medium text-amber-400 hover:underline cursor-pointer"
                    >
                      Reset all
                    </button>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="maxp"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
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
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Available on date
                    </label>
                    <Input
                      id="avail"
                      type="date"
                      min={toLocalISODate()}
                      value={availableFrom}
                      onChange={(e) => setAvailableFrom(e.target.value)}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="minr"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Minimum rating
                    </label>
                    <Select
                      value={minRating || 'any'}
                      onValueChange={(val) =>
                        setMinRating(val === 'any' ? '' : val)
                      }
                    >
                      <SelectTrigger id="minr" aria-label="Minimum rating">
                        <SelectValue placeholder="Any rating" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">Any rating</SelectItem>
                        <SelectItem value="3">3.0★ and above</SelectItem>
                        <SelectItem value="4">4.0★ and above</SelectItem>
                        <SelectItem value="4.5">4.5★ and above</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <label
                      htmlFor="cond-filter"
                      className="mb-1.5 block text-xs font-medium text-slate-300"
                    >
                      Sale condition
                    </label>
                    <Select
                      value={condition || 'any'}
                      onValueChange={(val) =>
                        setCondition(val === 'any' ? '' : val)
                      }
                    >
                      <SelectTrigger
                        id="cond-filter"
                        aria-label="Sale condition"
                      >
                        <SelectValue placeholder="Any condition" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="any">Any condition</SelectItem>
                        <SelectItem value="new">New / Sealed</SelectItem>
                        <SelectItem value="used">Used / Inspected</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 pt-1 text-sm text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    className="h-4 w-4 appearance-none rounded border border-[#2C3849] bg-[#0D1118] checked:border-emerald-500 checked:bg-emerald-500 checked:bg-[url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2016%2016%22%20fill%3D%22none%22%20stroke%3D%22%230A0D12%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpolyline%20points%3D%223.5%208.5%206.5%2011.5%2012.5%204.5%22%2F%3E%3C%2Fsvg%3E')] bg-center bg-no-repeat transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer"
                  />
                  <span>SetHouse Verified listings only</span>
                </label>

                <div className="flex items-center justify-end gap-2 border-t border-[#1E2633] pt-3">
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
                      setFiltersOpen(false);
                      toast('Filters applied', 'info');
                    }}
                  >
                    Apply filters
                  </Button>
                </div>
              </PopoverContent>
            </Popover>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setCityInput('Mumbai');
                setGeoStatus('Mumbai production hub');
                updateUrlParams({ city: 'Mumbai' });
                toast('Showing listings in Mumbai production hub', 'info');
              }}
            >
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              Use my hub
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

        {/* Listings Grid or Loading Skeletons */}
        {loading ? (
          <ListingGridSkeleton count={6} />
        ) : listingError ? (
          <Card className="p-10 text-center space-y-4">
            <p className="text-sm text-rose-300">{listingError}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                setRetryToken((t) => t + 1);
              }}
            >
              Retry loading
            </Button>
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
