// Public collector for Content-Security-Policy violation reports (POST /domus/csp-report).
// Deliberately outside /domus/api/, which sits behind Cloudflare Access: browsers send
// reports without credentials. Accepts legacy report-uri bodies and Reporting API
// (report-to) bodies, logs one compact JSON line per violation, never throws.

export const MAX_REPORT_BYTES = 16 * 1024;
const MAX_VIOLATIONS = 20;

const empty = (status, headers = {}) => new Response(null, {status, headers});

// Origin + path only: drops query, fragment, credentials. Non-URL values (inline, eval,
// data) pass through truncated.
const urlPath = (v) => {
  if (typeof v !== 'string' || !v) return '';
  try {
    const u = new URL(v);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.origin + u.pathname;
    return u.protocol; // data:, blob: ... never log the payload
  } catch {
    return v.slice(0, 40);
  }
};
const docPath = (v) => {
  try { return new URL(v).pathname; } catch { return ''; }
};
const text = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Accepts both key spellings: legacy (blocked-uri) and Reporting API (blockedURL).
export function normalize(b) {
  if (!b || typeof b !== 'object') return null;
  const directive = text(b['effective-directive'] ?? b.effectiveDirective ?? b['violated-directive'] ?? b.violatedDirective, 60);
  if (!directive) return null;
  return {
    csp: 'violation',
    directive,
    blockedURL: urlPath(b['blocked-uri'] ?? b.blockedURL ?? b.blockedUri),
    documentURL: docPath(b['document-uri'] ?? b.documentURL ?? b.documentUri),
    sourceFile: urlPath(b['source-file'] ?? b.sourceFile),
    line: num(b['line-number'] ?? b.lineNumber),
    sample: text(b['script-sample'] ?? b.sample, 80),
    disposition: text(b.disposition, 12),
  };
}

export function extract(parsed) {
  const out = [];
  if (Array.isArray(parsed)) {
    for (const r of parsed.slice(0, MAX_VIOLATIONS))
      if (r && r.type === 'csp-violation') out.push(normalize(r.body));
  } else if (parsed && typeof parsed === 'object' && parsed['csp-report']) {
    out.push(normalize(parsed['csp-report']));
  }
  return out.filter(Boolean);
}

export async function handleCspReport(request) {
  try {
    if (request.method !== 'POST') return empty(405, {allow: 'POST'});
    if (Number(request.headers.get('content-length') || 0) > MAX_REPORT_BYTES) return empty(413);
    // Read at most the cap + 1 bytes so a missing/lying content-length cannot buffer more.
    const reader = request.body?.getReader();
    const chunks = [];
    let size = 0;
    while (reader) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REPORT_BYTES) { await reader.cancel(); return empty(413); }
      chunks.push(value);
    }
    const buf = new Uint8Array(size);
    let off = 0;
    for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
    let parsed;
    try { parsed = JSON.parse(new TextDecoder().decode(buf)); } catch { return empty(204); }
    for (const v of extract(parsed)) console.log(JSON.stringify(v));
  } catch {
    // A collector never errors back at the browser.
  }
  return empty(204);
}
