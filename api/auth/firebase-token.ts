import {
  ensureFirebaseAdminAuth,
  getVerifiedSessionUser,
  isAllowedOrigin,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/discord.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!isAllowedOrigin(req)) {
    sendJson(res, 403, { error: 'Forbidden origin' });
    return;
  }

  const user = getVerifiedSessionUser(req);
  if (!user) {
    sendJson(res, 401, { error: 'Discord session not found' });
    return;
  }

  const { adminAuth, error } = ensureFirebaseAdminAuth();
  if (!adminAuth) {
    sendJson(res, 200, {
      customToken: null,
      needsFirebaseAdminConfig: true,
      error: error || 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured.',
    });
    return;
  }

  const safeEmail = user.emailVerified ? user.email : `${user.discordId}@discord.monolith`;
  const uid = `discord_${user.discordId}`;

  try {
    const customToken = await adminAuth.createCustomToken(uid, {
      email: safeEmail,
      email_verified: true,
      discordId: user.discordId,
      discordHandle: user.discordHandle,
      provider: 'discord',
    });
    sendJson(res, 200, { customToken, uid, user: { ...user, email: safeEmail } });
  } catch (err) {
    console.error('Firebase custom token error:', err);
    sendJson(res, 200, {
      customToken: null,
      needsFirebaseAdminConfig: true,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to sign Firebase custom token. Check FIREBASE_SERVICE_ACCOUNT_JSON.',
    });
  }
}
