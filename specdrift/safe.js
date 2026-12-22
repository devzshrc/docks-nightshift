import {existsSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';

export const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

// Return the value only when it is a canonical lowercase UUID.
export function runId(value) {
  if (typeof value!=='string' || !UUID.test(value)) throw Error('Invalid run ID');
  return value;
}

// Resolve `path` (relative to the working directory) and require that it stays inside `root`; returns the absolute path.
export function within(root,path) {
  const base = resolve(root), target = resolve(String(path));
  if (target!==base && !target.startsWith(base+sep)) throw Error('Path is outside the workspace');
  return target;
}

// Workspace-relative form of a user-supplied path; rejects anything outside the working directory.
export function inside(path) {
  const rel = relative(process.cwd(),within(process.cwd(),path));
  if (isAbsolute(rel)) throw Error('Path is outside the workspace');
  return rel || '.';
}

// Absolute Docker CLI path from fixed install locations, so PATH is never searched.
export const docker = ['/usr/local/bin/docker','/opt/homebrew/bin/docker','/usr/bin/docker',
  '/Applications/Docker.app/Contents/Resources/bin/docker'].find(existsSync) ?? '/usr/local/bin/docker';
