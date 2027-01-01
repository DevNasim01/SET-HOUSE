export const CLERK_APPLICATION_ID = 'app_3OI6cQb4z7gejJOkW1GBFWHmlFS';

export function isClerkConfigured(): boolean {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim();
  const secretKey = process.env.CLERK_SECRET_KEY?.trim();

  return Boolean(
    publishableKey &&
      secretKey &&
      publishableKey.startsWith('pk_') &&
      secretKey.startsWith('sk_') &&
      !publishableKey.includes('<') &&
      !secretKey.includes('<')
  );
}

export function slugifyOwnerName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || 'sethouse-member';
}
