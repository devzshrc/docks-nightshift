import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

// Parse just the supported unified-diff subset. Never invoke a shell or apply model paths.
export function apply(source, raw) {
  const patch = raw.trim().replace(/^```(?:diff|patch)?\n([\s\S]*)\n```$/, '$1');
  const [a,b,h,...lines] = patch.split('\n');
  if (a!=='--- a/current.js' || b!=='+++ b/current.js' || !/^@@ -[12](?:,[13])? \+[12](?:,[13])? @@$/.test(h)) return null;
  const original = source.trimEnd().split('\n');
  if (original.length!==3 || ![2,4].includes(lines.length)) return null;
  if (lines.length===4 && (lines.shift()!==' '+original[0] || lines.pop()!==' '+original[2])) return null;
  if (lines[0]!=='-'+original[1] || !/^\+  return (?:true|false|(?:workspace\.plan|session\.cachedPlan) (?:===|!==) (?:'Pro'|'Free'|"Pro"|"Free"));$/.test(lines[1])) return null;
  const policy = [original[0],lines[1].slice(1),original[2],''].join('\n');
  if (policy===source) return null;
  return {policy,patch:[a,b,'@@ -2 +2 @@',...lines,''].join('\n')};
}
export async function propose(source, cwd) {
  const prompt = `Existing member gets HTTP 200 and a CSV after owner changes workspace.plan from Pro to Free. Expected 403 without download. Preserve unrelated Pro exports. Fix only the return line using a strict equality comparison with a quoted plan literal. Return only a unified diff, no context lines, headers --- a/current.js and +++ b/current.js then @@ -2 +2 @@. Source current.js:\n${source}`;
  const {stdout} = await promisify(execFile)('tirion',['--deny-tool','*','--prompt',prompt],{cwd,timeout:90000,maxBuffer:16384});
  return apply(source,stdout);
}
