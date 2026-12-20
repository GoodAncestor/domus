// Serves the Domus site from static assets and handles one staff action:
// saving a design from the editor to GoodAncestor/domus.
//
// /domus/api/* sits behind a Cloudflare Access app that admits the reusable
// "Allow GA staff" policy (Google Workspace logins). This Worker checks the
// Access token again before it writes, so a missing or mistyped Access app
// cannot turn the endpoint public.
//
// A save commits the browser's design file to a new save/<slug>-<id> branch.
// The publish-save workflow then registers it with scripts/register.mjs, runs
// the tests and moves it to main; a failed check leaves a pull request instead.

import {handleCspReport} from './csp-report.js';

const REPO = 'GoodAncestor/domus';
const TEAM = 'https://goodancestor.cloudflareaccess.com';
const STAFF = /@goodancestor\.com$/i;
const MAX_BYTES = 8_000_000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/domus/csp-report') return handleCspReport(request);
    if (!url.pathname.startsWith('/domus/api/')) return env.ASSETS.fetch(request);
    try {
      if (url.pathname === '/domus/api/session' && request.method === 'GET') return await session(request, env);
      if (url.pathname === '/domus/api/save' && request.method === 'POST') return await save(request, env);
      return json({error: 'Not found'}, 404);
    } catch (e) {
      return json({error: e.expose ? e.message : 'The save could not be completed. Your browser copy is unchanged.'}, e.status || 500);
    }
  },
};

const fail = (status, message) => Object.assign(new Error(message), {status, expose: true});
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'},
});

// Opened in a small window after Access sign-in; tells the editor and closes.
async function session(request, env) {
  const email = await staff(request, env);
  const body = `<!doctype html><meta charset="utf-8"><title>Signed in</title>
<p>Signed in as ${email.replace(/[<>&"]/g, '')}. You can close this window.</p>
<script>try{opener&&opener.postMessage({domus:'signed-in'},location.origin)}catch{}setTimeout(()=>close(),400)</script>`;
  return new Response(body, {headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store'}});
}

async function save(request, env) {
  // A cross-site form can POST here with the visitor's Access cookie. Accept only
  // same-origin JSON, which a form on another site cannot send.
  const origin = request.headers.get('origin');
  if (origin !== new URL(request.url).origin || request.headers.get('sec-fetch-site') === 'cross-site' ||
      !/^application\/json\b/i.test(request.headers.get('content-type') || ''))
    throw fail(403, 'Send designs from the Domus editor.');
  const email = await staff(request, env);
  if (!env.GITHUB_APP_ID || !env.GITHUB_APP_PRIVATE_KEY || !env.GITHUB_INSTALLATION_ID)
    throw fail(503, 'Saving to the repository is not set up yet. Your design is saved in this browser and downloaded.');
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BYTES) throw fail(413, 'This design is larger than the 8 MB limit.');
  const text = await request.text();
  if (text.length > MAX_BYTES) throw fail(413, 'This design is larger than the 8 MB limit.');
  let body;
  try { body = JSON.parse(text); } catch { throw fail(400, 'The design file could not be read.'); }
  const {slug, design} = body || {};
  if (typeof slug !== 'string' || !/^([a-z0-9]+-)*[a-z0-9]+$/.test(slug) || slug.length > 64)
    throw fail(400, 'Give the design a name with letters or numbers.');
  const entries = design?.lineage?.entries;
  if (design?.schema !== 'iconic.building/1' || !Array.isArray(entries) || !entries.length)
    throw fail(400, 'Save a named variation in the editor first.');
  const last = entries.at(-1);
  if (!/^[a-f0-9-]{36}$/.test(last?.id || '')) throw fail(400, 'Save a named variation in the editor first.');

  const token = await installationToken(env);
  const gh = (path, init = {}) => fetch('https://api.github.com/repos/' + REPO + path, {
    ...init,
    headers: {
      authorization: 'Bearer ' + token, accept: 'application/vnd.github+json',
      'user-agent': 'goodancestor-domus', 'x-github-api-version': '2022-11-28', ...(init.headers || {}),
    },
  });
  const main = await gh('/git/ref/heads/main');
  if (!main.ok) throw new Error('main ref ' + main.status);
  const sha = (await main.json()).object.sha;
  const branch = 'save/' + slug + '-' + last.id.slice(0, 8);
  const ref = await gh('/git/refs', {method: 'POST', body: JSON.stringify({ref: 'refs/heads/' + branch, sha})});
  if (ref.status === 422) throw fail(409, 'This exact version was already sent. Save a revision to send changes.');
  if (!ref.ok) throw new Error('create ref ' + ref.status);
  // The repository is public: record staff addresses, never an outside editor's.
  const savedBy = STAFF.test(email) ? email : 'approved editor';
  const authorEmail = STAFF.test(email) ? email : 'domus-editor@goodancestor.com';
  const file = JSON.stringify({schema: 'domus.submission/1', slug, savedBy, savedAt: new Date().toISOString(), design}, null, 2) + '\n';
  const put = await gh('/contents/submissions/' + slug + '.json', {
    method: 'PUT',
    body: JSON.stringify({
      branch,
      message: 'Save ' + last.title + ' (' + last.kind + ') from the editor\n\nCredit: ' + last.author + '\nSaved by: ' + savedBy + '\n\n' + last.note,
      content: base64(file),
      author: {name: last.author, email: authorEmail},
    }),
  });
  if (!put.ok) throw new Error('commit ' + put.status);
  return json({
    branch,
    checks: 'https://github.com/' + REPO + '/actions?query=branch%3A' + encodeURIComponent(branch),
    published: 'https://iconic-cad.goodancestor.com/domus/versions/',
  });
}

// ---- Cloudflare Access token ----

let certs;
async function staff(request, env) {
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token || !env.ACCESS_AUD) throw fail(401, 'Sign in with a Good Ancestor account to save to the repository.');
  const claims = await verifyAccess(token, env.ACCESS_AUD);
  const email = String(claims.email || '').toLowerCase();
  // EXTRA_EDITORS is a secret (comma-separated emails), kept out of this public repository.
  const extra = String(env.EXTRA_EDITORS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!STAFF.test(email) && !extra.includes(email)) throw fail(403, 'Saving to the repository needs a Good Ancestor account.');
  return email;
}

export async function verifyAccess(token, aud, now = Date.now() / 1000, keys) {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) throw fail(401, 'Sign in again to save to the repository.');
  const header = JSON.parse(text64(h)), claims = JSON.parse(text64(p));
  if (header.alg !== 'RS256') throw fail(401, 'Sign in again to save to the repository.');
  if (!keys) {
    certs ||= fetch(TEAM + '/cdn-cgi/access/certs').then(r => r.json()).catch(e => { certs = undefined; throw e; });
    keys = (await certs).keys;
  }
  const jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) { certs = undefined; throw fail(401, 'Sign in again to save to the repository.'); }
  const key = await crypto.subtle.importKey('jwk', jwk, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes64(s), new TextEncoder().encode(h + '.' + p));
  const auds = [].concat(claims.aud || []);
  if (!ok || !auds.includes(aud) || claims.iss !== TEAM || !(claims.exp > now) || (claims.nbf && claims.nbf > now + 60))
    throw fail(401, 'Sign in again to save to the repository.');
  return claims;
}

// ---- GitHub App installation token ----

async function installationToken(env) {
  const now = Math.floor(Date.now() / 1000);
  const enc = o => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = enc({alg: 'RS256', typ: 'JWT'}) + '.' + enc({iat: now - 60, exp: now + 540, iss: String(env.GITHUB_APP_ID)});
  const der = bytes64(env.GITHUB_APP_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, ''), false);
  const key = await crypto.subtle.importKey('pkcs8', der, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned)));
  const res = await fetch('https://api.github.com/app/installations/' + env.GITHUB_INSTALLATION_ID + '/access_tokens', {
    method: 'POST',
    headers: {authorization: 'Bearer ' + unsigned + '.' + b64url(sig), accept: 'application/vnd.github+json', 'user-agent': 'goodancestor-domus'},
    body: JSON.stringify({repositories: ['domus'], permissions: {contents: 'write'}}),
  });
  if (!res.ok) throw new Error('installation token ' + res.status);
  return (await res.json()).token;
}

// ---- encoding ----

function b64url(u8) {
  let s = '';
  for (const b of u8) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function bytes64(s, url = true) {
  if (url) s = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
const text64 = s => new TextDecoder().decode(bytes64(s));
function base64(str) {
  const u8 = new TextEncoder().encode(str);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
}
