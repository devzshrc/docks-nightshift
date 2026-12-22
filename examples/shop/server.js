import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {search} from './search.js';

const FILES = {'/': ['index.html', 'text/html'], '/catalog.js': ['catalog.js', 'text/javascript'], '/cart.js': ['cart.js', 'text/javascript'],
  '/checkout.js': ['checkout.js', 'text/javascript'], '/search.js': ['search.js', 'text/javascript']};

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/search') {
    res.writeHead(200, {'content-type': 'application/json'}).end(JSON.stringify(search(url.searchParams.get('q') ?? '')));
    return;
  }
  const file = FILES[url.pathname];
  if (!file) return res.writeHead(404).end('Not found');
  res.writeHead(200, {'content-type': file[1]}).end(readFileSync(new URL(file[0], import.meta.url)));
}).listen(Number(process.env.PORT ?? 3000), '127.0.0.1');
