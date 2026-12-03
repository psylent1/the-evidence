for (const feed of document.querySelectorAll('[data-feed]')) {
  const mode=feed.querySelector('select');
  const field=feed.querySelector('input');
  const list=feed.querySelector('[data-items]');
  const rows=[...list.children];
  const store='evidence.interests.'+feed.dataset.feed;
  try {field.value=localStorage.getItem(store)||''} catch {}
  function render() {
    field.parentElement.hidden=mode.value!=='interests';
    const terms=field.value.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
    const now=Date.now();
    const counts=new Map(rows.map(row=>{
      const recent=JSON.parse(row.dataset.coverage||'[]').filter(entry=>{
        const age=now-Date.parse(entry.date);
        return age>=0 && age<=7*86400000;
      });
      return [row,new Set(recent.map(entry=>entry.publisher)).size];
    }));
    const popular=mode.value==='popular';
    const sorted=[...rows].sort((a,b)=>(popular && counts.get(b)-counts.get(a)) || Date.parse(b.dataset.date)-Date.parse(a.dataset.date));
    let visible=0;
    for(const row of sorted) {
      row.hidden=(popular && counts.get(row)<2) || (mode.value==='interests' && !terms.some(t=>row.dataset.search.toLowerCase().includes(t)));
      if(!row.hidden) visible++;
    }
    list.replaceChildren(...sorted);
    feed.querySelector('[role=status]').textContent=!rows.length ? feed.dataset.empty :
      mode.value==='interests' && !terms.length ? 'Enter a place, topic or keyword.' :
      popular ? visible+' results · ranked by distinct publishers carrying the story in the past seven days.' :
      visible+' results · newest first.';
  }
  mode.disabled=false;
  mode.addEventListener('change',render);
  field.addEventListener('input',()=>{try{localStorage.setItem(store,field.value)}catch{} render()});
  render();
}
