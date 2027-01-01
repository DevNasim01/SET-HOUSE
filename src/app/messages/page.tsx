'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { MessageSquare, CalendarCheck2, PlusCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApp } from '@/components/app-provider';

export default function MessagesPage() {
  const { stopLoader } = useApp();

  useEffect(() => {
    stopLoader();
  }, [stopLoader]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Messages
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Direct vendor and crew threads for your production inquiries.
        </p>
      </div>

      <Card className="p-12 text-center space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[#242E3D] bg-[#0A0D12]">
          <MessageSquare className="h-6 w-6 text-slate-400" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-lg font-bold text-white">
            No messages yet
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Messages will appear here when the messaging feature is available.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/bookings">
            <Button variant="secondary">
              <CalendarCheck2 className="h-4 w-4" />
              Go to Bookings
            </Button>
          </Link>
          <Link href="/listings/new">
            <Button>
              <PlusCircle className="h-4 w-4" />
              Create New Listing
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
