import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { docker } from './safe.js';

export const hash = data => createHash('sha256').update(data).digest('hex');
export const bundle = (server, policy) => server.replace("import { canExport } from './current.js';", () => policy);
export function container(image, source) {
  return spawn(docker, ['run', '--pull=never', '--rm', '-i', '--network=none', '--read-only',
    '--cap-drop=ALL', '--security-opt=no-new-privileges', '--user=1000:1000', '--pids-limit=32',
    '--memory=128m', '--cpus=1', '--log-driver=none', image, 'node', '--input-type=module',
    '-e', source, '--', 'sample', '--stdio'], { timeout: 60000, stdio: ['pipe','pipe','ignore'] });
}

export async function trial(child, dir, archive = false) {
  const pending = [];
  const fail = () => { for (const res of pending.splice(0)) res.destroy(); };
  child.on('error', fail).on('exit', fail);
  child.stdin.on('error', fail);
  createInterface({input: child.stdout}).on('line', line => {
    const res = pending.shift();
    try {
      const [code, headers, body] = JSON.parse(line);
      res.writeHead(code, { ...headers, 'cache-control': 'no-store' }).end(body);
    } catch { res?.destroy(); }
  });
  const server = createServer((req, res) => {
    if (req.headers.host !== server.address()?.address + ':' + server.address()?.port || child.stdin.destroyed) return res.destroy();
    pending.push(res);
    child.stdin.write(JSON.stringify({method:req.method, path:req.url, cookie:req.headers.cookie}) + '\n');
  });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({timeout:10000});
    const results = {};
    async function login(role) {
      const page = await browser.newPage({acceptDownloads:true});
      page.setDefaultTimeout(5000);
      await page.route('**/*', route => new URL(route.request().url()).origin === url ? route.continue() : route.abort());
      await page.goto(url);
      await page.getByRole('button',{name:role,exact:true}).click();
      await page.locator('h2').waitFor();
      const state = await api(page, '/state');
      if (state.role !== role) throw Error('Login');
      return page;
    }
    async function api(page, path) {
      return (await page.request.get(url+path, {failOnStatusCode:true,timeout:5000})).json();
    }
    async function record(id, pass, observed, page) {
      await page.screenshot({path:`${dir}/${id}.png`});
      results[id] = {status:pass?'Pass':'Fail', observed};
    }
    async function csv(page,id,allowed) {
      const downloads = [];
      const listener = d => downloads.push(d);
      page.on('download',listener);
      const [reply] = await Promise.all([page.waitForResponse(url+'/export'),page.getByText('Export CSV').click()]);
      if (![200,403].includes(reply.status())) throw Error('Export unavailable');
      await page.locator('output').waitFor();
      if (reply.ok() && !downloads.length) await page.waitForEvent('download');
      await page.screenshot({path:`${dir}/${id}.png`});
      page.off('download',listener);
      const files = [];
      for (const download of downloads) {
        const bytes = readFileSync(await download.path());
        files.push({name:download.suggestedFilename(),bytes:bytes.length,sha256:hash(bytes)});
      }
      const ok = allowed ? reply.ok() && files.length === 1 && files[0].sha256 === hash(id==='unrelated' ? 'id,text\n2,Lighthouse' : 'id,text\n7,Harbor map\n9,Night roster') : reply.status() === 403 && !files.length;
      results[id] = {status:ok?'Pass':'Fail',observed:{http:reply.status(),downloads:files}};
      return ok;
    }
    const owner = await login('Owner');
    if ((await api(owner,'/state')).plan !== 'Pro') throw Error('Fixture');
    if (archive) {
      if (!(await api(owner,'/search')).some(p=>p.id===7)) throw Error('Fixture');
      await Promise.all([owner.waitForResponse(url+'/archive'),owner.getByText('Archive 7').click()]);
      const active = await api(owner,'/search'), saved = await api(owner,'/archive');
      await record('archive', !active.some(p=>p.id===7) && saved.some(p=>p.id===7), {active,saved},owner);
      return results;
    }
    const member = await login('Member');
    const projects = JSON.stringify([{id:7,text:'Harbor map'},{id:9,text:'Night roster'}]);
    if (await member.locator('pre').textContent() !== projects) throw Error('Fixture');
    const positive = await csv(member,'pro',true);
    const [ack] = await Promise.all([owner.waitForResponse(url+'/downgrade'),owner.getByText('Downgrade').click()]);
    if (!ack.ok()) throw Error('Downgrade unavailable');
    if (positive) await csv(member,'existing-member',false);
    const state = await api(owner,'/state');
    await owner.locator('h2').filter({hasText:'Free'}).waitFor(); const label = await owner.locator('h2').textContent();
    await record('label',label==='Free' && state.plan==='Free',{label,plan:state.plan},owner);
    if (positive) await csv(owner,'owner',false);
    const fresh = await login('Member');
    if (positive) await csv(fresh,'fresh',false);
    const saved = await api(fresh,'/state');
    await record('projects',JSON.stringify(saved.projects)===projects && await fresh.locator('pre').textContent()===projects,saved.projects,fresh);
    await csv(await login('Other'),'unrelated',true);
    return results;
  } finally {
    child.stdin.end(); server.close(); server.closeAllConnections(); await browser?.close();
  }
}
