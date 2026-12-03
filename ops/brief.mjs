import {records, sources, latest} from '../src/content.mts';

export function buildBrief(db,ticket) {
  const row=db.prepare('SELECT rowid AS ticket,* FROM leads WHERE rowid=?').get(ticket);
  if (!row) throw Error('Unknown ticket');
  const item=JSON.parse(row.payload);
  const prior=db.prepare('SELECT payload FROM leads WHERE source=? AND id=? AND version=?').get(row.source,row.id,row.version-1);
  const old=prior && JSON.parse(prior.payload);
  const changes=old ? Object.keys(item).filter(k=>old[k]!==item[k]).map(k=>({field:k,previous:old[k],current:item[k]})) : [];
  const sourceIds=new Set(sources.filter(s=>s.url===item.url).map(s=>s.id));
  const linkedClaims=records.flatMap(r=>latest(r).claims.filter(c=>c.evidence.some(e=>sourceIds.has(e.source))).map(c=>({record:r.slug,claim:c.id})));
  return {ticket,source:row.source,sourceId:row.id,version:row.version,observed:row.seen,
    assessment:'Unverified lead',item,changes,linkedClaims,
    review:[item.review,'Trace independent reports to their original sources.','Record contradictory evidence, publication rights and unresolved questions.']};
}

// Local inference receives only identifiers, numeric facts and field names.
// Editors open the original source separately and retain the publication decision.
export async function suggestChecks(brief,model) {
  if (!model) throw Error('Set NEWSDESK_MODEL to an installed Ollama model name');
  const facts={source:brief.source,id:brief.sourceId,date:brief.item.date,version:brief.version,
    changedFields:brief.changes.map(c=>c.field),linkedClaimCount:brief.linkedClaims.length};
  const res=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',
    headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(60000),
    body:JSON.stringify({model,stream:false,format:'json',options:{temperature:0,num_predict:320},
      system:'Suggest up to three specific verification questions for an editor. Use only the metadata. Return JSON with a questions array of strings. Never invent sources, answer the questions or assess truth.',
      prompt:JSON.stringify(facts)})});
  if (!res.ok) throw Error('Local inference returned HTTP '+res.status);
  const data=JSON.parse((await res.json()).response);
  if(!Array.isArray(data.questions)||data.questions.length<1||data.questions.length>3||
     data.questions.some(q=>typeof q!=='string'||q.length>400||!q.trim())) throw Error('Invalid model response');
  return data.questions;
}
