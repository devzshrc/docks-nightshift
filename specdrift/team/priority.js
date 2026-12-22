// Plain-code priority: no model decides the order. Sort keys, in order:
//   1. impact tier  - data loss and checkout failures (0), everything else (1), layout issues (2)
//   2. severity     - critical, high, medium, low
//   3. affected users, most first
//   4. event time, then id, so the order is stable
// The impact comes from the event's `category` field when it has one, else from keywords in its text.
// Text is untrusted, so keywords can only ever move an event within this fixed order; they never trigger an action.
const SEVERITY = {critical:0,high:1,medium:2,low:3};
const TIER = {data_loss:0,checkout:0,security:1,performance:1,other:1,layout:2};

const KEYWORDS = [
  ['data_loss',/\b(?:data loss|lost (?:orders?|data|rows)|(?:rows?|orders?|data|records?) (?:are |is |were )?(?:missing|lost|deleted|dropped|orphaned)|corrupt(?:ed|ion)?)\b/i],
  ['checkout',/\b(?:checkout|check out|payment|charged|order total)\b.{0,60}\b(?:fail\w*|error\w*|wrong|mismatch\w*|declin\w*|stuck|twice|more than|overcharg\w*)\b/i],
  ['layout',/\b(?:layout|button|narrow|mobile|phone|screen|overlap\w*|hidden|cut off|misaligned)\b/i],
  ['performance',/\b(?:slow|latency|timeout|timed out|lag\w*)\b/i]
];

/** {category, tier} for one event. */
export function classify(event) {
  let category = event.category;
  if (!(category in TIER)) category = KEYWORDS.find(([,pattern])=>pattern.test(event.text))?.[0] ?? 'other';
  return {category,tier:TIER[category]};
}

/** Returns the events best-first, each with `priority:{rank,category,tier}`. Does not change the input. */
export function rank(events) {
  const rows = events.map(event=>({event,...classify(event)}));
  rows.sort((a,b)=>a.tier-b.tier || SEVERITY[a.event.severity]-SEVERITY[b.event.severity] || b.event.affectedUsers-a.event.affectedUsers ||
    (a.event.time<b.event.time ? -1 : a.event.time>b.event.time ? 1 : 0) || (a.event.id<b.event.id ? -1 : 1));
  return rows.map(({event,category,tier},i)=>({...event,priority:{rank:i+1,category,tier}}));
}
