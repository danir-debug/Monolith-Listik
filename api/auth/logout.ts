import {
  SESSION_COOKIE_NAME,
  appendSetCookie,
  clearCookieHeader,
  isAllowedOrigin,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/discord.js';

export default function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!isAllowedOrigin(req)) {
    sendJson(res, 403, { error: 'Forbidden origin' });
    return;
  }

  appendSetCookie(res, clearCookieHeader(req, SESSION_COOKIE_NAME));
  sendJson(res, 200, { ok: true });
}
