export interface CurrentUserProfile {
  id: string;
  slug: string;
  name: string;
  studioName: string;
  city: string;
  email: string;
  bio: string;
}

export const CURRENT_USER: CurrentUserProfile = {
  id: 'demo-vendor-1',
  slug: 'kinogrip-studios',
  name: 'Aarav Mehta',
  studioName: 'KinoGrip Studios Andheri',
  city: 'Mumbai',
  email: 'aarav@sethouse.in',
  bio: 'Line producer & equipment partner based in Andheri West, Mumbai.',
};
