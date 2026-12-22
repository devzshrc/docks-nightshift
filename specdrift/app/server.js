import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { canExport } from './current.js';

const teams = {
  main: { plan: 'Pro', projects: [{ id: 7, text: 'Harbor map' }, { id: 9, text: 'Night roster' }] },
  other: { plan: 'Pro', projects: [{ id: 2, text: 'Lighthouse' }] }
};
const sessions = new Map();
const mailbox = [];
const html = `<!doctype html><title>Workspace</title><style>
body{margin:8vh auto;padding:0 6%;max-width:780px;background:#f6f6f2;color:#193d38;font:17px system-ui}
h1{font:42px Georgia}h2{font-size:24px}h2:before{content:"Workspace plan · ";font-weight:400}
button{font:600 15px system-ui;cursor:pointer;background:#175b50;color:white;padding:11px 18px;border:0;border-radius:7px}
nav button{color:#175b50;background:#e1efe9}
main{background:white;margin-top:24px;border:1px solid #dae2dd;padding:28px;border-radius:16px}
pre{white-space:pre-wrap;font:15px monospace;background:#f5f7f6;padding:16px}
output{display:block;margin-top:18px;font-weight:600}output:empty{display:none}
</style><small>SPECDRIFT / SAMPLE APPLICATION</small><h1>Workspace</h1>
<nav><button>Owner</button><button>Member</button><button>Other</button></nav>
<main hidden><h2></h2><pre></pre><button id="down">Downgrade</button>
<button id="csv">Export CSV</button><button id="archive">Archive 7</button><output></output></main>
<script>
const $ = s => document.querySelector(s);
async function refresh() {
 const state = await (await fetch('/state')).json();
 $('h2').textContent = state.plan;
 $('pre').textContent = JSON.stringify(state.projects);
 $('main').hidden = false;
 $('#down').hidden = state.role !== 'Owner';
}
for (const b of document.querySelectorAll('nav button')) b.onclick = async () => {
 await fetch('/login/'+b.textContent,{method:'POST'}); await refresh(); document.querySelector('h1').textContent='Workspace · '+b.textContent;
};
$('#down').onclick = async () => {const ack = await fetch('/downgrade',{method:'POST'}); if (ack.ok) $('h2').textContent = await ack.json()};
$('#archive').onclick = async () => {await fetch('/archive',{method:'POST'}); await refresh()};
$('#csv').onclick = async () => {
 const response = await fetch('/export');
 if(response.ok){
   const link = document.createElement('a'); link.download = 'projects.csv';
   link.href = URL.createObjectURL(await response.blob()); link.click();
 }
 $('output').textContent = response.status === 403 ? 'Denied' : 'Exported';
};
</script>`;

function dispatch({ method, path, cookie }) {
  const json = (value, headers = {}) => [200, { 'content-type': 'application/json', ...headers }, JSON.stringify(value)];
  if (path === '/') return [200, { 'content-type': 'text/html' }, html];
  if (method === 'POST' && /^\/login\/(Owner|Member|Other)$/.test(path)) {
    const role = path.slice(7);
    const team = role === 'Other' ? 'other' : 'main';
    const key = randomUUID();
    sessions.set(key, { role, team, cachedPlan: teams[team].plan });
    return json(true, { 'set-cookie': `sid=${key}; HttpOnly; Path=/; SameSite=Strict` });
  }
  const session = sessions.get(cookie?.match(/sid=([\w-]+)/)?.[1]);
  if (!session) return [401, {}, 'Sign in'];
  const team = teams[session.team];
  if (path === '/state') return json({ role: session.role, plan: team.plan, projects: team.projects.filter(p => !p.archived) });
  if (path === '/export') return canExport(session, team)
    ? [200, { 'content-type': 'text/csv' }, 'id,text\n' + team.projects.map(p => `${p.id},${p.text}`).join('\n')]
    : [403, {}, 'Denied'];
  if (session.role === 'Owner') {
    if (path === '/downgrade' && method === 'POST') {
      team.plan = session.cachedPlan = 'Free';
      mailbox.push({ workspace: session.team, plan: team.plan });
      return json(team.plan);
    }
    if (path === '/mailbox') return json(mailbox);
    if (path === '/archive' && method === 'POST') team.projects[0].archived = true;
    if (path === '/archive') return json(team.projects.filter(p => p.archived));
    if (path === '/search') return json(team.projects.filter(p => !p.archived));
  }
  return [404, {}, 'Not found'];
}

// The Docker worker has no network interface to the host. Use one RPC per line.
if (process.argv.includes('--stdio')) {
  for await (const line of createInterface({ input: process.stdin })) console.log(JSON.stringify(dispatch(JSON.parse(line))));
} else {
  createServer((req, res) => {
    const [code, headers, body] = dispatch({ method: req.method, path: req.url, cookie: req.headers.cookie });
    res.writeHead(code, headers).end(body);
  }).listen(3000);
}
