// Unified-diff handling for specialist patches. Patches are only ever applied to throw-away copies,
// never to the target, and the patch a person receives is regenerated from the applied result so git can always apply it.
import {cpSync,existsSync,mkdirSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {dirname,join,posix,resolve,sep} from 'node:path';
import {createHash} from 'node:crypto';

/** Checks and tests a specialist may never edit. */
export const PROTECTED = /(?:(?:^|\/)(?:checks?|tests?|__tests__|specs?)\/)|(?:\.(?:test|spec)\.[cm]?[jt]sx?$)/i;
/** Database and schema files always need a person. */
export const SCHEMA = /(?:^|\/)(?:db|database|migrations?)\/|\.sql$|(?:^|\/)schema[^/]*$/i;
const LIMITS = {chars:20000,files:10};

export class PatchError extends Error {
  /** kind: invalid | protected | schema | no-apply */
  constructor(kind,message) {super(message); this.name = 'PatchError'; this.kind = kind;}
}

const lines = text => text==='' ? [] : text.replace(/\n$/,'').split('\n');

function cleanPath(raw) {
  const path = String(raw).trim().split('\t')[0].replace(/^[ab]\//,'');
  if (!path || path.includes('\0') || path.includes('\\') || path.startsWith('/') || path.split('/').some(part=>part==='..' || part==='' ) || posix.normalize(path)!==path) {
    throw new PatchError('invalid',`Unsafe or malformed path in patch: ${JSON.stringify(String(raw).slice(0,80))}`);
  }
  return path;
}

/** Parses a unified diff into [{path,isNew,hunks:[{start,lines:[[op,text]]}]}]. Header counts are ignored (models miscount). */
export function parsePatch(text) {
  if (typeof text!=='string' || !text.trim()) throw new PatchError('invalid','Empty patch');
  if (text.length>LIMITS.chars || text.includes('\0')) throw new PatchError('invalid','Patch is too large or contains NUL');
  const rows = text.replace(/\r\n/g,'\n').split('\n'), files = [];
  let file = null, hunk = null;
  for (let i=0;i<rows.length;i++) {
    const row = rows[i];
    if (row.startsWith('--- ') && rows[i+1]?.startsWith('+++ ') && !(hunk && !/^--- (?:a\/|\/dev\/null)/.test(row))) {
      const from = row.slice(4).trim(), to = rows[++i].slice(4).trim();
      if (to==='/dev/null') throw new PatchError('invalid','Deleting files is not allowed');
      file = {path:cleanPath(to),isNew:from==='/dev/null',hunks:[]};
      if (!file.isNew && cleanPath(from)!==file.path) throw new PatchError('invalid','Renames are not allowed');
      files.push(file); hunk = null;
    } else if (row.startsWith('@@')) {
      const m = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(row);
      if (!file || !m) throw new PatchError('invalid','Malformed hunk header');
      hunk = {start:Number(m[1]),lines:[]}; file.hunks.push(hunk);
    } else if (hunk && /^[ +-]/.test(row)) hunk.lines.push([row[0],row.slice(1)]);
    else if (hunk && row==='') hunk.lines.push([' ','']);
    else if (row.startsWith('\\')) continue;
    else if (hunk && row!=='') hunk = null;
  }
  // Trailing blank context lines are usually the end of the text, not part of the file; context at a hunk's end is optional.
  for (const f of files) for (const h of f.hunks) while (h.lines.at(-1)?.[0]===' ' && h.lines.at(-1)[1]==='') h.lines.pop();
  if (!files.length || files.some(f=>!f.hunks.length || f.hunks.some(h=>!h.lines.some(([op])=>op!==' ')))) throw new PatchError('invalid','Patch has no changes');
  if (files.length>LIMITS.files) throw new PatchError('invalid','Patch touches too many files');
  return files;
}

function applyHunks(before,file) {
  const out = file.isNew ? [] : lines(before);
  let shift = 0;
  for (const hunk of file.hunks) {
    const old = hunk.lines.filter(([op])=>op!=='+').map(([,t])=>t), added = hunk.lines.filter(([op])=>op!=='-').map(([,t])=>t);
    const at = i => old.every((t,k)=>out[i+k]===t);
    let index = Math.max(0,hunk.start-1+shift);
    if (file.isNew) index = 0;
    else if (!at(index)) {
      const found = []; for (let i=0;i+old.length<=out.length;i++) if (at(i)) found.push(i);
      if (found.length!==1) throw new PatchError('no-apply',`Hunk does not apply to ${file.path} (${found.length ? 'ambiguous' : 'context not found'})`);
      index = found[0];
    }
    out.splice(index,old.length,...added);
    shift += added.length-old.length;
  }
  return out.join('\n')+'\n';
}

/** One canonical unified diff for a file; '' when nothing changed. `before` is null for a new file. */
export function unifiedDiff(path,before,after,context=3) {
  const a = before===null ? [] : lines(before), b = lines(after);
  let s = 0; while (s<a.length && s<b.length && a[s]===b[s]) s++;
  let ea = a.length, eb = b.length; while (ea>s && eb>s && a[ea-1]===b[eb-1]) {ea--; eb--;}
  if (s===ea && s===eb) return '';
  const from = Math.max(0,s-context), to = Math.min(a.length,ea+context);
  const body = [...a.slice(from,s).map(l=>' '+l),...a.slice(s,ea).map(l=>'-'+l),...b.slice(s,eb).map(l=>'+'+l),...a.slice(ea,to).map(l=>' '+l)];
  const oldCount = to-from, newCount = oldCount-(ea-s)+(eb-s);
  const head = before===null ? ['--- /dev/null',`+++ b/${path}`,`@@ -0,0 +1,${newCount} @@`] : [`--- a/${path}`,`+++ b/${path}`,`@@ -${oldCount?from+1:from},${oldCount} +${newCount?from+1:from},${newCount} @@`];
  return [...head,...body].join('\n')+'\n';
}

/** Copies a directory tree, leaving out dependencies and VCS data. */
export function copyTree(from,to) {
  rmSync(to,{recursive:true,force:true});
  mkdirSync(dirname(to),{recursive:true,mode:0o700});
  cpSync(from,to,{recursive:true,filter:src=>!/(?:^|[\\/])(?:node_modules|\.git)$/.test(src)});
}

/** Sorted relative paths of every file under a directory. */
export function listFiles(dir,prefix='') {
  return readdirSync(dir,{withFileTypes:true}).sort((x,y)=>x.name<y.name?-1:1).flatMap(entry=>
    entry.isDirectory() ? listFiles(join(dir,entry.name),`${prefix}${entry.name}/`) : [`${prefix}${entry.name}`]);
}
function digestFiles(dir,keep) {
  const hash = createHash('sha256');
  for (const path of listFiles(dir).filter(keep)) hash.update(path+'\0').update(readFileSync(join(dir,path))).update('\0');
  return hash.digest('hex');
}
/** Digest of every protected (check/test) file under a directory. */
export const protectedDigest = dir => digestFiles(dir,p=>PROTECTED.test(p));
/** Digest of every file under a directory. */
export const treeDigest = dir => digestFiles(dir,()=>true);

/**
 * Validates `text` and applies it to `dir`, which must be a disposable copy. Returns {files,patch}: the touched paths and the canonical diff.
 * Throws PatchError (invalid | protected | schema | no-apply). Nothing outside `dir` is ever written.
 */
export function applyPatchTo(dir,text) {
  const files = parsePatch(text), base = resolve(dir), results = [];
  for (const file of files) {
    if (PROTECTED.test(file.path)) throw new PatchError('protected',`Specialists cannot edit checks or tests: ${file.path}`);
    if (SCHEMA.test(file.path)) throw new PatchError('schema',`Database or schema file needs a person: ${file.path}`);
  }
  for (const file of files) {
    const target = resolve(base,file.path);
    if (!target.startsWith(base+sep)) throw new PatchError('invalid','Path escapes the copy');
    const exists = existsSync(target);
    if (file.isNew===exists || (exists && !statSync(target).isFile())) throw new PatchError('no-apply',file.isNew ? `File already exists: ${file.path}` : `File not found: ${file.path}`);
    const before = file.isNew ? null : readFileSync(target,'utf8');
    results.push({path:file.path,target,before,after:applyHunks(before ?? '',file)});
  }
  for (const r of results) {mkdirSync(dirname(r.target),{recursive:true}); writeFileSync(r.target,r.after);}
  return {files:results.map(r=>r.path),patch:results.map(r=>unifiedDiff(r.path,r.before,r.after)).join('')};
}

/** Best-effort list of paths a patch text mentions, for showing a rejected patch; never throws. */
export function pathsIn(text) {
  return [...String(text).matchAll(/^\+\+\+ (?:b\/)?(\S+)/gm)].map(m=>m[1]).filter(p=>p!=='/dev/null').slice(0,20);
}
