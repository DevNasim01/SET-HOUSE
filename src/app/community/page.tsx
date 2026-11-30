'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { Users, PlusCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApp } from '@/components/app-provider';

export default function CommunityPage() {
  const { stopLoader, toast } = useApp();

  useEffect(() => {
    stopLoader();
  }, [stopLoader]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Production Community
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Crew call-outs, urgent gear requirements, and regional shoot notices.
        </p>
      </div>

      <Card className="p-12 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#242E3D] bg-[#0A0D12]">
          <Users className="h-6 w-6 text-slate-400" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg font-bold text-white">
            No community posts yet
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            This community feed is an empty placeholder for Phase 1. Explore
            active equipment and studio listings or publish a new listing below.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/">
            <Button variant="secondary">
              <Search className="h-4 w-4" />
              Explore Listings
            </Button>
          </Link>
          <Link href="/listings/new">
            <Button>
              <PlusCircle className="h-4 w-4" />
              Publish New Listing
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              toast('Demo requirement post button clicked', 'info')
            }
          >
            Demo Post Requirement
          </Button>
        </div>
      </Card>
    </div>
  );
}
