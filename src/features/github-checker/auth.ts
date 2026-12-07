import { createSign } from 'node:crypto';
import { redis, settings } from '@devvit/web/server';
import { parseAuthMode } from './settings.js';

const USER_AGENT = 'reddit-github-checker';
const INSTALLATION_TOKEN_KEY = 'githubChecker:installationToken';

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('=', '')
    .replaceAll('+', '-')
    .replaceAll('/', '_');
}

// Secret settings are single-line strings, so accept either a PEM with literal
// "\n" sequences or the PEM base64-encoded.
export function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim();
  const pem = trimmed.includes('-----BEGIN')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8');
  return pem.replaceAll('\\n', '\n');
}

export function createAppJwt(
  appId: string,
  privateKeyPem: string,
  nowSeconds: number
): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  // iat is backdated to tolerate clock drift; GitHub caps exp at 10 minutes.
  const payload = base64url(
    JSON.stringify({
      iat: nowSeconds - 60,
      exp: nowSeconds + 540,
      iss: appId,
    })
  );
  const signature = createSign('RSA-SHA256')
    .update(`${header}.${payload}`)
    .sign(normalizePrivateKey(privateKeyPem));
  return `${header}.${payload}.${base64url(signature)}`;
}

async function getInstallationToken(): Promise<string> {
  const cached = await redis.get(INSTALLATION_TOKEN_KEY);
  if (cached) return cached;

  const appId = (await settings.get<string>('githubAppId'))?.trim();
  const installationId = (
    await settings.get<string>('githubAppInstallationId')
  )?.trim();
  const privateKey = await settings.get<string>('githubAppPrivateKey');
  if (!appId || !installationId || !privateKey) {
    throw new Error('GitHub App auth is selected but not fully configured.');
  }

  const jwt = createAppJwt(appId, privateKey, Math.floor(Date.now() / 1000));
  const response = await fetch(
    `https://api.github.com/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${jwt}`,
        'User-Agent': USER_AGENT,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    }
  );
  if (!response.ok) {
    throw new Error(
      `GitHub App token exchange failed with status ${response.status}.`
    );
  }

  const body = (await response.json()) as { token: string; expires_at: string };
  // Cache until 5 minutes before expiry (tokens last 1 hour).
  const ttlSeconds = Math.floor(
    (new Date(body.expires_at).getTime() - Date.now()) / 1000 - 300
  );
  if (ttlSeconds > 0) {
    await redis.set(INSTALLATION_TOKEN_KEY, body.token);
    await redis.expire(INSTALLATION_TOKEN_KEY, ttlSeconds);
  }
  return body.token;
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': USER_AGENT,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const mode = parseAuthMode(await settings.get<string>('githubAuthMode'));
  if (mode === 'token') {
    const token = (await settings.get<string>('githubToken'))?.trim();
    if (!token) throw new Error('GitHub token auth is selected but no token.');
    headers.Authorization = `Bearer ${token}`;
  } else if (mode === 'app') {
    headers.Authorization = `Bearer ${await getInstallationToken()}`;
  }

  return headers;
}
