// HTML for the explore column and the contextual panel
const Panels=(()=>{
 const {airports,zones,dates,days,weekly,mostDays,routes,out,inn,links,hubs,collections,tz,airline,totals,period}=Atlas;
 const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const often=n=>n>=days?`${+(n/days).toFixed(1)} a day`:`${+(n*7/days).toFixed(1)} a week`;
 const onDays=n=>n===days?'daily':`${n} of ${days} days`;
 const city=c=>esc(airports[c].city);
 const SORTS=[['curated','As curated'],['jump','Clock jumps most'],['saved','Clock gains back most'],['small','Smallest clock difference'],['short','Shortest flight'],['long','Longest flight'],['busy','Most frequent']];
 const order={jump:e=>e.service.elapsed-e.service.clock,saved:e=>e.service.clock-e.service.elapsed,small:e=>Math.abs(e.service.clock),
  short:e=>e.service.elapsed,long:e=>-e.service.elapsed,busy:e=>-e.route.n};
 const sorted=(list,sort)=>order[sort]?[...list].sort((a,b)=>order[sort](a)-order[sort](b)):list;

 const toggles=(name,options,value)=>`<div class="toggles" role="group">${options.map(([v,t])=>`<button data-set="${name}" data-value="${v}" aria-pressed="${String(v)===String(value)}">${t}</button>`).join('')}</div>`;
 const sorter=(value,first)=>`<label><span class="label">Sort </span><select data-select="sort">${SORTS.map(([v,t])=>`<option value="${v}"${v===value?' selected':''}>${v==='curated'&&first?first:t}</option>`).join('')}</select></label>`;
 function entry(e,state,focus){
  const r=e.route,s=e.service,other=focus&&(r.from===focus?r.to:r.from);
  return `<button class="entry" data-route="${r.key}" data-service="${r.services.indexOf(s)}" aria-current="${state.route?.key===r.key}">
  <span><span class="od">${r.from} → ${r.to}</span><span class="sub">${focus?`${r.from===focus?'To':'From'} ${city(other)} · ${often(r.n)}`:`${city(r.from)} to ${city(r.to)}`}</span><span class="sub timing">${esc(s.flight)} · ${Time.clock12(Time.hhmm(s.dep)*6e4)} → ${Time.clock12(Time.hhmm(s.arr)*6e4)}${s.dayShift?` (${s.dayShift>0?'+':'−'}${Math.abs(s.dayShift)} day)`:''}${focus?'':` · seen ${onDays(e.operated)}`}</span></span>
  <span class="fig"><b class="${s.clock<0?'neg':''}">${Time.signed(s.clock)}</b><span class="unit">on the clock</span><span>${Time.span(s.elapsed)} flying</span></span></button>`;
 }

 // Entries for the airport view, honouring its filters
 function airportEntries(state){
  const f=state.filters,code=state.airport;
  const list=[...(f.dir!=='to'?out[code]||[]:[]),...(f.dir!=='from'?inn[code]||[]:[])]
   .filter(r=>r.days>=f.min&&(f.type==='all'||r.cheap))
   .map(r=>({route:r,service:f.type==='cheap'?d3.greatest(r.services.filter(s=>s.cat!=='other'),s=>s.dates.length):r.main,operated:r.days}));
  return sorted(list.sort((a,b)=>b.route.n-a.route.n),state.sort);
 }
 function collectionEntries(state){
  const c=collections.find(c=>c.id===state.collection);
  let list=c.items;
  if(c.id==='all'&&state.cat!=='any')list=list.filter(e=>e.route.services.some(s=>s.cat===state.cat));
  if(state.zone)list=list.filter(e=>airports[e.route.from].zone===state.zone||airports[e.route.to].zone===state.zone);
  return sorted(list,state.sort);
 }

 function browse(state){
  if(state.airport){
   const list=airportEntries(state),f=state.filters,places=new Set(list.map(e=>e.route.from===state.airport?e.route.to:e.route.from)).size;
   return `<div class="intro"><button class="link" data-act="home">← All discoveries</button><button class="link phone" data-act="details">${state.airport} details →</button><h2>${city(state.airport)}’s connections</h2><p>${places} airports with these filters.</p></div>
   <div class="tools${state.showFilters?' expanded':''}"><button class="filterbtn" data-act="filters" aria-expanded="${!!state.showFilters}">Filters ${state.showFilters?'▴':'▾'}</button>${toggles('dir',[['both','To and from'],['from','Departing'],['to','Arriving']],f.dir)}${toggles('min',[[weekly,'Weekly or more'],[mostDays,'Most days'],[1,'Every route']],f.min)}${toggles('type',[['all','All flights'],['cheap','Clock-cheap only']],f.type)}${sorter(state.sort,'Busiest first')}</div>
   <div class="scroll" id="list">${rows(list,state,state.airport)}</div>`;
  }
  const c=collections.find(c=>c.id===state.collection),zone=state.zone?` · touching ${zones[state.zone][0]} time`:'';
  const contents=`<nav class="contents" aria-label="Discoveries">${collections.map(x=>`<button class="chapter" data-collection="${x.id}" aria-pressed="${x.id===c.id}"><span>${x.title}</span><small>${x.id==='hubs'?totals.airports:x.items.length}</small></button>`).join('')}</nav>`;
  const menu=`<label class="menu"><span class="label">Discover</span><select data-select="collection">${collections.map(x=>`<option value="${x.id}"${x.id===c.id?' selected':''}>${x.title} (${x.id==='hubs'?totals.airports:x.items.length})</option>`).join('')}</select></label>`;
  if(c.id==='hubs')return `${menu}${contents}<div class="intro"><h2>${c.title}</h2><p>${c.deck}</p></div><div class="tools"></div><div class="scroll" id="list">${hubs.slice(0,40).filter(h=>!state.zone||airports[h].zone===state.zone).map(h=>
   `<button class="entry" data-airport="${h}"><span><span class="od">${h} · ${city(h)}</span><span class="sub">${esc(airports[h].name)}</span></span><span class="fig"><b>${links[h].size}</b><span>airports linked</span></span></button>`).join('')||'<p class="empty">None of the top 40 airports is in this zone.</p>'}</div>`;
  const list=collectionEntries(state);
  return `${menu}${contents}<div class="intro"><h2>${c.title}</h2><p>${c.deck}${zone}</p></div>
  <div class="tools">${c.id==='all'?toggles('cat',[['any','All'],['past','Arrive earlier'],['zone','Over 1 h, clock ≤ 1 h'],['short','1 h or less']],state.cat):''}${sorter(state.sort)}</div>
  <div class="scroll" id="list">${rows(list,state)}</div>`;
 }
 function rows(list,state,focus){
  if(!list.length)return `<p class="empty">Nothing matches. ${state.zone?'<button class="link" data-act="zone">Show every time zone</button>':'Try a wider filter.'}</p>`;
  return list.slice(0,state.limit).map(e=>entry(e,state,focus)).join('')+(list.length>state.limit?`<div class="more"><button class="link" data-act="more">Show more (${list.length-state.limit} left)</button></div>`:'');
 }

 // ── Route: the clock comparison ──
 function face(ms){
  const d=new Date(ms),h=d.getUTCHours(),m=d.getUTCMinutes(),night=h<6||h>=18;
  const hand=(angle,len,width)=>`<line class="hand" x1="0" y1="0" x2="${(Math.sin(angle)*len).toFixed(1)}" y2="${(-Math.cos(angle)*len).toFixed(1)}" stroke-width="${width}"/>`;
  return `<svg viewBox="-44 -44 88 88" class="${night?'night':''}" aria-hidden="true"><circle class="face" r="40"/>${d3.range(12).map(i=>`<line class="tick" x1="0" y1="-35" x2="0" y2="-${i%3?38:31}" transform="rotate(${i*30})"/>`).join('')}${hand((h%12+m/60)/12*2*Math.PI,20,3)}${hand(m/60*2*Math.PI,31,1.6)}</svg>`;
 }
 function timeline(t,elapsed){
  const lo=Math.min(0,t.clock),hi=Math.max(elapsed,t.clock,60),x=d3.scaleLinear([lo,hi],[4,336]);
  const bar=(y,v,cls)=>`<rect class="${cls}" x="${Math.min(x(0),x(v))}" y="${y}" width="${Math.max(2,Math.abs(x(v)-x(0)))}" height="13"/>`;
  const a=x(elapsed),b=x(t.clock),tip=t.zoneShift?`<path class="shift" d="M${a},118H${b}M${b+(b<a?6:-6)},113L${b},118L${b+(b<a?6:-6)},123"/>`:'';
  return `<svg class="timeline" viewBox="0 0 340 142" role="img" aria-label="${Time.words(elapsed)} in the air; the clock shows ${Time.signed(t.clock)}; time zone change ${Time.signed(t.zoneShift)}">
  <line class="guide" x1="${a}" x2="${a}" y1="30" y2="124"/><line class="guide" x1="${b}" x2="${b}" y1="72" y2="124"/><line class="zero" x1="${x(0)}" x2="${x(0)}" y1="14" y2="128"/>
  <text x="4" y="11">Time actually in the air</text><text class="val" x="336" y="11" text-anchor="end">${Time.span(elapsed)}</text>${bar(17,elapsed,'air')}
  <text x="4" y="53">Difference between the two clocks</text><text class="val" x="336" y="53" text-anchor="end">${Time.signed(t.clock)}</text>${bar(59,t.clock,`wall${t.clock<0?' neg':''}`)}
  <text x="4" y="101">Added by changing time zone</text><text class="val" x="336" y="101" text-anchor="end">${Time.signed(t.zoneShift)}</text>${tip}
  <text x="${x(0)}" y="141" text-anchor="middle">departure</text></svg>`;
 }
 function story(r,s,t){
  const air=Time.words(s.elapsed),shift=t.zoneShift,A=city(r.from),B=city(r.to);
  const lede=t.clock<0?`You spend ${air} in the air and land <em>${Time.words(t.clock)} before you left</em>, by the clock.`
   :t.clock===0?`${air} in the air, and <em>the clock has not moved</em>.`
   :shift?`${air} in the air. <em>${Time.words(t.clock)}</em> on the clock.`:`${air} in the air, ${air} on the clock. No time zone is gained or lost.`;
  const why=!shift?`${A} and ${B} keep the same time on this date.`
   :`${B}’s clocks run ${Time.words(shift)} ${shift>0?'ahead of':'behind'} ${A}’s on this date. The flight still takes ${air}; the extra ${shift>0?'time on':'time missing from'} the clock comes from changing zones, not from ${shift>0?'longer':'faster'} flying.`;
  return {lede,why};
 }
 function times(state){
  const r=state.route,s=r.services[state.service],date=dates[state.date];
  return {r,s,date,t:Time.itinerary(tz(r.from),tz(r.to),date,Time.hhmm(s.dep),s.elapsed)};
 }
 function routePage(state){
  const {r,s,t}=times(state),{lede,why}=story(r,s,t),listed=Time.hhmm(s.arr),computed=new Date(t.arrWall).getUTCHours()*60+new Date(t.arrWall).getUTCMinutes();
  const end=(label,code,ms,at,off,extra)=>`<div><span class="label">${label}</span>${face(ms)}<span class="time">${Time.clock12(ms)}</span><small>${city(code)} · ${Time.day(ms)}</small><small>${Time.abbr(tz(code),at)} (${Time.utc(off)})</small>${extra||''}</div>`;
  const badge=t.dayShift?`<span class="badge">${t.dayShift===-1?'Previous day':t.dayShift===1?'Next day':`${t.dayShift>0?'+':'−'}${Math.abs(t.dayShift)} days`}</span>`:'';
  const back=routes.has(`${r.to}-${r.from}`);
  return `<div class="bar"><span class="label">Route</span><button class="link" data-act="close">${state.airport?`Back to ${state.airport}`:'Close'} ✕</button></div><div class="scroll page">
  <h2>${r.from} → ${r.to}</h2><p class="where">${city(r.from)}, ${esc(airports[r.from].state)} to ${city(r.to)}, ${esc(airports[r.to].state)}</p>
  <p class="lede">${lede}</p>
  <div class="clocks">${end('Departs',r.from,t.depWall,t.depAt,t.fromOffset)}${end('Arrives',r.to,t.arrWall,t.arrAt,t.toOffset,badge)}</div>
  <div class="section">${timeline(t,s.elapsed)}<p class="note" style="font-size:12.5px">${why}</p></div>
  <div class="section"><span class="label">Which flight</span><div class="pickers">
   <label>Schedule<select data-select="service">${r.services.map((x,i)=>[x,i]).sort((a,b)=>b[0].dates.length-a[0].dates.length).map(([x,i])=>`<option value="${i}"${i===state.service?' selected':''}>${esc(x.flight)} · ${Time.clock12(Time.hhmm(x.dep)*6e4)} · ${x.dates.length} days · ${Time.signed(x.clock)}</option>`).join('')}</select></label>
   <label>Date<select data-select="date">${s.dates.map(i=>`<option value="${i}"${i===state.date?' selected':''}>${Time.day(Date.parse(dates[i]))}</option>`).join('')}</select></label></div>
   <p class="note">${computed===listed?'The arrival computed from the time zone database matches the BTS scheduled arrival.':`Note: BTS lists the arrival as ${Time.clock12(listed*6e4)}, which differs from the time zone calculation.`} Scheduled gate-to-gate times, not actual.</p></div>
  <div class="section"><span class="label">This route in ${esc(period)}</span><dl><dt>Scheduled flights</dt><dd>${r.n.toLocaleString()} on ${onDays(r.days)}</dd><dt>Typical duration</dt><dd>${Time.span(r.elapsed)}</dd><dt>Airlines</dt><dd>${r.airlines.split(' ').map(airline).map(esc).join('; ')}</dd><dt>Clock-cheap flights</dt><dd>${r.cheap} of ${r.n}</dd></dl>
   <div class="actions">${back?`<button class="link" data-route="${r.to}-${r.from}">See the return, ${r.to} → ${r.from}</button>`:''}<button class="link" data-airport="${r.from}">About ${r.from}</button><button class="link" data-airport="${r.to}">About ${r.to}</button></div></div></div>`;
 }

 // ── Airport ──
 function compass(code){
  const a=airports[code],list=(out[code]||[]).filter(r=>r.days>=weekly);
  if(!list.length)return '<p class="note">No weekly departures to draw.</p>';
  const max=Math.max(120,d3.max(list,r=>r.elapsed)),R=d3.scaleSqrt([0,max],[0,118]);
  const rings=[60,180,360,600].filter(v=>v<max).map(v=>`<circle class="ring" r="${R(v)}"/><text x="3" y="${-R(v)-2}">${v/60} h</text>`).join('');
  const points=list.map(r=>{const b=airports[r.to],φ1=a.lat*Math.PI/180,φ2=b.lat*Math.PI/180,Δ=(b.lon-a.lon)*Math.PI/180;
   const θ=Math.atan2(Math.sin(Δ)*Math.cos(φ2),Math.cos(φ1)*Math.sin(φ2)-Math.sin(φ1)*Math.cos(φ2)*Math.cos(Δ)),d=R(r.elapsed),x=(Math.sin(θ)*d).toFixed(1),y=(-Math.cos(θ)*d).toFixed(1);
   return `<line class="spoke" x2="${x}" y2="${y}"/><circle class="pt ${r.cat}" cx="${x}" cy="${y}" r="${(1.8+Math.sqrt(r.n/days)*.9).toFixed(1)}" data-route="${r.key}"><title>${r.to}, ${esc(b.city)}: ${Time.span(r.elapsed)}</title></circle>`}).join('');
  return `<svg class="compass" viewBox="-134 -134 268 268" role="img" aria-label="Departures by direction and flight time">${rings}<text y="-124" text-anchor="middle">N</text>${points}<circle r="4" fill="var(--ink)"/></svg><p class="note">Direction shows compass bearing; distance from centre shows scheduled flight time. Weekly departures only.</p>`;
 }
 function airportPage(state){
  const code=state.airport,a=airports[code],[zone,zoneTz]=zones[a.zone],o=out[code]||[],i=inn[code]||[];
  const dep=d3.sum(o,r=>r.n),regular=o.filter(r=>r.days>=weekly),top=[...o].sort((x,y)=>y.n-x.n).slice(0,6);
  const bins=d3.range(0,13).map(h=>regular.filter(r=>Math.min(12,Math.floor(r.elapsed/60))===h).length),peakBin=Math.max(1,...bins),peak=Math.max(1,...a.hours);
  const long=d3.greatest(regular,r=>r.elapsed),short=d3.least(regular,r=>r.elapsed),median=d3.median(regular,r=>r.elapsed);
  const brands=d3.rollups(Object.entries(a.carriers),v=>d3.sum(v,x=>x[1]),x=>x[0].split('/')[0]).sort((x,y)=>y[1]-x[1]);
  const byZone=d3.rollups(regular,v=>v.length,r=>airports[r.to].zone).sort((x,y)=>y[1]-x[1]);
  const link=(u,t)=>/^https?:\/\//.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>`:'';
  const line=(k,v)=>v||v===0?`<dt>${k}</dt><dd>${v}</dd>`:'';
  const destination=(r,text)=>r?`<button class="link" data-route="${r.key}">${r.to}</button>, ${text}`:'';
  return `<div class="bar"><span class="label">Airport</span><button class="link phone" data-act="flights">Flight list and filters</button><button class="link" data-act="home">Close ✕</button></div><div class="scroll page">
  <h2>${code}</h2><p class="where">${esc(a.name)}<br>${city(code)}, ${esc(a.state)}</p>
  <div class="now" style="--z:var(--z-${a.zone})"><span><strong>${zone} time</strong><br><small>${Time.abbr(zoneTz,Date.now())} · ${Time.utc(Time.offset(zoneTz,Date.now()))} now</small></span><b data-clock="${zoneTz}">${Time.nowIn(zoneTz)}</b></div>
  <div class="figures"><div><b>${o.length}</b><span>outgoing connections</span></div><div><b>${i.length}</b><span>incoming connections</span></div><div><b>${(dep/days).toFixed(dep/days<10?1:0)}</b><span>departures a day</span></div></div>
  <div class="section"><span class="label">Most frequent destinations</span>${top.map(r=>`<button class="line" data-route="${r.key}"><span><b>${r.to}</b> ${city(r.to)}</span><span>${often(r.n)} · ${Time.span(r.elapsed)}</span></button>`).join('')||'<p class="note">No departures.</p>'}</div>
  <div class="section"><span class="label">The network, by direction and time</span>${compass(code)}</div>
  <div class="section"><span class="label">Typical flight durations</span><div class="cols">${bins.map((n,h)=>`<i style="height:${n/peakBin*100}%" title="${h===12?'12 h or more':`${h} to ${h+1} h`}: ${n} routes"></i>`).join('')}</div><div class="axis"><span>0 h</span><span>3 h</span><span>6 h</span><span>9 h</span><span>12 h+</span></div>
   <dl style="margin-top:8px">${line('Median route',median&&Time.span(median))}${line('Shortest nonstop',destination(short,short&&Time.span(short.elapsed)))}${line('Longest nonstop',destination(long,long&&Time.span(long.elapsed)))}</dl></div>
  <div class="section"><span class="label">Departures by local hour</span><div class="cols">${a.hours.map((n,h)=>`<i style="height:${n/peak*100}%" title="${h}:00, ${(n/days).toFixed(1)} a day"></i>`).join('')}</div><div class="axis"><span>12 am</span><span>6 am</span><span>noon</span><span>6 pm</span><span>11 pm</span></div></div>
  <div class="section"><span class="label">Airlines, share of departures</span>${brands.map(([c,n])=>`<div class="line"><span>${esc(airline(c))}</span><span>${Math.round(n/dep*100)||'<1'}%</span></div>`).join('')}</div>
  <div class="section"><span class="label">Weekly destinations by time zone</span><dl>${byZone.map(([z,n])=>line(`${zones[z][0]} time`,n)).join('')}</dl></div>
  <div class="section"><span class="label">The field</span><dl>${line('ICAO code',esc(a.icao))}${line('Class',esc(a.size))}${line('Elevation',a.elev!=null&&`${a.elev.toLocaleString()} ft`)}${line('Open runways',a.runways)}${line('Longest runway',a.longest&&`${a.longest.toLocaleString()} ft`)}${line('Coordinates',`${a.lat.toFixed(3)}, ${a.lon.toFixed(3)}`)}${line('Links',[link(a.web,'Website'),link(a.wiki,'Wikipedia')].filter(Boolean).join(' · '))}</dl>
   <p class="note">Flights: BTS scheduled domestic service, ${esc(period)}. Airport facts: OurAirports.</p></div></div>`;
 }
 return {browse,routePage,airportPage,airportEntries,collectionEntries,times,esc,often};
})();
