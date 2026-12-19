import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  STATE_COOKIE_NAME,
  appendSetCookie,
  buildCookieHeader,
  buildDiscordAvatarUrl,
  clearCookieHeader,
  createSignedSessionCookieValue,
  getQueryParam,
  getRedirectUri,
  normalizeDiscordHandleFromUsername,
  parseCookies,
  renderOAuthCallbackHtml,
  sendHtml,
  verifySignedState,
  type ApiRequest,
  type ApiResponse,
  type DiscordSessionUser,
} from '../_lib/discord.js';

const DISCORD_TOKEN_URL = 'https://discord.com/api/oauth2/token';
const DISCORD_USER_URL = 'https://discord.com/api/users/@me';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const error = getQueryParam(req, 'error');
  const code = getQueryParam(req, 'code');
  const state = getQueryParam(req, 'state');
  const cookies = parseCookies(req);
  const stateCookie = cookies[STATE_COOKIE_NAME];

  appendSetCookie(res, clearCookieHeader(req, STATE_COOKIE_NAME));

  if (error || !code || !verifySignedState(state, stateCookie)) {
    sendHtml(res, 400, renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
    return;
  }

  const clientId = process.env['DISCORD_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['DISCORD_CLIENT_SECRET']?.trim() || '';
  if (!clientId || !clientSecret) {
    sendHtml(
      res,
      500,
      renderOAuthCallbackHtml(false, 'Discord OAuth is not configured on the server.')
    );
    return;
  }

  try {
    const tokenResp = await fetch(DISCORD_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: getRedirectUri(req),
      }),
    });

    const tokenText = await tokenResp.text();
    let tokenData: { access_token?: string; error?: string; error_description?: string } = {};
    try {
      tokenData = JSON.parse(tokenText) as typeof tokenData;
    } catch {
      throw new Error('Unexpected response from Discord token endpoint');
    }

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const userResp = await fetch(DISCORD_USER_URL, {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/json',
      },
    });
    if (!userResp.ok) {
      throw new Error('Failed to fetch Discord profile');
    }

    const discordData = (await userResp.json()) as {
      id?: string;
      username?: string;
      global_name?: string | null;
      avatar?: string | null;
      discriminator?: string;
      email?: string | null;
      verified?: boolean;
    };

    if (!discordData.id || !discordData.username) {
      throw new Error('Incomplete Discord profile received');
    }

    const discordHandle = normalizeDiscordHandleFromUsername(discordData.username);
    const displayName =
      (discordData.global_name || discordData.username).trim().slice(0, 60) || 'Player';
    const photoURL = buildDiscordAvatarUrl(
      discordData.id,
      discordData.avatar,
      discordData.discriminator
    );
    const hasVerifiedEmail = Boolean(
      typeof discordData.email === 'string' &&
        discordData.email.includes('@') &&
        discordData.verified === true
    );
    const email = hasVerifiedEmail
      ? discordData.email!.trim().toLowerCase()
      : `${discordData.id}@discord.monolith`;

    const user: DiscordSessionUser = {
      discordId: discordData.id,
      username: discordData.username,
      discordHandle,
      displayName,
      photoURL,
      email,
      emailVerified: hasVerifiedEmail,
    };

    const sessionCookie = createSignedSessionCookieValue(user);
    if (!sessionCookie) {
      throw new Error('Failed to sign session cookie');
    }

    appendSetCookie(
      res,
      buildCookieHeader(req, SESSION_COOKIE_NAME, sessionCookie, SESSION_MAX_AGE_SECONDS)
    );
    sendHtml(res, 200, renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Discord OAuth callback error:', err);
    sendHtml(res, 500, renderOAuthCallbackHtml(false, 'Discord token exchange failed'));
  }
}
