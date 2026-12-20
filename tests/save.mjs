// Staff save path: Access token checks, routing, and publish_save on a copy of the repo.
import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import worker,{verifyAccess} from '../worker.js';
import {record,slugFor} from '../js/variations.js';
import {base} from '../brief.js';

const b64url=u8=>Buffer.from(u8).toString('base64url');
const TEAM='https://goodancestor.cloudflareaccess.com';
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'k1'};
async function jwt(claims,kid='k1'){
  const enc=o=>b64url(Buffer.from(JSON.stringify(o)));
  const unsigned=enc({alg:'RS256',kid})+'.'+enc(claims);
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(unsigned));
  return unsigned+'.'+b64url(new Uint8Array(sig));
}
const now=Math.floor(Date.now()/1000);
const good={aud:['aud1'],iss:TEAM,exp:now+600,email:'andrew@goodancestor.com'};

// Token checks
assert.equal((await verifyAccess(await jwt(good),'aud1',now,[jwk])).email,'andrew@goodancestor.com');
for(const bad of [{...good,aud:['other']},{...good,iss:'https://evil.cloudflareaccess.com'},{...good,exp:now-1}])
  await assert.rejects(verifyAccess(await jwt(bad),'aud1',now,[jwk]),/Sign in again/);
await assert.rejects(verifyAccess(await jwt(good,'nope'),'aud1',now,[jwk]),/Sign in again/);
const forged=(await jwt(good)).split('.');forged[1]=b64url(Buffer.from(JSON.stringify({...good,email:'x@goodancestor.com'})));
await assert.rejects(verifyAccess(forged.join('.'),'aud1',now,[jwk]),/Sign in again/);

// Routing: static paths go to assets; the API refuses without a staff token or setup.
const realFetch=globalThis.fetch;
globalThis.fetch=async url=>{if(String(url)===TEAM+'/cdn-cgi/access/certs')return new Response(JSON.stringify({keys:[jwk]}));throw Error('unexpected fetch '+url);};
const env={ACCESS_AUD:'aud1',ASSETS:{fetch:()=>new Response('asset')}};
const call=(path,init={},token)=>worker.fetch(new Request('https://iconic-cad.goodancestor.com'+path,{...init,headers:{...(token?{'cf-access-jwt-assertion':token}:{}),...(init.headers||{})}}),env);
assert.equal(await (await call('/domus/')).text(),'asset');
const same={origin:'https://iconic-cad.goodancestor.com','content-type':'application/json'};
const post=(headers,token)=>call('/domus/api/save',{method:'POST',body:'{}',headers},token);
assert.equal((await post(same)).status,401);
assert.equal((await post(same,await jwt({...good,email:'someone@gmail.com'}))).status,403);
// An outside editor on the private EXTRA_EDITORS list gets through (503 = past the checks, no GitHub secrets here).
env.EXTRA_EDITORS='Friend@Example.org, other@example.org';
assert.equal((await post(same,await jwt({...good,email:'friend@example.org'}))).status,503);
delete env.EXTRA_EDITORS;
// Cross-site form posts are refused even with a valid staff token.
for(const h of [{...same,origin:'https://evil.example'},{...same,'content-type':'text/plain'},{'content-type':'application/json'},{...same,'sec-fetch-site':'cross-site'}])
  assert.match((await (await post(h,await jwt(good))).json()).error,/from the Domus editor/);
const unset=await post(same,await jwt(good));
assert.equal(unset.status,503);
assert.match((await unset.json()).error,/not set up yet/);
assert.equal((await call('/domus/api/session',{},await jwt(good))).status,200);
assert.equal((await call('/domus/api/other',{},await jwt(good))).status,404);
globalThis.fetch=realFetch;

assert.equal(slugFor('Garden kitchen · Ñandú 2!'),'garden-kitchen-nandu-2');
assert.equal(slugFor('   '),'');

// publish_save on a temporary copy of the repository
const root=new URL('../',import.meta.url).pathname;
const tmp=mkdtempSync(join(tmpdir(),'domus-save-'));
cpSync(root,tmp,{recursive:true,filter:p=>!/\/(node_modules|dist|\.git)(\/|$)/.test(p.slice(root.length-1))});
const primary=JSON.parse(readFileSync(join(tmp,'model/domus.json'),'utf8'));
const first=record(primary,{title:'Shaded loggia',author:'Andrew Malone',note:'Deeper loggia on the south side.',kind:'branch'},base.commit);
const submit=(design,slug='shaded-loggia',savedBy='andrew@goodancestor.com')=>{
  mkdirSync(join(tmp,'submissions'),{recursive:true});
  writeFileSync(join(tmp,'submissions',slug+'.json'),JSON.stringify({schema:'domus.submission/1',slug,savedBy,design}));
  return execFileSync(process.execPath,['scripts/publish_save.mjs'],{cwd:tmp,encoding:'utf8',stdio:['ignore','pipe','pipe']});
};
assert.match(submit(first),/Published shaded-loggia \(new/);
assert.ok(!existsSync(join(tmp,'submissions')));
const catalog=JSON.parse(readFileSync(join(tmp,'versions/catalog.json'),'utf8'));
assert.equal(catalog.at(-1).slug,'shaded-loggia');
assert.match(readFileSync(join(tmp,'versions/entries.js'),'utf8'),/shaded-loggia/);
const second=record(first,{title:'Shaded loggia',author:'Andrew Malone',note:'Wider columns.',kind:'revision'},base.commit);
assert.match(submit(second),/revision/);
assert.equal(JSON.parse(readFileSync(join(tmp,'versions/shaded-loggia.json'),'utf8')).lineage.entries.length,2);
const other=record(primary,{title:'Shaded loggia',author:'Someone',note:'Unrelated design, same name.',kind:'branch'},base.commit);
assert.throws(()=>submit(other),/different history/);
assert.throws(()=>submit(first,'shaded-loggia','someone@gmail.com'),/editor account/);
console.log('PASS staff save: Access token checks, routing, new design, revision, conflicting history, non-staff file');
