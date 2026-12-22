import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {isUtf8} from 'node:buffer';
import {inflateRawSync} from 'node:zlib';
import {isAbsolute,join,dirname} from 'node:path';
import {mkdirSync,writeFileSync,rmSync,lstatSync,readdirSync,readFileSync} from 'node:fs';

const run = promisify(execFile);
const MiB = 1024 * 1024;
function check(ok) {
  if (!ok) throw Error('Invalid or oversized GitHub archive');
}

// Read only regular files from GitHub zipballs. Never apply archive permissions,
// link targets, extra fields or local-header filenames to the filesystem.
function unpack(zip,dir,deadline) {
  const end = zip.lastIndexOf(Buffer.from('504b0506','hex'));
  const short = offset => zip.readUInt16LE(offset);
  const long = offset => zip.readUInt32LE(offset);
  check(end >= 0 && end + 22 + short(end+20) === zip.length);
  const count = short(end+10);
  let pos = long(end+16), total = 0, root;
  check(count > 0 && count <= 15000 && pos + long(end+12) === end);
  for (let i=0;i<count;i++) {
    check(Date.now() < deadline && long(pos) === 0x02014b50);
    const method = short(pos+10), packed = long(pos+20), size = long(pos+24);
    const length = short(pos+28), type = short(pos+40) & 0xf000;
    const local = long(pos+42);
    const name = zip.subarray(pos+46,pos+46+length);
    pos += 46 + length + short(pos+30) + short(pos+32);
    check(length <= 1024 && isUtf8(name) && pos <= end);
    const [prefix,...parts] = name.toString().split('/');
    root ??= prefix;
    check(prefix && prefix === root && parts.length && parts.length <= 48);
    const directory = parts.at(-1) === '';
    if (directory) parts.pop();
    check(parts.every(p=>p && p !== '.' && p !== '..' && !/[\\:\x00-\x1f]/.test(p)));
    // Git archives can omit Unix mode bits for ordinary non-executable files.
    if (directory || parts.some(p=>/^\.git$/i.test(p)) || (type && type !== 0x8000)) continue;
    total += size;
    check(total <= 100*MiB && size <= 16*MiB && long(local) === 0x04034b50);
    const start = local + 30 + short(local+26) + short(local+28);
    check(start+packed <= end && (method === 0 || method === 8));
    const data = zip.subarray(start,start+packed);
    const bytes = method === 0 ? data : inflateRawSync(data,{maxOutputLength:size || 1});
    check(bytes.length === size);
    const file = join(dir,...parts);
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    writeFileSync(file,bytes,{flag:'wx',mode:0o600});
  }
  check(pos === end);
}

export async function checkout(repo,ref='',dir) {
  const match = typeof repo === 'string' && /^(?:https:\/\/github\.com\/)?([a-z0-9][a-z0-9-]*)\/([a-z0-9_.-]+?)\/?$/i.exec(repo);
  const name = match && match[2].replace(/\.git$/i,'');
  if (!name || /^\.+$/.test(name) || !isAbsolute(dir)) throw Error('Invalid GitHub repository or destination');
  if (typeof ref !== 'string' || ref.length > 255 || (ref && (!/^[\w.][\w./+-]*$/.test(ref) || ref.includes('..') || ref.split('/').some(p=>!p || p.startsWith('.') || p.endsWith('.lock') || p.endsWith('.'))))) throw Error('Invalid GitHub ref');
  repo = `${match[1]}/${name}`;
  mkdirSync(dir,{mode:0o700});
  const deadline = Date.now()+30000;
  async function api(path,maxBuffer,...args) {
    const timeout = deadline-Date.now();
    if (timeout <= 0) throw Error('Checkout timed out');
    try {
      const {stdout} = await run('gh',['api','--hostname','github.com',`repos/${repo}/${path}`,...args],{
        timeout,maxBuffer,encoding:'buffer',killSignal:'SIGKILL',env:{...process.env,GH_PROMPT_DISABLED:'1'}
      });
      return stdout;
    } catch { throw Error('GitHub download failed or exceeded limits; check gh authentication and ref'); }
  }
  try {
    const sha = (await api(`commits/${encodeURIComponent(ref || 'HEAD')}`,1024,'-H','Accept: application/vnd.github.sha')).toString().trim();
    if (!/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid GitHub commit');
    unpack(await api(`zipball/${sha}`,32*MiB),dir,deadline);
    return {repo,sha};
  } catch (error) {
    rmSync(dir,{recursive:true,force:true});
    throw error;
  }
}

const hidden = /^\./;
const vendored = /^(?:node_modules|vendor|third[-_]party|dist|build|target|coverage|venv|__pycache__|out|generated|bower_components)$/i;
const secretName = /secret|credential|password|private[-_]?key|api[-_]?key|token|\.min\./i;
const lockfile = /(?:\.lock|lock\.json)$/i;
const envFile = /^env\./i;
const ignored = {test: name => hidden.test(name) || vendored.test(name) || secretName.test(name) || lockfile.test(name) || envFile.test(name)};
const source = /\.(?:[cm]?[jt]sx?|py|rb|go|rs|java|kt|scala|cs|php|swift|c|cc|cpp|h|hpp|vue|svelte|html|css|sql|sh|exs?|dart|lua|graphql|proto|tsx|fs|clj|pl|r|hs|zig|mjs|md)$|^(?:package\.json|go\.mod|Cargo\.toml|pyproject\.toml|requirements\.txt|Gemfile|pom\.xml)$/i;
const sensitive = /-----BEGIN [^\n]{0,40}PRIVATE KEY|(?:password|passwd|secret|token|api[_-]?key|authorization|database_url)[\w-]*['"]?\s*[:=]\s*\S|(?:gh[pousr]_|github_pat_|AKIA|sk-)[\w-]{12,}|:\/\/[^\s/:@]+:[^\s/@]+@/i;

export function context(dir) {
  const files = [];
  let entries = 0, budget = 16*MiB;
  function visit(folder,prefix,depth) {
    if (depth > 32 || !lstatSync(folder).isDirectory()) return;
    for (const name of readdirSync(folder).sort()) {
      if (++entries > 12000 || budget <= 0) break;
      if (ignored.test(name) || /[\x00-\x1f]/.test(name)) continue;
      const path = prefix+name, file = join(folder,name);
      const stat = lstatSync(file);
      if (stat.isDirectory()) visit(file,path+'/',depth+1);
      else if (stat.isFile() && source.test(name) && stat.size <= 256*1024) {
        budget -= stat.size;
        const bytes = readFileSync(file);
        if (!isUtf8(bytes)) continue;
        const text = bytes.toString();
        if (/[\x00-\x08\x0e-\x1f]/.test(text) || sensitive.test(text)) continue;
        const priority = /^(?:package\.json|go\.mod|Cargo\.toml|pyproject\.toml)$/.test(name) ? 0 :
          /^(?:app|main|server|index|routes?|api|controller|policy)\b/i.test(name) ? 1 : /\.md$|test|spec/i.test(path) ? 3 : 2;
        files.push({path,text,priority});
      }
    }
  }
  visit(dir,'',0);
  files.sort((a,b)=>a.priority-b.priority);
  let result = 'Paths:\n';
  for (const {path} of files) {
    if (result.length+path.length > 7000) break;
    result += path+'\n';
  }
  for (const {path,text} of files) {
    result += `\n--- ${path} ---\n${text.slice(0,4000)}\n`;
    if (result.length >= 35000) break;
  }
  return result.slice(0,35000);
}
