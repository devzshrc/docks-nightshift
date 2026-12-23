// Comparator: plain code, no model. The same checks run in the Docker sandbox on the current copy and on the patched copy.
// A patch is verified only if the check that failed now passes and no other check got worse.
import {existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

/** Pass beats Fail beats anything unusable (Blocked, Inconsistent, Untested). */
export const score = verdict => verdict==='Pass' ? 2 : verdict==='Fail' ? 1 : 0;

/** One verdict from the trials of a check: Pass or Fail only when every trial agrees on the status, Blocked if any was blocked. Output text may differ between trials (timings). */
export function settle(results) {
  if (!results.length || results.some(r=>!r)) return 'Untested';
  if (results.some(r=>r.status==='Blocked')) return 'Blocked';
  if (results.every(r=>r.status==='Pass')) return 'Pass';
  if (results.every(r=>r.status==='Fail')) return 'Fail';
  return 'Inconsistent';
}

/** The existing checks of a copy, from its checks/ folder: {id,script}. Scripts are *.mjs (run with node) or *.sh. */
export function existingChecks(dir) {
  const folder = join(dir,'checks');
  if (!existsSync(folder)) return [];
  return readdirSync(folder).sort().flatMap(name=>{
    if (/^[\w.-]+\.mjs$/.test(name)) return [{id:`checks/${name}`,script:`node checks/${name}`}];
    if (/^[\w.-]+\.sh$/.test(name)) return [{id:`checks/${name}`,script:`sh checks/${name}`}];
    return [];
  });
}

/**
 * current and patched map a check id to its verdict. `target` is the id of the check written for this incident.
 * Returns {verified, reasons, rows:[{id,kind,current,patched,outcome}]}.
 */
export function compareResults({target,current,patched}) {
  const rows = [], reasons = [];
  for (const id of [target,...Object.keys(current).filter(k=>k!==target)]) {
    const before = current[id] ?? 'Untested', after = patched[id] ?? 'Untested', kind = id===target ? 'failing check' : 'existing check';
    let outcome;
    if (id===target) {
      outcome = before!=='Fail' ? 'not failing before' : after==='Pass' ? 'fixed' : 'still failing';
      if (outcome!=='fixed') reasons.push(`The failing check is ${outcome==='still failing' ? `still not passing (${after})` : `not failing on the current copy (${before})`}.`);
    } else {
      outcome = score(after)<score(before) ? 'worse' : score(after)>score(before) ? 'better' : 'same';
      if (outcome==='worse') reasons.push(`${id} got worse: ${before} to ${after}.`);
    }
    rows.push({id,kind,current:before,patched:after,outcome});
  }
  return {verified:reasons.length===0,reasons,rows};
}
