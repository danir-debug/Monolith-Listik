import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import cookieParser from 'cookie-parser';
import {
  applicationDefault,
  cert,
  getApps as getAdminApps,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  buildDiscordAvatarUrl,
  consumeOAuthState,
  createOAuthState,
  deleteOAuthSession,
  getOAuthSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  normalizeDiscordHandleFromUsername,
  renderOAuthCallbackHtml,
  saveOAuthSession,
  type DiscordSessionUser,
} from './server/oauthHelpers.ts';

dotenv.config();

const DISCORD_AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';
const DISCORD_TOKEN_URL = 'https://discord.com/api/oauth2/token';
const DISCORD_USER_URL = 'https://discord.com/api/users/@me';
const DISCORD_SCOPE = 'identify email';

function readFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return typeof parsed.projectId === 'string' ? parsed.projectId : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();

let firebaseAdminInitError: string | null = null;
function ensureFirebaseAdminAuth() {
  if (getAdminApps().length > 0) {
    return getAdminAuth();
  }
  const rawServiceAccount = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim();
  try {
    if (rawServiceAccount) {
      const parsed = JSON.parse(rawServiceAccount) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      initializeAdminApp({
        credential: cert({
          projectId: parsed.project_id || FIREBASE_PROJECT_ID,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key?.replace(/\\n/g, '\n'),
        }),
        projectId: parsed.project_id || FIREBASE_PROJECT_ID || undefined,
      });
    } else {
      initializeAdminApp({
        credential: applicationDefault(),
        projectId: FIREBASE_PROJECT_ID || undefined,
      });
    }
    firebaseAdminInitError = null;
    return getAdminAuth();
  } catch (err) {
    firebaseAdminInitError = err instanceof Error ? err.message : 'Admin SDK init failed';
    return null;
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function isDiscordConfigured(): boolean {
  return Boolean(
    process.env['DISCORD_CLIENT_ID']?.trim() &&
      process.env['DISCORD_CLIENT_SECRET']?.trim()
  );
}

// 1. Return Discord OAuth authorize URL and set browser-bound state nonce cookie
app.get('/api/auth/url', (_req, res) => {
  const clientId = process.env['DISCORD_CLIENT_ID']?.trim();
  const clientSecret = process.env['DISCORD_CLIENT_SECRET']?.trim();
  if (!clientId || !clientSecret) {
    res.status(500).json({
      error:
        'DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET are not configured in Settings > Secrets.',
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: DISCORD_SCOPE,
    state,
    prompt: 'consent',
  });
  res.json({ url: `${DISCORD_AUTHORIZE_URL}?${params.toString()}` });
});

// 2. OAuth callback handler (with and without trailing slash)
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
    return;
  }

  const clientId = process.env['DISCORD_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['DISCORD_CLIENT_SECRET']?.trim() || '';
  if (!clientId || !clientSecret) {
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Discord OAuth is not configured on the server.'));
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
        redirect_uri: getRedirectUri('/auth/callback'),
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
    const displayName = (discordData.global_name || discordData.username).trim().slice(0, 60) || 'Player';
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

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveOAuthSession(sessionId, tokenData.access_token, user);

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Discord OAuth callback error:', err);
    // Avoid 502/503/504: AI Studio's Nginx proxy intercepts them with warmup.html.
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Discord token exchange failed'));
  }
});

// 3. Return current Discord session status (non-secret profile info only)
app.get('/api/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getOAuthSession(sid);
  res.json({
    connected: Boolean(session),
    configured: isDiscordConfigured(),
    firebaseAdminConfigured: Boolean(process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim()),
    user: session ? session.user : null,
  });
});

// 4. Mint a Firebase custom token for the verified Discord session
app.post('/api/auth/firebase-token', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getOAuthSession(sid);
  if (!session) {
    res.status(401).json({ error: 'Discord session not found' });
    return;
  }

  const adminAuth = ensureFirebaseAdminAuth();
  if (!adminAuth) {
    res.json({
      customToken: null,
      needsFirebaseAdminConfig: true,
      error: firebaseAdminInitError || 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured.',
    });
    return;
  }

  const uid = `discord_${session.user.discordId}`;
  try {
    const customToken = await adminAuth.createCustomToken(uid, {
      email: session.user.email,
      email_verified: true,
      discordId: session.user.discordId,
      discordHandle: session.user.discordHandle,
      provider: 'discord',
    });
    res.json({ customToken, uid, user: session.user });
  } catch (err) {
    console.error('Firebase custom token error:', err);
    res.json({
      customToken: null,
      needsFirebaseAdminConfig: true,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to sign Firebase custom token. Configure FIREBASE_SERVICE_ACCOUNT_JSON.',
    });
  }
});

// 5. Logout (CSRF Origin check enforced)
app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteOAuthSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
