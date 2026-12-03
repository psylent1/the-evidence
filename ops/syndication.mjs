import sax from 'sax';
import {createHash} from 'node:crypto';

// Read entry-level metadata only. Descriptions, enclosures and article bodies are discarded.
export function parseSyndication(xml) {
  if (/<!DOCTYPE/i.test(xml)) throw Error('Unsupported document declaration');
  const parser=sax.parser(true,{lowercase:false});
  const stack=[];
  const rows=new Map();
  let item, depth=0, field, value='', recognized=false;
  parser.onopentag=tag=>{
    const name=tag.name.toLowerCase();
    stack.push(name);
    if(stack.length===1) recognized=['rss','feed','rdf:rdf'].includes(name);
    if (!item && ['item','entry'].includes(name)) {item={};depth=stack.length;return}
    if (!item || stack.length!==depth+1) return;
    field=name;value='';
    if(name==='link' && tag.attributes.href && (!tag.attributes.rel || tag.attributes.rel==='alternate')) item.link=tag.attributes.href;
  };
  parser.ontext=parser.oncdata=text=>{if(item && ['title','link','pubdate','published','updated','dc:date'].includes(field)) value=(value+text).slice(0,4000)};
  parser.onclosetag=()=>{
    if(item && stack.length===depth+1 && field) {
      if(value.trim()) item[field]=value.trim();
      field=undefined;
    }
    if(item && stack.length===depth) {
      const date=Date.parse(item.updated || item.pubdate || item.published || item['dc:date']);
      try {
        const url=new URL(item.link);
        if(['https:','http:'].includes(url.protocol) && !url.username && !url.password && item.title && Number.isFinite(date)) {
          url.hash='';
          const id=createHash('sha256').update(url.href).digest('hex');
          rows.set(id,{id,label:item.title,date:new Date(date).toISOString(),url:url.href,
            review:'Trace this item to its original reporting or document. Identify wire credits, shared ownership and independent evidence before assessing the claim.'});
        }
      }catch{/* Ignore entries without an absolute article link. */}
      item=undefined;
    }
    stack.pop();
  };
  parser.write(xml).close();
  if(!recognized || !rows.size) throw Error('No usable dated feed entries');
  const sorted=[...rows.values()].sort((a,b)=>b.date.localeCompare(a.date));
  if(Date.now()-Date.parse(sorted[0].date)>30*86400000) throw Error('Latest entry older than 30 days');
  return sorted.slice(0,60);
}
