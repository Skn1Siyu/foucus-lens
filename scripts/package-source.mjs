import {lstatSync,mkdirSync,copyFileSync,rmSync,readFileSync,writeFileSync}from'node:fs';
import {resolve,join,dirname}from'node:path';
import {execFileSync}from'node:child_process';
import {createHash}from'node:crypto';
const root=resolve(import.meta.dirname,'..'),out=join(root,'release'),stage=join(out,'source/focus_lens_web');
execFileSync(process.execPath,['scripts/audit-public.mjs'],{cwd:root,stdio:'inherit'});
rmSync(join(out,'source'),{recursive:true,force:true});mkdirSync(stage,{recursive:true});
// Copy only tracked project files. Never walk the local workspace for release inputs.
const files=execFileSync('git',['ls-files','--cached','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
if(!files.includes('package.json'))throw new Error('Source packaging requires a Git checkout');
for(const file of files){
 const src=join(root,file),dest=join(stage,file);
 if(!lstatSync(src).isFile())throw new Error('Non-regular source file: '+file);
 mkdirSync(dirname(dest),{recursive:true});
 copyFileSync(src,dest);
}
const target=join(out,`focus-lens-web-${JSON.parse(readFileSync(join(root,'package.json'))).version}-source.zip`);rmSync(target,{force:true});execFileSync('zip',['-qXr',target,'focus_lens_web'],{cwd:join(out,'source')});
const hash=createHash('sha256').update(readFileSync(target)).digest('hex');writeFileSync(target+'.sha256',`${hash}  ${target.split('/').at(-1)}\n`);console.log(JSON.stringify({archive:target,bytes:lstatSync(target).size,sha256:hash}));
