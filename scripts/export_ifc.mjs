// Regenerate Domus.ifc from model/domus.json (architectural baseline, no solar layer, like Domus.FCStd).
// tests/ifc.mjs fails if the committed file drifts from the model.
import {readFileSync,writeFileSync} from 'node:fs';
import {ifc} from '../js/ifc.js';
const root=new URL('../',import.meta.url);
writeFileSync(new URL('Domus.ifc',root),await ifc(JSON.parse(readFileSync(new URL('model/domus.json',root),'utf8'))));
