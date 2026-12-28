/**
 * Sign in with Microsoft for Outlook and Microsoft 365 mailboxes (FORK.md).
 * Main process only.
 *
 * RFC 8252 installed-app flow, as googleAuth.ts does for Google: the owner's
 * browser opens Microsoft's page, which returns to a one-use listener on this
 * computer; the code is exchanged with PKCE (S256). The app is a public client
 * the business registers itself in Microsoft Entra, so there is no secret, only
 * an application id. The refresh token goes to the secret store and is replaced
 * each time Microsoft gives a new one; access tokens stay in memory.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { newPkce, SIGN_IN_TIMEOUT_MS } from './googleAuth';
import type { MicrosoftApp } from '../shared/mailboxes';

const LOGIN = 'https://login.microsoftonline.com';
const TOKEN_TIMEOUT_MS = 20_000;

/** Read and organize over IMAP, send over SMTP, stay signed in, and say who
 *  signed in. Nothing else in the account is asked for. */
export const MICROSOFT_MAIL_SCOPES = [
  'https://outlook.office.com/IMAP.AccessAsUser.All',
  'https://outlook.office.com/SMTP.Send',
  'offline_access', 'openid', 'profile', 'email'
] as const;

export type MicrosoftAuthErrorKind = 'refused' | 'bad-app' | 'network' | 'other';
export class MicrosoftAuthError extends Error {
  constructor(public kind: MicrosoftAuthErrorKind, message: string) { super(message); }
}

export interface MicrosoftTokenAnswer { accessToken: string; expiresIn: number; refreshToken?: string; idToken?: string }

const endpoint = (app: MicrosoftApp, what: 'authorize' | 'token'): string => `${LOGIN}/${encodeURIComponent(app.tenant)}/oauth2/v2.0/${what}`;

export function microsoftAuthUrl(app: MicrosoftApp, p: { redirectUri: string; state: string; challenge: string; loginHint?: string }): string {
  const u = new URL(endpoint(app, 'authorize'));
  u.searchParams.set('client_id', app.clientId);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('response_mode', 'query');
  u.searchParams.set('redirect_uri', p.redirectUri);
  u.searchParams.set('scope', MICROSOFT_MAIL_SCOPES.join(' '));
  u.searchParams.set('state', p.state);
  u.searchParams.set('code_challenge', p.challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  // The owner picks the account: a shared mailbox is opened by a member's own.
  u.searchParams.set('prompt', 'select_account');
  if (p.loginHint) u.searchParams.set('login_hint', p.loginHint);
  return u.toString();
}

async function tokenCall(app: MicrosoftApp, form: Record<string, string>, fetchImpl: typeof fetch): Promise<MicrosoftTokenAnswer> {
  let res: Response;
  try {
    res = await fetchImpl(endpoint(app, 'token'), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: app.clientId, scope: MICROSOFT_MAIL_SCOPES.join(' '), ...form }).toString(),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS)
    });
  } catch { throw new MicrosoftAuthError('network', 'Microsoft could not be reached. Check the internet and try again.'); }
  let body: Record<string, unknown> = {};
  try { body = await res.json() as Record<string, unknown>; } catch { /* not JSON */ }
  if (!res.ok) {
    const code = typeof body.error === 'string' ? body.error : '';
    if (code === 'invalid_grant' || code === 'interaction_required' || code === 'consent_required' || code === 'login_required') {
      throw new MicrosoftAuthError('refused', 'Microsoft no longer accepts this sign in. Sign in again.');
    }
    if (code === 'unauthorized_client' || code === 'invalid_client' || code === 'invalid_request') {
      throw new MicrosoftAuthError('bad-app', 'Microsoft refused the app registration. Check the application id and directory id, and that "Allow public client flows" is on.');
    }
    throw new MicrosoftAuthError(res.status >= 500 || res.status === 429 ? 'network' : 'other', `Microsoft answered ${res.status}. Try again.`);
  }
  if (typeof body.access_token !== 'string') throw new MicrosoftAuthError('other', 'Microsoft sent no access token.');
  return {
    accessToken: body.access_token,
    expiresIn: typeof body.expires_in === 'number' ? body.expires_in : 3600,
    ...(typeof body.refresh_token === 'string' ? { refreshToken: body.refresh_token } : {}),
    ...(typeof body.id_token === 'string' ? { idToken: body.id_token } : {})
  };
}

/** The account that signed in, for the owner to read. It came straight from
 *  Microsoft's token endpoint over TLS, so the signature need not be checked. */
export function accountFromIdToken(idToken: string | undefined): string {
  try {
    const c = JSON.parse(Buffer.from(idToken?.split('.')[1] ?? '', 'base64url').toString('utf8')) as { preferred_username?: unknown; email?: unknown };
    for (const v of [c.preferred_username, c.email]) if (typeof v === 'string' && v.includes('@')) return v;
  } catch { /* unreadable */ }
  return '';
}

const page = (ok: boolean): string => `<!doctype html><meta charset="utf-8"><title>Don't Be Michael</title>
<body style="font:16px system-ui;margin:4em auto;max-width:28em;text-align:center">
<p>${ok ? 'You are signed in. You can close this tab and go back to Don\'t Be Michael.' : 'Sign in did not finish. Go back to Don\'t Be Michael and try again.'}</p></body>`;

export type MicrosoftSignInResult =
  | { ok: true; account: string; accessToken: string; refreshToken: string; expiresIn: number }
  | { ok: false; reason: string; cancelled?: boolean };

export interface MicrosoftSignInDeps {
  app: MicrosoftApp;
  openExternal: (url: string) => Promise<void>;
  onUrl?: (url: string) => void;
  loginHint?: string;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** One sign in, start to end. Resolves; never throws. */
export async function microsoftSignIn(deps: MicrosoftSignInDeps): Promise<MicrosoftSignInResult> {
  const pkce = newPkce();
  const state = randomBytes(16).toString('base64url');
  let server: Server | null = null;
  let timer: NodeJS.Timeout | null = null;
  try {
    const got = await new Promise<{ code: string; redirectUri: string } | { error: string }>((resolve, reject) => {
      let redirectUri = '';
      server = createServer((req, res) => {
        const u = new URL(req.url ?? '/', 'http://localhost');
        // The browser also asks for a favicon, and anything on this computer
        // may knock: only Microsoft's own answer, with our state, counts.
        if (u.pathname !== '/' || u.searchParams.get('state') !== state) { res.writeHead(404).end(); return; }
        const code = u.searchParams.get('code');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(page(!!code));
        resolve(code ? { code, redirectUri } : { error: u.searchParams.get('error') ?? 'no_code' });
      });
      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        // Entra matches "http://localhost" on any port, but not a path or 127.0.0.1.
        redirectUri = `http://localhost:${(server!.address() as AddressInfo).port}`;
        timer = setTimeout(() => resolve({ error: 'timeout' }), deps.timeoutMs ?? SIGN_IN_TIMEOUT_MS);
        const url = microsoftAuthUrl(deps.app, { redirectUri, state, challenge: pkce.challenge, loginHint: deps.loginHint });
        deps.onUrl?.(url);
        deps.openExternal(url).catch(() => resolve({ error: 'open' }));
      });
      if (deps.signal?.aborted) resolve({ error: 'cancelled' });
      deps.signal?.addEventListener('abort', () => resolve({ error: 'cancelled' }), { once: true });
    });
    if ('error' in got) {
      if (got.error === 'cancelled') return { ok: false, reason: 'Sign in was cancelled.', cancelled: true };
      if (got.error === 'timeout') return { ok: false, reason: 'Sign in took too long. Try again. If Microsoft showed an error page, check the application id and directory id.' };
      if (got.error === 'open') return { ok: false, reason: 'The browser could not be opened.' };
      if (got.error === 'access_denied') return { ok: false, reason: 'Microsoft did not give access. Your Microsoft 365 admin may need to approve the app first.' };
      return { ok: false, reason: 'Microsoft did not finish the sign in. Try again.' };
    }
    const t = await tokenCall(deps.app, { grant_type: 'authorization_code', code: got.code, code_verifier: pkce.verifier, redirect_uri: got.redirectUri }, deps.fetchImpl ?? fetch);
    if (!t.refreshToken) return { ok: false, reason: 'Microsoft did not give a lasting sign in. Try again.' };
    return { ok: true, account: accountFromIdToken(t.idToken), accessToken: t.accessToken, refreshToken: t.refreshToken, expiresIn: t.expiresIn };
  } catch (e) {
    return { ok: false, reason: e instanceof MicrosoftAuthError ? e.message : 'Sign in did not finish. Try again.' };
  } finally {
    if (timer) clearTimeout(timer);
    try { (server as Server | null)?.close(); (server as Server | null)?.closeIdleConnections?.(); } catch { /* already closed */ }
  }
}

/** Access tokens by mailbox, in memory only, one refresh in flight each. */
export class MicrosoftTokens {
  private cache = new Map<string, { token: string; expiresAt: number }>();
  private inFlight = new Map<string, Promise<{ token: string; expiresAt: number }>>();
  /** Raised when a mailbox signs in again or goes, so a refresh already running
   *  for the old sign in never writes over the new one. */
  private turn = new Map<string, number>();

  constructor(private deps: {
    app: (mailboxId: string) => MicrosoftApp | undefined;
    refreshToken: (mailboxId: string) => string | undefined;
    /** Keeps the newer refresh token Microsoft gave in place of the last. */
    keep: (mailboxId: string, refreshToken: string) => void;
    fetchImpl?: typeof fetch;
    now?: () => number;
  }) {}

  private now(): number { return (this.deps.now ?? Date.now)(); }

  async getFresh(id: string, minValidMs: number): Promise<{ token: string; expiresAt: number }> {
    const hit = this.cache.get(id);
    if (hit && hit.expiresAt - this.now() >= minValidMs) return hit;
    const running = this.inFlight.get(id);
    if (running) return running;
    const p = this.refresh(id).finally(() => { if (this.inFlight.get(id) === p) this.inFlight.delete(id); });
    this.inFlight.set(id, p);
    return p;
  }

  prime(id: string, token: string, expiresInSec: number): void {
    this.reset(id);
    this.cache.set(id, { token, expiresAt: this.now() + expiresInSec * 1000 });
  }

  /** Drops a token the mail server refused; the sign in itself stays. */
  forget(id: string): void { this.cache.delete(id); }

  /** The mailbox's sign in changed or was removed. */
  reset(id: string): void {
    this.cache.delete(id);
    this.inFlight.delete(id);
    this.turn.set(id, (this.turn.get(id) ?? 0) + 1);
  }

  private async refresh(id: string): Promise<{ token: string; expiresAt: number }> {
    const turn = this.turn.get(id);
    const app = this.deps.app(id);
    const refreshToken = this.deps.refreshToken(id);
    if (!app || !refreshToken) throw new MicrosoftAuthError('refused', 'This mailbox is not signed in with Microsoft. Sign in again.');
    const t = await tokenCall(app, { grant_type: 'refresh_token', refresh_token: refreshToken }, this.deps.fetchImpl ?? fetch);
    const out = { token: t.accessToken, expiresAt: this.now() + t.expiresIn * 1000 };
    if (this.turn.get(id) === turn) {
      this.cache.set(id, out);
      if (t.refreshToken && t.refreshToken !== refreshToken) this.deps.keep(id, t.refreshToken);
    }
    return out;
  }
}
