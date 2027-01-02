export interface CurrentUserProfile {
  id: string;
  slug: string;
  name: string;
  studioName: string;
  city: string;
  pickupAddress: string;
  email: string;
  bio: string;
  gstNumber: string | null;
  verificationStatus: 'verified' | 'incomplete';
}

export const CURRENT_USER: CurrentUserProfile = {
  id: 'demo-vendor-1',
  slug: 'kinogrip-studios',
  name: 'Aarav Mehta',
  studioName: 'KinoGrip Studios Andheri',
  city: 'Mumbai',
  pickupAddress: 'Plot 18, Veera Desai Industrial Estate, Andheri West, Mumbai',
  email: 'aarav@sethouse.in',
  bio: 'Line producer & cinema equipment house based in Andheri West, Mumbai.',
  gstNumber: null,
  verificationStatus: 'verified',
};
