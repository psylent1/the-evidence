import {buildBrief,suggestChecks} from './brief.mjs';
import {copyFileSync,mkdirSync, writeFileSync, renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {feeds, openDesk, poll} from './engine.mjs';

const dir = fileURLToPath(new URL('../.newsdesk/',import.meta.url));
mkdirSync(dir,{recursive:true});
const db = openDesk(join(dir,'desk.sqlite'));
const [cmd = 'status', ...args] = process.argv.slice(2);
const pending = () => db.prepare(`SELECT rowid AS ticket,source,id,version,seen,payload FROM leads l
  WHERE state='pending' AND version=(SELECT max(version) FROM leads WHERE source=l.source AND id=l.id)
  ORDER BY seen DESC,rowid DESC`).all();
const health = () => feeds.map(feed => {
  const last = db.prepare('SELECT at,ok,detail FROM runs WHERE source=? ORDER BY seq DESC LIMIT 1').get(feed.id);
  const good = db.prepare('SELECT at FROM runs WHERE source=? AND ok=1 ORDER BY seq DESC LIMIT 1').get(feed.id);
  return {source:feed.name, lastAttempt:last?.at, lastSuccess:good?.at,
    status:!last ? 'awaiting first check' : !last.ok ? 'failed' : Date.now()-Date.parse(good.at)>2*3600000 ? 'stale' : 'healthy',
    detail:last?.detail};
});
const escape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render() {
  const list = pending().map(l=>({...l,item:JSON.parse(l.payload)}));
  const key = title=>title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const families={ynetnews:'ynet','bbc-ar':'bbc','france24-ar':'france24',rfi:'france24','aljazeera-ar':'aljazeera'};
  const coverage=new Map();
  for(const row of db.prepare('SELECT source,payload,max(version) FROM leads GROUP BY source,id').all()) {
    const item=JSON.parse(row.payload);
    const headline=key(item.label);
    if(!coverage.has(headline)) coverage.set(headline,[]);
    coverage.get(headline).push({publisher:families[row.source] || row.source,date:item.date});
  }
  copyFileSync(new URL('../public/feed.js',import.meta.url),join(dir,'feed.js'));
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="300"><title>Editorial desk</title><style>body{max-width:62rem;margin:3rem auto;padding:0 1rem;background:#faf8f1;color:#242427;font:1rem/1.6 system-ui}h1,h2,h3{font-family:Georgia,serif}article{border-top:1px solid #aaa;padding:.5rem 0}small{color:#585858}a{color:#863818}</style><h1>Editorial desk</h1><p>Private working queue · snapshot ${escape(new Date().toISOString())}. Hourly checks are overdue if this timestamp is more than two hours old.</p>
    <details><summary>Source health</summary>${health().map(h=>`<article><strong>${escape(h.source)} · ${escape(h.status)}</strong><br>Last successful check: ${escape(h.lastSuccess || 'none')}<br>${escape(h.detail)}</article>`).join('')}
    </details><section data-feed="desk" data-empty="No pending leads."><label>Story feed <select disabled><option value="new">New</option><option value="popular">Popular</option><option value="interests">My interests</option></select></label> <label hidden>Topics, places or keywords <input maxlength="300" placeholder="Comma-separated interests"></label><p role="status"></p><h2>Awaiting review · ${list.length}</h2><div data-items>${list.map(l=>{const p=l.item;const source=feeds.find(f=>f.id===l.source);return `<article data-search="${escape([p.label,source?.name,source?.region,source?.language].join(" "))}" data-date="${escape(p.date)}" data-coverage="${escape(JSON.stringify(coverage.get(key(p.label))||[]))}"><small>Ticket ${l.ticket} · ${escape(l.source)} · v${l.version} · ${escape(p.date)}</small><h3><a href="${escape(p.url)}" rel="noreferrer">${escape(p.label)}</a></h3><p>${escape(p.review)}</p></article>`}).join('')}</div></section><script src="feed.js" defer></script></html>`;
  const temp = join(dir,'desk-'+process.pid+'.tmp');
  writeFileSync(temp,html);
  renameSync(temp,join(dir,'index.html'));
}
try {
  if (cmd === 'poll') {
    // Bounded batches keep network and database usage predictable at scale.
    for (let i=0; i<feeds.length; i+=6) {
      const results=await Promise.all(feeds.slice(i,i+6).map(source=>poll(db,source)));
      for(const result of results) {
        console.log(result);
        if(!result.ok) process.exitCode=1;
      }
    }
  } else if (cmd === 'brief' || cmd === 'brief-ai') {
    const ticket=Number(args[0]);
    if (!Number.isSafeInteger(ticket) || ticket<1) throw Error('Provide a ticket number');
    const brief=buildBrief(db,ticket);
    if(cmd==='brief-ai') brief.aiSuggestedQuestions=await suggestChecks(brief,process.env.NEWSDESK_MODEL);
    console.log(JSON.stringify(brief,null,2));
  } else if (cmd === 'review') {
    const [ticket,state,...words] = args;
    const note = words.join(' ').trim();
    if (!['dismissed','investigate'].includes(state) || !note || note.length>2000) throw Error('Use review TICKET dismissed|investigate REASON');
    const result = db.prepare(`UPDATE leads SET state=?,decision=?,decided_at=datetime('now') WHERE rowid=? AND state='pending' AND version=(SELECT max(newer.version) FROM leads newer WHERE newer.source=leads.source AND newer.id=leads.id)`).run(state,note,Number(ticket));
    if (!result.changes) throw Error('Ticket is missing, superseded or already reviewed');
  } else if (cmd === 'history') {
    console.table(db.prepare('SELECT rowid AS ticket,source,id,version,state,decision,decided_at FROM leads ORDER BY rowid DESC LIMIT 100').all());
  } else if (cmd !== 'status') throw Error('Expected poll, status, review or history');
  render();
  console.table(health());
  console.log(pending().length+' pending. Desk: '+join(dir,'index.html'));
} finally { db.close(); }
