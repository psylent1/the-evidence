import test from 'node:test';
import assert from 'node:assert/strict';
import {openDesk,poll,feeds} from '../ops/engine.mjs';

test('unchanged items deduplicate, changes create new tickets, outages preserve previous records',async()=>{
  const db=openDesk(':memory:');
  const source={id:'fixture'};
  try {
    const read=async()=>[{id:'example',label:'First'}];
    assert.equal((await poll(db,source,read)).changes,1);
    assert.equal((await poll(db,source,read)).changes,0);
    assert.equal((await poll(db,source,async()=>[{id:'example',label:'Changed'}])).changes,1);
    assert.equal((await poll(db,source,async()=>{throw Error('offline')})).ok,false);
    assert.equal(db.prepare('SELECT count(*) n FROM leads').get().n,2);
    assert.equal(db.prepare('SELECT count(*) n FROM runs WHERE ok=0').get().n,1);
  } finally {db.close()}
});
test('feed adapters reject invalid collections and stale seismic data',()=>{
  for(const feed of feeds) assert.throws(()=>feed.parse({}));
  assert.throws(()=>feeds[1].parse({type:'FeatureCollection',metadata:{count:0,generated:0},features:[]}),/Stale/);
});

test('RSS copies retain only entry metadata; Atom alternate links resolve', async()=>{
  const {parseSyndication}=await import('../ops/syndication.mjs');
  const now=new Date().toISOString();
  const rss='<rss><channel><item><title>A &amp; B</title><link>https://example.org/a</link><pubDate>'+now+'</pubDate><description>Private body</description></item></channel></rss>';
  const [row]=parseSyndication(rss);
  assert.equal(row.label,'A & B');
  assert.ok(!JSON.stringify(row).includes('Private body'));
  const atom='<feed><entry><title>A</title><link href="https://example.org/a"/><updated>'+now+'</updated></entry></feed>';
  assert.equal(parseSyndication(atom)[0].id,row.id);
});
