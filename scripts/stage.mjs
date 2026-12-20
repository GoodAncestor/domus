// Build the public files separately from tests and deployment settings.
import {mkdirSync,cpSync,readdirSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const out=new URL('dist/domus/',root);
if(existsSync(out))throw Error('Use a clean build directory. Move dist/domus aside before staging again.');
mkdirSync(out,{recursive:true});
const dirs=['site-prep','design','team','model','versions','history','js','vendor'];
for(const path of readdirSync(root)){
  if(dirs.includes(path)||/\.(html|js|css|jpg|svg|FCStd|txt)$/.test(path)||['AUTHORS.md','LICENSE'].includes(path))
    cpSync(new URL(path,root),new URL(path,out),{recursive:true});
}
