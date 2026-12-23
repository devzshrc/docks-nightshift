// Morning dashboard: one static HTML page, no scripts. Decision cards come first, most urgent first.
// Every value that came from an event, a model or a check is untrusted and goes through esc().
export const esc = value => String(value ?? '').replace(/[&<>"'`]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[ch]));

const STATUS = {
  verified:['Verified: a person must still review and apply','verified'],
  needs_person:['Needs a person','person'],
  error:['Error: rerun or take over','error'],
  pending:['Not finished yet','pending']
};
const BOTS = {ui:'UI agent',sde:'SDE agent',se:'SE agent'};
const OUTCOME = {fixed:'fixed',worse:'worse',better:'better',same:'same','still failing':'still failing','not failing before':'not failing before'};

const row = (...cells) => `<tr>${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`;

function comparatorTable(decision) {
  const rows = decision.comparison?.rows;
  if (rows?.length) return `<table><thead><tr><th>Check</th><th>Current copy</th><th>Patched copy</th><th>Result</th></tr></thead><tbody>${
    rows.map(r=>row(`<code>${esc(r.id)}</code><br><small>${esc(r.kind)}</small>`,esc(r.current),esc(r.patched),`<b class="${esc(r.outcome==='worse'||r.outcome==='still failing'||r.outcome==='not failing before'?'bad':'good')}">${esc(OUTCOME[r.outcome] ?? r.outcome)}</b>`)).join('')}</tbody></table>`;
  const current = Object.entries(decision.current ?? {});
  if (current.length) return `<table><thead><tr><th>Check</th><th>Current copy</th><th>Patched copy</th></tr></thead><tbody>${
    current.map(([id,v])=>row(`<code>${esc(id)}</code>`,esc(v),'<i>no patched copy</i>')).join('')}</tbody></table>`;
  return '<p class="muted">No checks were run for this event.</p>';
}

function botLine(decision) {
  const label = decision.label;
  if (!label) return '<p class="muted">No bot has worked on this event yet.</p>';
  const parts = [`<li>Orchestrator: labelled <b>${esc(label.label)}</b>, difficulty ${esc(label.difficulty)}. ${esc(label.reason)}</li>`];
  if (decision.check) parts.push(`<li>Testing agent: wrote <q>${esc(decision.check.name)}</q>.</li>`);
  for (const a of decision.attempts ?? []) {
    parts.push(`<li>${esc(BOTS[label.label] ?? 'Specialist')}: attempt ${esc(a.n)} at ${esc(a.effort)} effort, ${esc(String(a.status).replace('_',' '))}${a.reason ? `: ${esc(a.reason)}` : ''}${a.summary ? ` (${esc(a.summary)})` : ''}</li>`);
  }
  return `<ul>${parts.join('')}</ul>`;
}

function card(decision,index) {
  const [text,cls] = STATUS[decision.status] ?? STATUS.pending, ev = decision.event;
  const patch = decision.patch
    ? `<h3>Patch${decision.status==='verified' ? '' : ' (<b class="bad">not verified, do not apply without review</b>)'}</h3><pre>${esc(decision.patch)}</pre>`
    : '<h3>Patch</h3><p class="muted">No patch to show.</p>';
  const command = decision.command
    ? `<h3>Command to apply it</h3><pre>${esc(decision.command)}</pre><p class="muted">Run from the repository root. The team never applies a patch to the target.</p>`
    : '<h3>Command to apply it</h3><p class="muted">None: nothing here is safe to apply automatically.</p>';
  return `<article class="card ${cls}" id="card-${esc(index+1)}">
<h2>#${esc(index+1)} <code>${esc(ev.id)}</code> <span class="pill ${cls}">${esc(text)}</span>${ev.mock ? ' <span class="mock">MOCK DATA</span>' : ''}</h2>
${decision.reason ? `<p class="reason"><b>Why a person:</b> ${esc(decision.reason)}</p>` : ''}
<h3>What happened</h3>
<blockquote>${esc(ev.text)}</blockquote>
<p class="muted">${esc(ev.type)} from ${esc(ev.source || 'unknown source')}${ev.time ? `, ${esc(ev.time)}` : ''}${ev.files?.length ? `, files: ${esc(ev.files.join(', '))}` : ''}</p>
<h3>Affected users</h3>
<p><b>${esc(ev.affectedUsers.toLocaleString('en-US'))}</b> users, severity <b>${esc(ev.severity)}</b>, priority ${esc(ev.priority?.rank ?? '')} (${esc(ev.priority?.category ?? '')})</p>
<h3>Which bot</h3>
${botLine(decision)}
<h3>Comparator results</h3>
${comparatorTable(decision)}
${patch}
${command}
</article>`;
}

/** decisions: [{event,status,...}] in priority order. */
export function renderDashboard({decisions,rejected=[],meta={}}) {
  const count = status => decisions.filter(d=>d.status===status).length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Morning dashboard</title>
<style>
body{font:15px/1.45 system-ui,sans-serif;margin:0 auto;padding:1rem;max-width:62rem;color:#1b1f23;background:#f6f8fa}
.banner{background:#fff3bf;border:1px solid #e0c200;padding:.5rem .75rem;border-radius:.4rem}
.card{background:#fff;border:1px solid #d0d7de;border-left:.4rem solid #8c959f;border-radius:.4rem;padding:.25rem 1rem 1rem;margin:1rem 0}
.card.verified{border-left-color:#1a7f37}.card.person{border-left-color:#bf8700}.card.error{border-left-color:#cf222e}
h2{font-size:1.15rem}h3{font-size:.95rem;margin:1rem 0 .25rem;color:#57606a;text-transform:uppercase;letter-spacing:.03em}
.pill{font-size:.8rem;padding:.1rem .5rem;border-radius:1rem;background:#eaeef2}.pill.verified{background:#dafbe1}.pill.person{background:#fff8c5}.pill.error{background:#ffebe9}
.mock{font-size:.75rem;padding:.1rem .4rem;border-radius:.25rem;background:#8250df;color:#fff}
blockquote{margin:0;padding:.25rem .75rem;border-left:.25rem solid #d0d7de;background:#f6f8fa;white-space:pre-wrap;overflow-wrap:anywhere}
pre{background:#0d1117;color:#e6edf3;padding:.75rem;border-radius:.4rem;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #d0d7de;padding:.25rem .5rem;text-align:left;vertical-align:top}
.good{color:#1a7f37}.bad{color:#cf222e}.muted{color:#57606a}.reason{background:#fff8c5;padding:.4rem .6rem;border-radius:.3rem}
code{overflow-wrap:anywhere}
</style></head>
<body>
<h1>Morning dashboard</h1>
<p class="banner"><b>${decisions.some(d=>d.event.mock) ? 'Mock data. ' : ''}</b>Nothing below was applied, pushed or deployed. A person applies every patch.</p>
<p>${esc(decisions.length)} events: <b>${esc(count('verified'))}</b> verified patches, <b>${esc(count('needs_person'))}</b> need a person, <b>${esc(count('error'))}</b> errors, <b>${esc(count('pending'))}</b> not finished.${rejected.length ? ` ${esc(rejected.length)} event lines were rejected.` : ''}</p>
${decisions.map(card).join('\n')}
${rejected.length ? `<h2>Rejected event lines</h2><ul>${rejected.map(r=>`<li>line ${esc(r.line)}: ${esc(r.error)}</li>`).join('')}</ul>` : ''}
<h2>Run</h2>
<p class="muted">Model: ${esc(meta.model ?? 'unknown')}. Sandbox: Docker image ${esc(meta.image ?? 'unknown')}. Started ${esc(meta.started ?? '')}, updated ${esc(meta.updated ?? '')}${meta.stopReason ? `, stopped: ${esc(meta.stopReason)}` : ''}. Step log: <code>${esc(meta.log ?? 'runs/night.jsonl')}</code>.</p>
</body></html>
`;
}
