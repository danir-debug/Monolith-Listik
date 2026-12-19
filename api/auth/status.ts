import {
  getVerifiedSessionUser,
  isDiscordConfigured,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/discord.js';

export default function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const user = getVerifiedSessionUser(req);
  sendJson(res, 200, {
    connected: Boolean(user),
    configured: isDiscordConfigured(),
    firebaseAdminConfigured: Boolean(process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim()),
    user,
  });
}
