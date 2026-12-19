import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  cert,
  getApps as getAdminApps,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';

export interface ApiRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  cookies?: Record<string, string | undefined>;
}

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => ApiResponse;
  send?: (body: unknown) => ApiResponse;
}

export interface DiscordSessionUser {
  discordId: string;
  username: string;
  discordHandle: string;
  displayName: string;
  photoURL: string;
  email: string;
  emailVerified: boolean;
}

interface StatePayload {
  stateHash: string;
  exp: number;
}

interface SessionPayload {
  user: DiscordSessionUser;
  exp: number;
}

export const STATE_COOKIE_NAME = 'monolith_oauth_state';
export const SESSION_COOKIE_NAME = 'monolith_oauth_session';

const STATE_TTL_SECONDS = 10 * 60; // 10 minutes
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function getSigningKey(purpose: 'state' | 'session'): Buffer | null {
  const master = (
    process.env['SESSION_SECRET'] ||
    process.env['DISCORD_CLIENT_SECRET'] ||
    ''
  ).trim();
  if (!master) return null;
  return crypto
    .createHmac('sha256', master)
    .update(`monolith:oauth:${purpose}:v1`, 'utf8')
    .digest();
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function signToken(payload: object, purpose: 'state' | 'session'): string | null {
  const key = getSigningKey(purpose);
  if (!key) return null;
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const sig = base64UrlEncode(
    crypto.createHmac('sha256', key).update(encoded, 'utf8').digest()
  );
  return `${encoded}.${sig}`;
}

function verifyToken<T extends { exp?: number }>(
  token: string | undefined,
  purpose: 'state' | 'session'
): T | null {
  if (!token || typeof token !== 'string') return null;
  const key = getSigningKey(purpose);
  if (!key) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', key).update(encoded, 'utf8').digest()
  );
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded).toString('utf8')) as T;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isDiscordConfigured(): boolean {
  return Boolean(
    process.env['DISCORD_CLIENT_ID']?.trim() &&
      process.env['DISCORD_CLIENT_SECRET']?.trim()
  );
}

export function getBaseUrl(req: ApiRequest): string {
  const explicit = process.env['APP_URL']?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const prodDomain = process.env['VERCEL_PROJECT_PRODUCTION_URL']?.trim();
  const deployDomain = process.env['VERCEL_URL']?.trim();
  const hostHeader = req.headers['x-forwarded-host'] || req.headers['host'];
  const rawHost = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader) || '';
  const host = rawHost.split(',')[0].trim();

  if (
    host &&
    (host === prodDomain ||
      host === deployDomain ||
      host.endsWith('.vercel.app') ||
      host.startsWith('localhost:') ||
      host === 'localhost' ||
      host.startsWith('127.0.0.1:'))
  ) {
    const protoHeader = req.headers['x-forwarded-proto'];
    const rawProto = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader) || '';
    const proto = rawProto.split(',')[0].trim() || (host.startsWith('localhost') ? 'http' : 'https');
    return `${proto}://${host}`;
  }

  if (prodDomain) return `https://${prodDomain}`;
  if (deployDomain) return `https://${deployDomain}`;
  return 'http://localhost:3000';
}

export function isAllowedOrigin(req: ApiRequest): boolean {
  const originHeader = req.headers['origin'];
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (!origin) return false;
  const allowed = new Set<string>();
  allowed.add(new URL(getBaseUrl(req)).origin);
  if (process.env['APP_URL']?.trim()) {
    try {
      allowed.add(new URL(process.env['APP_URL'].trim()).origin);
    } catch {
      // Ignore malformed env
    }
  }
  if (process.env['VERCEL_PROJECT_PRODUCTION_URL']?.trim()) {
    allowed.add(`https://${process.env['VERCEL_PROJECT_PRODUCTION_URL'].trim()}`);
  }
  if (process.env['VERCEL_URL']?.trim()) {
    allowed.add(`https://${process.env['VERCEL_URL'].trim()}`);
  }
  return allowed.has(origin);
}

export function getRedirectUri(req: ApiRequest): string {
  return `${getBaseUrl(req)}/auth/callback`;
}

export function parseCookies(req: ApiRequest): Record<string, string> {
  const result: Record<string, string> = {};
  const header = req.headers['cookie'];
  const raw = Array.isArray(header) ? header.join('; ') : header;
  if (!raw) return result;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function shouldUseSecureCookie(req: ApiRequest): boolean {
  if (process.env['VERCEL'] === '1') return true;
  const base = getBaseUrl(req);
  return base.startsWith('https://');
}

export function appendSetCookie(res: ApiResponse, cookie: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookie);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookie]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookie]);
  }
}

export function buildCookieHeader(
  req: ApiRequest,
  name: string,
  value: string,
  maxAgeSeconds: number
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function clearCookieHeader(req: ApiRequest, name: string): string {
  return buildCookieHeader(req, name, '', 0);
}

export function createSignedStateCookieValue(): { state: string; cookieValue: string } | null {
  const state = crypto.randomBytes(32).toString('hex');
  const payload: StatePayload = {
    stateHash: sha256Hex(state),
    exp: Date.now() + STATE_TTL_SECONDS * 1000,
  };
  const cookieValue = signToken(payload, 'state');
  if (!cookieValue) return null;
  return { state, cookieValue };
}

export function verifySignedState(
  queryState: string | undefined,
  cookieValue: string | undefined
): boolean {
  if (!queryState || !cookieValue) return false;
  const payload = verifyToken<StatePayload>(cookieValue, 'state');
  if (!payload || typeof payload.stateHash !== 'string') return false;
  const actual = Buffer.from(sha256Hex(queryState), 'utf8');
  const expected = Buffer.from(payload.stateHash, 'utf8');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function createSignedSessionCookieValue(user: DiscordSessionUser): string | null {
  const payload: SessionPayload = {
    user,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  return signToken(payload, 'session');
}

export function getVerifiedSessionUser(req: ApiRequest): DiscordSessionUser | null {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE_NAME];
  const payload = verifyToken<SessionPayload>(token, 'session');
  if (!payload || !payload.user || !payload.user.discordId) return null;
  return payload.user;
}

export const STATE_MAX_AGE_SECONDS = STATE_TTL_SECONDS;
export const SESSION_MAX_AGE_SECONDS = SESSION_TTL_SECONDS;

export function normalizeDiscordHandleFromUsername(username: string): string {
  const cleaned = username
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 32);
  if (cleaned.length >= 2) return `@${cleaned}`;
  return '@player';
}

export function buildDiscordAvatarUrl(
  discordId: string,
  avatarHash: string | null | undefined,
  discriminator: string | undefined
): string {
  if (avatarHash && /^[a-zA-Z0-9_]+$/.test(avatarHash)) {
    return `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(avatarHash)}.png?size=256`;
  }
  let index = 0;
  try {
    if (discriminator && discriminator !== '0') {
      index = Number(discriminator) % 5;
    } else if (/^\d+$/.test(discordId)) {
      index = Number((BigInt(discordId) >> 22n) % 6n);
    }
  } catch {
    index = 0;
  }
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
}

export function getQueryParam(req: ApiRequest, key: string): string | undefined {
  if (req.query && req.query[key] !== undefined) {
    const val = req.query[key];
    return Array.isArray(val) ? val[0] : val;
  }
  const url = req.url || '';
  const qIdx = url.indexOf('?');
  if (qIdx < 0) return undefined;
  const params = new URLSearchParams(url.slice(qIdx + 1));
  const val = params.get(key);
  return val === null ? undefined : val;
}

export function sendJson(res: ApiResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export function sendHtml(res: ApiResponse, statusCode: number, html: string): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(html);
}

export function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Discord connected. This window will close automatically.'
    : 'Discord authorization failed. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Discord Authorization</title></head>
  <body style="background:#090909;color:#f5f5f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

function readFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      'utf8'
    );
    const parsed = JSON.parse(raw) as { projectId?: string };
    return typeof parsed.projectId === 'string' ? parsed.projectId : '';
  } catch {
    return '';
  }
}

export function ensureFirebaseAdminAuth(): {
  adminAuth: ReturnType<typeof getAdminAuth> | null;
  error: string | null;
} {
  if (getAdminApps().length > 0) {
    return { adminAuth: getAdminAuth(), error: null };
  }
  const rawServiceAccount = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim();
  if (!rawServiceAccount) {
    return {
      adminAuth: null,
      error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured.',
    };
  }
  try {
    const parsed = JSON.parse(rawServiceAccount) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    const projectId = parsed.project_id || readFirebaseProjectId() || undefined;
    initializeAdminApp({
      credential: cert({
        projectId,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key?.replace(/\\n/g, '\n'),
      }),
      projectId,
    });
    return { adminAuth: getAdminAuth(), error: null };
  } catch (err) {
    return {
      adminAuth: null,
      error: err instanceof Error ? err.message : 'Firebase Admin SDK init failed',
    };
  }
}
