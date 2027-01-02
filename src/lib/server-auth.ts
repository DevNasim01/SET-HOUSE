import { auth, currentUser } from '@clerk/nextjs/server';
import { CURRENT_USER, CurrentUserProfile } from './current-user';
import { isClerkConfigured, slugifyOwnerName } from './clerk-config';

export interface ResolvedServerActor {
  clerkEnabled: boolean;
  authenticated: boolean;
  user: CurrentUserProfile | null;
}

export async function getResolvedServerActor(): Promise<ResolvedServerActor> {
  if (!isClerkConfigured()) {
    return {
      clerkEnabled: false,
      authenticated: true,
      user: CURRENT_USER,
    };
  }

  const { userId } = await auth();
  if (!userId) {
    return {
      clerkEnabled: true,
      authenticated: false,
      user: null,
    };
  }

  const clerkUser = await currentUser();
  const fullName =
    clerkUser?.fullName?.trim() ||
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(' ').trim() ||
    clerkUser?.username ||
    'SetHouse Member';
  const email =
    clerkUser?.primaryEmailAddress?.emailAddress ||
    clerkUser?.emailAddresses?.[0]?.emailAddress ||
    '';

  return {
    clerkEnabled: true,
    authenticated: true,
    user: {
      id: userId,
      slug: slugifyOwnerName(clerkUser?.username || fullName || userId),
      name: fullName,
      studioName: fullName,
      city: 'Mumbai',
      pickupAddress: '',
      email,
      bio: 'Verified SetHouse member.',
      gstNumber: null,
      verificationStatus: 'incomplete',
    },
  };
}
