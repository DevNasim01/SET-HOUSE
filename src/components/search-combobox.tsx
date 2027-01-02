'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import {
  interpretSearchQuery,
  ListingKind,
  SearchInterpretation,
} from '@/lib/taxonomy';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@/components/ui/popover';
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';

const POPULAR_SUGGESTIONS: Array<{
  label: string;
  query: string;
  kind?: ListingKind;
  category?: string;
  sublabel: string;
}> = [
  {
    label: 'Cinema cameras',
    query: 'Cinema cameras',
    kind: 'equipment_hire',
    category: 'cinema-camera',
    sublabel: 'Equipment hire · Camera',
  },
  {
    label: 'LED & HMI lights',
    query: 'LED lights',
    kind: 'equipment_hire',
    category: 'led-lights',
    sublabel: 'Equipment hire · Lighting & grip',
  },
  {
    label: 'Cinematographer / DOP',
    query: 'Cinematographer',
    kind: 'professional',
    category: 'cinematographer',
    sublabel: 'Professionals & crew',
  },
  {
    label: 'Shooting studios & sound stages',
    query: 'Studio',
    kind: 'facility',
    category: 'shooting-studio',
    sublabel: 'Studios & facilities',
  },
  {
    label: 'Farmhouse & heritage locations',
    query: 'Farmhouse',
    kind: 'location',
    category: 'farmhouse',
    sublabel: 'Shoot locations',
  },
  {
    label: 'Used & new gear for purchase (Self-Pickup)',
    query: '',
    kind: 'equipment_sale',
    sublabel: 'Equipment for sale · Platform Escrow & Self-Pickup',
  },
];

export function SearchCombobox({
  id = 'q',
  value,
  onValueChange,
  onPickInterpretation,
  onPickQuickKind,
  onQuickSearch,
  placeholder = 'Try “FX6”, “Alexa”, “gaffer”, “farmhouse”, “studio”…',
  className,
}: {
  id?: string;
  value: string;
  onValueChange: (val: string) => void;
  onPickInterpretation: (item: SearchInterpretation, detectedCity: string | null) => void;
  onPickQuickKind: (kind: ListingKind, category?: string) => void;
  onQuickSearch: (query: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const interpreted = useMemo(() => {
    if (!value.trim()) return null;
    return interpretSearchQuery(value);
  }, [value]);

  const matches = interpreted?.interpretations || [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div ref={containerRef} className={cn('relative flex-1', className)}>
          <label htmlFor={id} className="sr-only">
            What do you need?
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            id={id}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            autoComplete="off"
            value={value}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              onValueChange(e.target.value);
              if (!open) setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
            placeholder={placeholder}
            className="h-11 w-full rounded-lg bg-transparent pl-10 pr-9 text-sm sm:text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-500/50"
          />
          {value && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => {
                onValueChange('');
                inputRef.current?.focus();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-[#1B2432] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </PopoverAnchor>

      <PopoverContent
        align="start"
        sideOffset={10}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (containerRef.current?.contains(e.target as Node)) {
            e.preventDefault();
          }
        }}
        className="w-[min(calc(100vw-1.5rem),max(320px,var(--radix-popover-trigger-width,480px)))] p-0"
      >
        <Command shouldFilter={false}>
          <CommandList id={listboxId}>
            {value.trim() ? (
              <>
                <CommandGroup heading="Search Query">
                  <CommandItem
                    value={`search-${value}`}
                    onSelect={() => {
                      setOpen(false);
                      onQuickSearch(value.trim());
                    }}
                  >
                    <Search className="h-4 w-4 text-amber-400 shrink-0" />
                    <span className="flex-1 truncate">
                      Search all listings for{' '}
                      <strong className="text-white">“{value.trim()}”</strong>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  </CommandItem>
                </CommandGroup>

                {matches.length > 0 && (
                  <>
                    <CommandSeparator />
                    <CommandGroup heading="Matching Categories">
                      {matches.slice(0, 6).map((m) => (
                        <CommandItem
                          key={`${m.kind}-${m.category}`}
                          value={`${m.kind}-${m.category}`}
                          onSelect={() => {
                            setOpen(false);
                            onPickInterpretation(
                              m,
                              interpreted?.detected_city || null
                            );
                          }}
                        >
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate font-medium text-slate-100">
                              {m.label}
                            </span>
                            <span className="truncate text-[11px] text-slate-400">
                              {m.kind_label} · {m.group}
                              {interpreted?.detected_city
                                ? ` · ${interpreted.detected_city}`
                                : ''}
                            </span>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </>
                )}
              </>
            ) : (
              <CommandGroup heading="Popular Production Searches">
                {POPULAR_SUGGESTIONS.map((item) => (
                  <CommandItem
                    key={item.label}
                    value={item.label}
                    onSelect={() => {
                      setOpen(false);
                      if (item.kind) {
                        onPickQuickKind(item.kind, item.category);
                      } else {
                        onValueChange(item.query);
                        onQuickSearch(item.query);
                      }
                    }}
                  >
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium text-slate-100">
                        {item.label}
                      </span>
                      <span className="truncate text-[11px] text-slate-400">
                        {item.sublabel}
                      </span>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
