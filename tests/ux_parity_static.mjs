// Run from repository root after npm ci in apps/web. No API or external requests.
import ts from '../apps/web/node_modules/typescript/lib/typescript.js';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const base = process.argv[2] || 'origin/main';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const root = 'apps/web/src';
function files(dir) { return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):[join(dir,e.name)]); }
const protectedPaths = ['apps/web/src/main.tsx','apps/web/src/shared/api','apps/web/src/styles/tokens.css','apps/web/package.json','apps/web/package-lock.json','apps/api','contracts','infra'];
const changed = git('diff','--name-only',base).split('\n').filter(Boolean);
for (const path of protectedPaths) assert(!changed.some(p=>p===path||p.startsWith(path+'/')), 'Protected path changed: '+path);
function collect(text, path) {
  const source = ts.createSourceFile(path,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const api=[], forms=[], mutations=[];
  const printer = ts.createPrinter({removeComments:true});
  function visit(n) {
    if(ts.isPropertyAccessExpression(n) && ['researchApi','supabase.auth'].includes(n.expression.getText(source))) api.push(n.getText(source));
    if(ts.isJsxAttribute(n) && n.name.getText(source)==='onSubmit') forms.push(printer.printNode(ts.EmitHint.Unspecified,n,source));
    if(ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ['mutate','mutateAsync','invalidateQueries'].includes(n.expression.name.text)) mutations.push(printer.printNode(ts.EmitHint.Unspecified,n,source));
    ts.forEachChild(n,visit);
  }
  visit(source); return {api:api.sort(), forms:forms.sort(), mutations:mutations.sort()};
}
let checked = 0, apiCount=0,formCount=0,mutationCount=0;
for(const path of files(root).filter(p=>p.endsWith('.tsx'))) {
 const previous=git('show',base+':'+path);
 const current=readFileSync(path,'utf8');
 const before=collect(previous,path), after=collect(current,path);
 assert.deepEqual(after,before,path+' API, submit, mutation/invalidation parity');
 checked++;apiCount+=after.api.length;formCount+=after.forms.length;mutationCount+=after.mutations.length;
}
const tokens = readFileSync(root+'/styles/tokens.css','utf8');
for(const color of ['2A28AD','5DEA90','E23D8B','222174','45214D','FBF09E','F6FBFA','151525']) assert(tokens.includes('#'+color));
for(const font of ['Cormorant Garamond','Be Vietnam Pro','IBM Plex Mono']) assert(tokens.includes(font));
console.log(JSON.stringify({base,tsxFiles:checked,apiReferences:apiCount,formSubmitHandlers:formCount,mutationOrInvalidationCalls:mutationCount,protectedPaths,brandTokens:8,fonts:3},null,2));
console.log('PASS: static parity; this does not prove browser interactions or backend behavior.');
