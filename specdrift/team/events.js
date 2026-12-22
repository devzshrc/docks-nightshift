// Incoming events: JSON lines, one object per line, # comments and blank lines skipped.
// Event text is untrusted data. It is clipped and stripped of control characters here, quoted as JSON data in prompts, and escaped in the dashboard.
import {readFileSync} from 'node:fs';
import {digest,scrub} from '../contract.js';

export const TYPES = ['alert','report','push'];
export const SEVERITIES = ['critical','high','medium','low'];
export const CATEGORIES = ['data_loss','checkout','security','performance','layout','other'];
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const clean = (value,max) => String(value ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,' ').slice(0,max);

function normalize(raw) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) throw Error('Expected a JSON object');
  if (typeof raw.id!=='string' || !ID.test(raw.id)) throw Error('Invalid id (letters, digits, - and _, up to 40)');
  if (!TYPES.includes(raw.type)) throw Error(`type must be one of ${TYPES.join(', ')}`);
  if (typeof raw.text!=='string' || !raw.text.trim()) throw Error('Missing text');
  const severity = raw.severity===undefined ? 'medium' : raw.severity;
  if (!SEVERITIES.includes(severity)) throw Error(`severity must be one of ${SEVERITIES.join(', ')}`);
  const users = raw.affectedUsers===undefined ? 0 : raw.affectedUsers;
  if (!Number.isInteger(users) || users<0 || users>1e9) throw Error('affectedUsers must be a whole number, 0 or more');
  if (raw.category!==undefined && !CATEGORIES.includes(raw.category)) throw Error(`category must be one of ${CATEGORIES.join(', ')}`);
  const files = raw.files===undefined ? [] : raw.files;
  if (!Array.isArray(files) || files.length>50 || files.some(f=>typeof f!=='string' || !f || f.length>200 || f.startsWith('/') || f.split('/').includes('..'))) throw Error('files must be up to 50 relative paths');
  return {id:raw.id,type:raw.type,mock:raw.mock===true,time:clean(raw.time,40),severity,affectedUsers:users,category:raw.category ?? '',
    source:clean(raw.source,80),text:scrub(clean(raw.text,2000)).trim(),files:files.map(f=>clean(f,200))};
}

/** Returns {events,rejected}. A bad line is rejected and reported, never fatal; duplicate ids keep the first. */
export function readEvents(path) {
  const events = [], rejected = [], seen = new Set();
  readFileSync(path,'utf8').split(/\r?\n/).forEach((raw,i)=>{
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    try {
      const event = normalize(JSON.parse(line));
      if (seen.has(event.id)) throw Error('Duplicate id');
      seen.add(event.id); events.push(event);
    } catch (error) {rejected.push({line:i+1,id:digest(line).slice(0,12),error:scrub(error.message).slice(0,200)});}
  });
  return {events,rejected};
}
