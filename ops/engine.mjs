import {catalog} from './catalog.mjs';
import {parseSyndication} from './syndication.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

export const feeds = [
  {
    id: 'federal-register', name: 'Federal Register · Israel search',
    url: 'https://www.federalregister.gov/api/v1/documents.json?conditions%5Bterm%5D=Israel&order=newest&per_page=25',
    parse(data) {
      if (!Array.isArray(data.results) || data.results.length > 25) throw Error('Invalid document list');
      return data.results.map(row => {
        if (!/^[A-Za-z0-9-]{1,40}$/.test(row.document_number || '') ||
            typeof row.title !== 'string' || !row.title.trim() || row.title.length > 2000 ||
            !/^\d{4}-\d\d-\d\d$/.test(row.publication_date) ||
            !/^https:\/\/www\.federalregister\.gov\/documents\//.test(row.html_url)) throw Error('Invalid document metadata');
        return {id:row.document_number, label:row.title, date:row.publication_date, url:row.html_url,
          review:'Locate the official PDF. Check which body issued it, effective dates and whether the document actually concerns Israel.'};
      });
    },
  },
  {
    id:'usgs', name:'USGS · significant earthquakes, past week',
    url:'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson',
    parse(data) {
      if (data.type !== 'FeatureCollection' || !Array.isArray(data.features) || data.features.length > 500 ||
          data.metadata?.count !== data.features.length) throw Error('Invalid earthquake feed');
      if (Math.abs(Date.now() - data.metadata.generated) > 6*3600000 || !Number.isFinite(data.metadata.generated)) throw Error('Stale earthquake feed');
      return data.features.map(({id, properties:p}) => {
        if (!/^[a-z0-9_-]{1,50}$/i.test(id || '') || !Number.isFinite(p.mag) || !Number.isFinite(p.time) ||
            !Number.isFinite(p.updated) || !/^https:\/\/earthquake\.usgs\.gov\/earthquakes\/eventpage\//.test(p.url)) throw Error('Invalid earthquake metadata');
        return {id, label:'Magnitude '+p.mag+' · '+id, date:new Date(p.time).toISOString(),
          url:p.url, updated:new Date(p.updated).toISOString(),
          review:'Check the latest magnitude and origin time against an independent seismic network. Assess regional relevance.'};
      });
    },
  },
  ...catalog.filter(source=>source.enabled !== false).map(source=>({...source,format:'xml',parse:parseSyndication})),
];

export function openDesk(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS runs (
      seq INTEGER PRIMARY KEY, source TEXT, at TEXT, ok INTEGER, changes INTEGER, detail TEXT
    );
    CREATE TABLE IF NOT EXISTS leads (
      source TEXT, id TEXT, version INTEGER, hash TEXT, seen TEXT, payload TEXT,
      state TEXT DEFAULT 'pending' CHECK(state IN ('pending','dismissed','investigate')),
      decision TEXT, decided_at TEXT, PRIMARY KEY(source,id,version)
    );`);
  return db;
}

export async function readFeed(feed) {
  const response = await fetch(feed.url, {redirect:'error', signal:AbortSignal.timeout(20000),
    headers:{Accept:feed.format==='xml' ? 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' : 'application/json', 'User-Agent':'The-Evidence/0.1 editorial source monitor'}});
  if (!response.ok) throw Error('HTTP '+response.status);
  const parts = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 2000000) throw Error('Response exceeds size limit');
    parts.push(chunk);
  }
  const bytes=Buffer.concat(parts);
  if(feed.format==='xml') {
    const encoding=bytes.subarray(0,200).toString('ascii').match(/<\?xml[^>]*encoding=["']([^"']+)/i)?.[1] || 'utf-8';
    return feed.parse(new TextDecoder(encoding).decode(bytes));
  }
  return feed.parse(JSON.parse(bytes.toString('utf8')));
}

export async function poll(db, feed, read = readFeed) {
  const at = new Date().toISOString();
  const log = db.prepare('INSERT INTO runs(source,at,ok,changes,detail) VALUES(?,?,?,?,?)');
  try {
    const rows = await read(feed);
    let changes = 0;
    db.exec('BEGIN IMMEDIATE');
    try {
      const last = db.prepare('SELECT version,hash FROM leads WHERE source=? AND id=? ORDER BY version DESC LIMIT 1');
      const add = db.prepare('INSERT INTO leads(source,id,version,hash,seen,payload) VALUES(?,?,?,?,?,?)');
      for (const row of rows) {
        const payload = JSON.stringify(row);
        const hash = createHash('sha256').update(payload).digest('hex');
        const prior = last.get(feed.id,row.id);
        if (prior?.hash === hash) continue;
        add.run(feed.id,row.id,(prior?.version ?? 0)+1,hash,at,payload);
        changes++;
      }
      log.run(feed.id,at,1,changes,rows.length+' source items examined');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return {source:feed.id,ok:true,changes};
  } catch (err) {
    const detail = String(err.message).slice(0,240);
    log.run(feed.id,at,0,0,detail);
    return {source:feed.id,ok:false,detail};
  }
}
