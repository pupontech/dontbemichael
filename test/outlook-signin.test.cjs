'use strict';
// Outlook and Microsoft 365 mailboxes through Sign in with Microsoft (FORK.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const nodemailer = require('nodemailer');
const { ImapFlow } = require('imapflow');
const loadTs = require('./load-ts.cjs');

const { PROVIDER_PRESETS, PROVIDER_ORDER, microsoftAppFrom, providerForAddress } = loadTs('src/shared/mailboxes.ts');
const { MailService, saveMicrosoftSignIn, saveMailbox, microsoftMailError, imapOptions, smtpOptions, MICROSOFT_SMTP_OFF, MICROSOFT_NO_ACCESS, MICROSOFT_MAIL_REFUSED } = loadTs('src/main/mail.ts');
const { microsoftSignIn, microsoftAuthUrl, MicrosoftTokens, MicrosoftAuthError } = loadTs('src/main/microsoftAuth.ts');

const ID = '11111111-2222-3333-4444-555555555555';
const app = { clientId: ID, tenant: 'common' };
const preset = PROVIDER_PRESETS.outlook;
const jwt = (c) => `x.${Buffer.from(JSON.stringify(c)).toString('base64url')}.x`;
const answer = (status, body) => ({ ok: status < 300, status, json: async () => body });

function office({ failImap, failSmtp } = {}) {
  let config = { mailboxes: [] };
  const secrets = new Map(), logins = [], sent = [], appended = [];
  let tokenCalls = 0;
  const deps = {
    getConfig: () => config, getPassword: (id) => secrets.get(`mail:${id}`),
    getAccessToken: async () => ({ token: `at-${++tokenCalls}`, expiresAt: Date.now() + 3600_000 }),
    forgetAccessToken: () => {}, markStatus: (id, status, reason) => { config.mailboxes = config.mailboxes.map((m) => (m.id === id ? { ...m, status, statusReason: reason } : m)); },
    resolveMx: async () => [{ exchange: 'x.mail.protection.outlook.com' }],
    createImap: (server, user, pass) => { logins.push({ kind: 'imap', host: server.host, user, pass }); return {
      usable: true, async connect() { if (failImap) throw failImap; }, async logout() {}, async list() { return [{ path: 'INBOX' }, { path: 'Sent Items', specialUse: '\\Sent' }]; },
      async getMailboxLock() { return { release() {} }; }, async search() { return []; }, async append(p) { appended.push(p); } }; },
    createSmtp: (server, user, pass) => { logins.push({ kind: 'smtp', host: server.host, user, pass }); return { async verify() { if (failSmtp) throw failSmtp; }, async sendMail(m) { if (failSmtp) throw failSmtp; sent.push(m); }, close() {} }; }
  };
  const svc = new MailService(deps);
  const admin = { getConfig: () => config, saveConfig: (p) => { config = { ...config, ...p }; }, setSecret: (r, v) => { secrets.set(r, v); return { ok: true }; }, deleteSecret: (r) => secrets.delete(r) };
  return { svc, admin, secrets, logins, sent, appended, config: () => config };
}
const got = { account: 'dana@biz.example', accessToken: 'at-first', refreshToken: 'rt-1', expiresIn: 3600 };
const save = (o, input = {}) => saveMicrosoftSignIn(o.svc, o.admin, () => {}, preset, { address: 'dana@biz.example', app, ...input }, got);

test('Outlook is offered, picked by its address, and its app ids are checked', () => {
  assert.ok(PROVIDER_ORDER.includes('outlook'));
  assert.equal(providerForAddress('a@hotmail.com'), 'outlook');
  assert.deepEqual(microsoftAppFrom(` ${ID} `, ''), { ok: true, app });
  assert.equal(microsoftAppFrom(ID, ID).app.tenant, ID);
  for (const bad of [['nope', ''], [ID, 'biz.example/../x'], [undefined, '']]) assert.equal(microsoftAppFrom(...bad).ok, false);
});

test('a sign in is tested over IMAP and SMTP with the token, then kept', async () => {
  const o = office();
  const r = await save(o);
  assert.equal(r.ok, true, r.reason);
  assert.deepEqual(o.logins.map((l) => [l.kind, l.host, l.user, l.pass]), [
    ['imap', 'outlook.office365.com', 'dana@biz.example', { microsoftToken: 'at-first' }],
    ['smtp', 'smtp.office365.com', 'dana@biz.example', { microsoftToken: 'at-first' }]]);
  assert.equal(o.secrets.get(`mail:${r.record.id}`), 'rt-1');
  assert.equal(r.record.auth, 'microsoft');
  assert.doesNotMatch(JSON.stringify(o.config()), /rt-1|at-first/, 'no token in the config');
});

test('nothing is kept when Microsoft refuses the mailbox, and the reason says what to do', async () => {
  const noAccess = office({ failImap: Object.assign(new Error('Command failed'), { responseText: 'User is authenticated but not connected.' }) });
  const a = await save(noAccess, { address: 'support@biz.example' });
  assert.equal(a.ok, false);
  assert.equal(a.reason, `You signed in as dana@biz.example. ${MICROSOFT_NO_ACCESS}`);
  const smtpOff = office({ failSmtp: Object.assign(new Error('Invalid login'), { code: 'EAUTH', response: '535 5.7.139 Authentication unsuccessful, SmtpClientAuthentication is disabled for the Tenant.' }) });
  const b = await save(smtpOff);
  assert.ok(b.reason.endsWith(MICROSOFT_SMTP_OFF), b.reason);
  for (const o of [noAccess, smtpOff]) { assert.equal(o.secrets.size, 0); assert.equal(o.config().mailboxes.length, 0); }
  const drop = Object.assign(new Error('gone'), { code: 'ECONNRESET' });
  assert.equal(microsoftMailError(drop), drop, 'a dropped line keeps its code');
});

test('a send uses a fresh token, never the stored refresh token, and leaves the Sent copy to Outlook', async () => {
  const o = office();
  const { record } = await save(o);
  o.logins.length = 0;
  const r = await o.svc.send('pam', record.id, { to: 'x@y.example', subject: 'Hi', body: 'Hello' });
  assert.equal(r.sent, true);
  assert.equal(o.sent.length, 1);
  assert.deepEqual(o.appended, []);
  assert.ok(o.logins.length && o.logins.every((l) => typeof l.pass === 'object' && /^at-\d/.test(l.pass.microsoftToken)));
  assert.doesNotMatch(JSON.stringify(o.logins), /rt-1/);
});

test('a send refused for a stale token goes out once with a new one; blocks and hiccups say what they are', async () => {
  const o = office();
  const { record } = await save(o);
  const real = o.sent.push.bind(o.sent);
  let tries = 0;
  o.sent.push = (m) => { if (++tries === 1) throw Object.assign(new Error('Invalid login'), { code: 'EAUTH', response: '535 5.7.3 Authentication unsuccessful' }); return real(m); };
  assert.equal((await o.svc.send('pam', record.id, { to: 'x@y.example', subject: 'Hi', body: 'Hello' })).sent, true);
  assert.equal(o.sent.length, 1);
  assert.equal(tries, 2);
  assert.equal(o.config().mailboxes[0].status, 'connected');
  const say = (response) => microsoftMailError(Object.assign(new Error('Invalid login'), { code: 'EAUTH', response }));
  assert.match(say('535 5.7.139 Authentication unsuccessful, user is locked by your organization\'s security defaults policy.').message, /security defaults/);
  assert.equal(say('454 4.7.0 Temporary authentication failure').kind, 'network');
  const off = await save(office({ failImap: Object.assign(new Error('Command failed'), { authenticationFailed: true, responseText: 'AUTHENTICATE failed.' }) }));
  assert.equal(off.reason, MICROSOFT_NO_ACCESS);
});

test('an app password for Outlook is refused before any connection', async () => {
  const o = office();
  const r = await saveMailbox(o.svc, o.admin, PROVIDER_PRESETS, { provider: 'other', address: 'a@biz.example', password: 'pw', imap: preset.imap, smtp: preset.smtp });
  assert.equal(r.ok, false);
  assert.match(r.reason, /sign in with Microsoft/);
  assert.equal(o.logins.length, 0);
});

test('the browser sign in: PKCE, only our own answer counts, and Cancel ends it', async () => {
  let form;
  const fetchImpl = async (_u, init) => { form = new URLSearchParams(init.body); return answer(200, { access_token: 'AT', refresh_token: 'RT', expires_in: 3599, id_token: jwt({ preferred_username: 'dana@biz.example' }) }); };
  const statuses = [];
  let last;
  const r = await microsoftSignIn({ app, fetchImpl, timeoutMs: 5000, openExternal: async (url) => {
    const u = new URL(url), back = u.searchParams.get('redirect_uri').replace('localhost', '127.0.0.1');
    assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
    statuses.push((await fetch(`${back}/?code=evil&state=wrong`)).status, (await fetch(`${back}/favicon.ico`)).status);
    last = fetch(`${back}/?code=good&state=${u.searchParams.get('state')}`);
  } });
  assert.deepEqual([...statuses, (await last).status], [404, 404, 200]);
  assert.deepEqual(r, { ok: true, account: 'dana@biz.example', accessToken: 'AT', refreshToken: 'RT', expiresIn: 3599 });
  assert.equal(form.get('code'), 'good');
  assert.ok(form.get('code_verifier') && !form.has('client_secret'));
  const abort = new AbortController();
  const c = await microsoftSignIn({ app, signal: abort.signal, openExternal: async () => { abort.abort(); } });
  assert.equal(c.cancelled, true);
  assert.match(microsoftAuthUrl({ clientId: ID, tenant: ID }, { redirectUri: 'http://localhost:1', state: 's', challenge: 'c' }), new RegExp(`^https://login\\.microsoftonline\\.com/${ID}/oauth2/v2\\.0/authorize\\?`));
});

test('tokens: one refresh at a time, the newer refresh token is kept, an old sign in never overwrites a new one', async () => {
  let rt = 'rt-1', calls = 0, release;
  const kept = [];
  const gate = new Promise((r) => { release = r; });
  const tokens = new MicrosoftTokens({ app: () => app, refreshToken: () => rt, keep: (_id, t) => { kept.push(t); rt = t; },
    fetchImpl: async () => { calls++; if (calls === 2) await gate; return answer(200, { access_token: `AT${calls}`, refresh_token: `rt-${calls + 1}`, expires_in: 3600 }); } });
  const [a, b] = await Promise.all([tokens.getFresh('m', 1000), tokens.getFresh('m', 1000)]);
  assert.equal(calls, 1); assert.equal(a.token, b.token); assert.deepEqual(kept, ['rt-2']);
  tokens.forget('m');
  const old = tokens.getFresh('m', 1000);
  tokens.prime('m', 'NEW', 3600);
  release(); await old;
  assert.deepEqual(kept, ['rt-2'], 'the old sign in\'s token is dropped');
  assert.equal((await tokens.getFresh('m', 1000)).token, 'NEW');
  const refused = new MicrosoftTokens({ app: () => app, refreshToken: () => 'x', keep() {}, fetchImpl: async () => answer(400, { error: 'invalid_grant' }) });
  await assert.rejects(refused.getFresh('m', 1), (e) => e instanceof MicrosoftAuthError && e.kind === 'refused');
});

/** A server that talks one protocol, line by line. */
async function lineServer(greet, onLine) {
  const lines = [];
  const server = net.createServer((s) => {
    let buf = '';
    s.on('error', () => {}); s.write(greet);
    s.on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\r\n')) >= 0;) { const l = buf.slice(0, i); buf = buf.slice(i + 2); lines.push(l); const r = onLine(l); if (r) s.write(r); } });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { port: server.address().port, lines, close: () => new Promise((r) => server.close(r)) };
}
const xoauth2 = (lines) => lines.flatMap((l) => l.split(' ')).map((w) => Buffer.from(w, 'base64').toString()).find((t) => t.startsWith('user='));

test('the real mail libraries log in with XOAUTH2, as Microsoft wants it', async () => {
  const want = 'user=support@biz.example\u0001auth=Bearer TOKEN\u0001\u0001';
  const imap = await lineServer('* OK ready\r\n', (l) => {
    const [tag, cmd] = l.split(' ');
    if (/^CAPABILITY$/i.test(cmd)) return `* CAPABILITY IMAP4rev1 AUTH=XOAUTH2 SASL-IR\r\n${tag} OK done\r\n`;
    if (/^LOGOUT$/i.test(cmd)) return `* BYE\r\n${tag} OK done\r\n`;
    return cmd ? `${tag} OK done\r\n` : '';
  });
  const { doSTARTTLS: _t, ...io } = imapOptions({ host: '127.0.0.1', port: imap.port, secure: false }, 'support@biz.example', { microsoftToken: 'TOKEN' });
  const c = new ImapFlow(io); c.on('error', () => {});
  await c.connect(); await c.logout(); await imap.close();
  assert.equal(xoauth2(imap.lines), want);

  const smtp = await lineServer('220 ready\r\n', (l) => (/^EHLO/i.test(l) ? '250-x\r\n250 AUTH LOGIN XOAUTH2\r\n' : /^AUTH/i.test(l) ? '235 ok\r\n' : /^QUIT/i.test(l) ? '221 bye\r\n' : '250 ok\r\n'));
  const t = nodemailer.createTransport({ ...smtpOptions({ host: '127.0.0.1', port: smtp.port, secure: false }, 'support@biz.example', { microsoftToken: 'TOKEN' }), requireTLS: false });
  assert.equal(await t.verify(), true); t.close(); await smtp.close();
  assert.equal(xoauth2(smtp.lines), want);
});
