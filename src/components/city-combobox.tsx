'use client';

import React, { useId, useState } from 'react';
import { Check, ChevronsUpDown, MapPin, X } from 'lucide-react';
import { INDIAN_CITIES } from '@/lib/taxonomy';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';

export function CityCombobox({
  id,
  value,
  onChange,
  placeholder = 'All cities',
  allowClear = true,
  variant = 'field',
  className,
}: {
  id?: string;
  value: string;
  onChange: (nextCity: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  variant?: 'hero' | 'field';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const listboxId = useId();

  const trimmedSearch = searchTerm.trim();
  const hasExactMatch = INDIAN_CITIES.some(
    (c) => c.toLowerCase() === trimmedSearch.toLowerCase()
  );

  function selectCity(next: string) {
    onChange(next);
    setSearchTerm('');
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-label="Select city"
          className={cn(
            'flex w-full items-center justify-between gap-2 text-left transition-colors focus-visible:outline-none cursor-pointer',
            variant === 'hero'
              ? 'h-11 rounded-lg bg-transparent px-3 text-sm sm:text-base text-slate-100 hover:bg-[#171E2B]/70 focus-visible:ring-1 focus-visible:ring-amber-500/60'
              : 'h-10 rounded-lg border border-[#242E3D] bg-[#0D1118] px-3.5 text-sm text-slate-100 hover:border-slate-600 focus-visible:border-amber-500 focus-visible:ring-1 focus-visible:ring-amber-500/60',
            className
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <span
              className={cn(
                'truncate',
                value ? 'text-slate-100 font-medium' : 'text-slate-500'
              )}
            >
              {value || placeholder}
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1">
            {allowClear && value && (
              <span
                role="button"
                tabIndex={0}
                aria-label="Clear city filter"
                onClick={(e) => {
                  e.stopPropagation();
                  selectCity('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    selectCity('');
                  }
                }}
                className="rounded p-0.5 text-slate-400 hover:bg-[#1F2937] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronsUpDown className="h-3.5 w-3.5 text-slate-500" />
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={8}
        className="w-[max(260px,var(--radix-popover-trigger-width))] max-w-[calc(100vw-1.5rem)] p-0"
      >
        <Command shouldFilter={true}>
          <CommandInput
            placeholder="Search city or hub..."
            value={searchTerm}
            onValueChange={setSearchTerm}
          />
          <CommandList id={listboxId}>
            <CommandEmpty>No matching preset city.</CommandEmpty>
            {allowClear && (
              <CommandGroup>
                <CommandItem
                  value="__all_cities__"
                  onSelect={() => selectCity('')}
                >
                  <Check
                    className={cn(
                      'h-3.5 w-3.5 text-amber-400',
                      value === '' ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  <span>All production hubs</span>
                </CommandItem>
              </CommandGroup>
            )}
            {allowClear && <CommandSeparator />}
            <CommandGroup heading="Production Hubs">
              {INDIAN_CITIES.map((city) => (
                <CommandItem
                  key={city}
                  value={city}
                  onSelect={() => selectCity(city)}
                >
                  <Check
                    className={cn(
                      'h-3.5 w-3.5 text-amber-400',
                      value.toLowerCase() === city.toLowerCase()
                        ? 'opacity-100'
                        : 'opacity-0'
                    )}
                  />
                  <span>{city}</span>
                </CommandItem>
              ))}
              {trimmedSearch && !hasExactMatch && (
                <CommandItem
                  value={trimmedSearch}
                  onSelect={() => selectCity(trimmedSearch)}
                >
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  <span>Use “{trimmedSearch}”</span>
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
