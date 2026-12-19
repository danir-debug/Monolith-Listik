import {
  STATE_COOKIE_NAME,
  STATE_MAX_AGE_SECONDS,
  appendSetCookie,
  buildCookieHeader,
  createSignedStateCookieValue,
  getRedirectUri,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from '../_lib/discord.js';

const DISCORD_AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';
const DISCORD_SCOPE = 'identify email';

export default function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const clientId = process.env['DISCORD_CLIENT_ID']?.trim();
  const clientSecret = process.env['DISCORD_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) {
    sendJson(res, 500, {
      error:
        'DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET must be set in Vercel Environment Variables.',
    });
    return;
  }

  const created = createSignedStateCookieValue();
  if (!created) {
    sendJson(res, 500, { error: 'Failed to initialize OAuth state.' });
    return;
  }

  appendSetCookie(
    res,
    buildCookieHeader(req, STATE_COOKIE_NAME, created.cookieValue, STATE_MAX_AGE_SECONDS)
  );

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri(req),
    response_type: 'code',
    scope: DISCORD_SCOPE,
    state: created.state,
    prompt: 'consent',
  });

  sendJson(res, 200, { url: `${DISCORD_AUTHORIZE_URL}?${params.toString()}` });
}
