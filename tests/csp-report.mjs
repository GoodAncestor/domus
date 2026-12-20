import assert from 'node:assert/strict';
import {handleCspReport} from '../csp-report.js';

const lines = [];
const orig = console.log;
console.log = (...a) => lines.push(a.join(' '));
const post = async (body, type = 'application/csp-report', method = 'POST') => {
  lines.length = 0;
  const res = await handleCspReport(new Request('https://x.test/domus/csp-report', {method, body: method === 'POST' ? body : undefined, headers: {'content-type': type}}));
  return {res, out: [...lines]};
};
try {
  const legacy = JSON.stringify({'csp-report': {
    'document-uri': 'https://iconic-cad.goodancestor.com/domus/editor.html?token=SECRET#frag',
    'blocked-uri': 'inline', 'effective-directive': 'script-src-elem', 'violated-directive': 'script-src-elem',
    'source-file': 'https://iconic-cad.goodancestor.com/cdn-cgi/challenge-platform/scripts/jsd/main.js?k=SECRET',
    'line-number': 7, 'script-sample': 'x'.repeat(300), disposition: 'report'}});
  let r = await post(legacy);
  assert.equal(r.res.status, 204);
  assert.equal(r.out.length, 1);
  const v = JSON.parse(r.out[0]);
  assert.equal(v.directive, 'script-src-elem');
  assert.equal(v.documentURL, '/domus/editor.html');
  assert.equal(v.blockedURL, 'inline');
  assert.equal(v.sourceFile, 'https://iconic-cad.goodancestor.com/cdn-cgi/challenge-platform/scripts/jsd/main.js');
  assert.equal(v.line, 7);
  assert.equal(v.sample.length, 80);
  assert.equal(v.disposition, 'report');
  assert.ok(!r.out[0].includes('SECRET') && !r.out[0].includes('?'), 'no query string leakage');

  const api = JSON.stringify([
    {type: 'csp-violation', body: {documentURL: 'https://h.test/domus/a?q=SECRET', blockedURL: 'https://evil.test/p.js?x=SECRET', effectiveDirective: 'script-src-elem', sourceFile: null, lineNumber: 3, sample: 'abc', disposition: 'report'}},
    {type: 'deprecation', body: {id: 'x'}},
    {type: 'csp-violation', body: {documentURL: 'https://h.test/domus/b', blockedURL: 'data:text/plain;base64,SECRET', effectiveDirective: 'img-src', disposition: 'report'}},
  ]);
  r = await post(api, 'application/reports+json');
  assert.equal(r.res.status, 204);
  assert.equal(r.out.length, 2);
  assert.equal(JSON.parse(r.out[0]).blockedURL, 'https://evil.test/p.js');
  assert.equal(JSON.parse(r.out[1]).blockedURL, 'data:');
  assert.ok(!r.out.join('').includes('SECRET'));

  r = await post('x'.repeat(16 * 1024 + 1));
  assert.equal(r.res.status, 413); assert.equal(r.out.length, 0);
  r = await post(null, 'application/csp-report', 'GET');
  assert.equal(r.res.status, 405); assert.equal(r.res.headers.get('allow'), 'POST');
  for (const bad of ['{not json', 'null', '[1,null,"a"]', '{"csp-report":5}', '[{"type":"csp-violation","body":null}]', '']) {
    r = await post(bad);
    assert.equal(r.res.status, 204, bad); assert.equal(r.out.length, 0, bad);
  }
} finally { console.log = orig; }
console.log('PASS csp-report');
