import type { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';

export const ADMIN_EMAILS = ['oobilgo180@gmail.com', 'danilaoponner@gmail.com'];
export const ADMIN_ACCOUNT_LABEL = 'hertzgmd';

export function isVerifiedAdmin(
  user: User | null,
  tokenClaims?: { email?: unknown; email_verified?: unknown } | null
): boolean {
  if (!user) return false;
  if (user.emailVerified) {
    const email = (user.email || user.providerData?.[0]?.email || '').toLowerCase();
    if (ADMIN_EMAILS.includes(email)) return true;
  }
  if (tokenClaims && tokenClaims.email_verified === true && typeof tokenClaims.email === 'string') {
    return ADMIN_EMAILS.includes(tokenClaims.email.toLowerCase());
  }
  return false;
}

export async function checkIsAdminInDb(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}
