// State, actions and input
(()=>{
 const {airports,zones,dates,weekly,routes,collections,hubs,links,tz,totals,period}=Atlas;
 const $=id=>document.getElementById(id),esc=Panels.esc,root=document.documentElement;
 const narrow=()=>innerWidth<=900;
 const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
 const freshFilters=()=>({dir:'both',min:weekly,type:'all'});
 const state={collection:collections[0].id,airport:null,route:null,service:0,date:0,zone:null,sort:'curated',cat:'any',limit:60,filters:freshFilters(),snap:1,showFilters:false,listFirst:false};

 // ── theme ──
 function setTheme(t,save){root.dataset.theme=t;$('theme').setAttribute('aria-checked',t==='dark');if(save)store('atlas-theme',t)}
 $('theme').onclick=()=>{setTheme(root.dataset.theme==='dark'?'light':'dark',true);AtlasMap.redraw()};

 // ── what the map shows ──
 function scene(){
  let list=[];
  if(state.airport)list=Panels.airportEntries(state);
  else if(state.collection!=='hubs')list=Panels.collectionEntries(state).slice(0,state.collection==='all'?250:60);
  const drawn=list.map(e=>({...e,cat:e.service.cat}));
  let selected=null;
  if(state.route){const {t}=Panels.times(state);selected={route:state.route,times:[Time.clock12(t.depWall),Time.clock12(t.arrWall)]}}
  return {routes:drawn,selected,airport:state.airport,zone:state.zone};
 }
 const cover=()=>!narrow()&&(state.route||state.airport)?$('detail').offsetWidth:0;
 function frame(animate){
  const codes=state.route?[state.route.from,state.route.to]
   :state.airport?[state.airport,...Panels.airportEntries(state).flatMap(e=>[e.route.from,e.route.to])]:[];
  AtlasMap.frame(codes,cover(),animate);
 }

 // ── rendering ──
 function renderBrowse(keep){
  const at=keep&&$('list')?$('list').scrollTop:0;
  $('browse').innerHTML=Panels.browse(state);
  if($('list'))$('list').scrollTop=at;
 }
 function renderDetail(keep){
  const panel=$('detail'),open=!!(state.route||state.airport&&!(narrow()&&state.listFirst)),at=keep?panel.querySelector('.scroll')?.scrollTop:0;
  if(open){panel.innerHTML=state.route?Panels.routePage(state):Panels.airportPage(state);if(narrow())panel.insertAdjacentHTML('afterbegin','<button class="grip" id="grip2" aria-label="Resize panel"></button>');
   panel.querySelector('.scroll').scrollTop=at||0;if(narrow())bindGrip($('grip2'))}
  panel.classList.toggle('open',open);panel.inert=!open;
 }
 function renderKey(){
  $('key').innerHTML=[['var(--verm)','Arrives earlier by the clock'],['var(--teal)','Over 1 h, clock moves ≤ 1 h'],['var(--blue)','1 h flight or less'],['var(--soft)','Other flights']]
   .map(([c,t])=>`<span><i style="--c:${c}"></i>${t}</span>`).join('')+'<span><i class="dash"></i>Time zone boundary</span>';
 }
 function zoneBar(open){$('stage').classList.toggle('zones-open',open);$('zonetoggle').setAttribute('aria-pressed',open)}
 $('zonetoggle').onclick=()=>zoneBar(!$('stage').classList.contains('zones-open'));
 function renderZones(){
  $('zonebar').innerHTML=Object.entries(zones).map(([k,[n,z]])=>`<button data-zone="${k}" aria-pressed="${state.zone===k}" style="--z:var(--z-${k})"><i></i><span>${n}</span><b data-clock="${z}">${Time.nowIn(z)}</b></button>`).join('');
 }
 function syncHash(){
  const p=new URLSearchParams();
  if(state.route)p.set('route',state.route.key);if(state.airport)p.set('airport',state.airport);
  if(state.collection!==collections[0].id)p.set('view',state.collection);
  p.set('theme',root.dataset.theme);
  try{history.replaceState(null,'','#'+p)}catch(e){}
 }
 function update({move=true,keep=false}={}){
  renderBrowse(keep);renderDetail(keep);AtlasMap.show(scene());if(move)frame(true);hideTip();syncHash();
 }

 // ── actions ──
 function openRoute(key,service){
  const route=routes.get(key);if(!route)return;
  // Opening a route unrelated to the airport in view leaves that airport
  if(state.airport&&route.from!==state.airport&&route.to!==state.airport)state.airport=null;
  state.route=route;state.service=Number.isInteger(service)?service:route.services.indexOf(route.main);
  state.date=route.services[state.service].dates[0];
  if(narrow()&&state.snap===0)setSnap(1);
  update({keep:true});
 }
 function openAirport(code){
  if(!airports[code])return;
  if(state.airport!==code){state.filters=freshFilters();state.sort='curated';state.limit=60}
  state.airport=code;state.route=null;state.listFirst=false;state.zone=null;renderZones();$('q').value='';
  if(narrow()&&state.snap!==1)setSnap(1);
  update();
 }
 function home(){state.airport=null;state.route=null;state.sort='curated';state.limit=60;state.filters=freshFilters();update()}
 function closeRoute(){state.route=null;update({keep:true})}
 const acts={home,close:closeRoute,flights:()=>{state.listFirst=true;renderDetail()},details:()=>{state.listFirst=false;renderDetail()},filters:()=>{state.showFilters=!state.showFilters;renderBrowse(true)},more:()=>{state.limit+=100;renderBrowse(true)},zone:()=>{state.zone=null;renderZones();update()}};

 document.querySelector('main').addEventListener('click',e=>{
  const b=e.target.closest('[data-act],[data-route],[data-airport],[data-collection],[data-set],[data-zone]');
  if(!b||b.closest('#over,#base'))return;
  const d=b.dataset;
  if(d.act)acts[d.act]();
  else if(d.route)openRoute(d.route,d.service===undefined?undefined:+d.service);
  else if(d.airport)openAirport(d.airport);
  else if(d.collection){state.collection=d.collection;state.route=null;state.sort='curated';state.limit=60;update()}
  else if(d.set){if(d.set==='cat')state.cat=d.value;else state.filters[d.set]=d.set==='min'?+d.value:d.value;state.limit=60;state.route=null;update({keep:false})}
  else if(d.zone){state.zone=state.zone===d.zone?null:d.zone;zoneBar(false);state.airport=null;state.route=null;state.limit=60;renderZones();update()}
 });
 document.querySelector('main').addEventListener('change',e=>{
  const s=e.target.dataset?.select;if(!s)return;
  if(s==='collection'){state.collection=e.target.value;state.route=null;state.sort='curated';state.limit=60;update();return}
  if(s==='sort'){state.sort=e.target.value;renderBrowse(false);AtlasMap.show(scene());return}
  if(s==='service'){state.service=+e.target.value;state.date=state.route.services[state.service].dates[0]}else state.date=+e.target.value;
  renderDetail(true);AtlasMap.show(scene());
 });
 $('explore').addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const b=e.target.closest('.entry[data-route]');AtlasMap.highlight(b?b.dataset.route:null)});
 $('explore').addEventListener('pointerleave',()=>AtlasMap.highlight(null));

 // ── tooltips and map events ──
 const tip=$('tip');
 function showTip(e,html){tip.innerHTML=html;tip.style.display='block';moveTip(e)}
 function moveTip(e){if(tip.style.display!=='block')return;tip.style.left=Math.max(6,Math.min(e.clientX+14,innerWidth-tip.offsetWidth-6))+'px';tip.style.top=Math.max(6,Math.min(e.clientY+14,innerHeight-tip.offsetHeight-6))+'px'}
 function hideTip(){tip.style.display='none'}
 AtlasMap.bind({
  airport:openAirport,route:e=>openRoute(e.route.key,e.route.services.indexOf(e.service)),move:moveTip,leave:hideTip,
  airportHover:(e,c)=>showTip(e,`<b>${c} · ${esc(airports[c].city)}</b><span>${esc(airports[c].name)}</span><span>${links[c].size} airports linked · ${Time.nowIn(tz(c))}</span>`),
  routeHover:(e,x)=>showTip(e,`<b>${x.route.from} → ${x.route.to}</b><span>${esc(airports[x.route.from].city)} to ${esc(airports[x.route.to].city)}</span><span>${Time.span(x.service.elapsed)} flying · ${Time.signed(x.service.clock)} on the clock</span>`)
 });

 // ── search with suggestions ──
 const q=$('q'),box=$('suggest');let options=[],active=0;
 function matches(text){
  const v=text.trim().toLowerCase();if(!v)return [];
  const pair=v.toUpperCase().match(/^([A-Z0-9]{3})\s*(?:-|→|>|TO|\s)\s*([A-Z0-9]{3})$/);
  const found=pair&&routes.has(`${pair[1]}-${pair[2]}`)?[{route:`${pair[1]}-${pair[2]}`}]:[];
  const score=c=>{const a=airports[c],city=a.city.toLowerCase(),name=a.name.toLowerCase();
   return c.toLowerCase()===v?0:city.startsWith(v)?1:c.toLowerCase().startsWith(v)?2:name.startsWith(v)?3:(city+' '+name+' '+a.state.toLowerCase()).includes(v)?4:9};
  return found.concat(hubs.map(c=>[c,score(c)]).filter(x=>x[1]<9).sort((a,b)=>a[1]-b[1]).slice(0,8).map(x=>({airport:x[0]})));
 }
 function suggest(){
  options=matches(q.value);active=0;paint();
 }
 function paint(){
  const open=!!q.value.trim()&&document.activeElement===q;
  box.classList.toggle('open',open);q.setAttribute('aria-expanded',open);
  box.innerHTML=options.map((o,i)=>o.route?`<button role="option" data-i="${i}" aria-selected="${i===active}"><b>Route</b><span>${o.route.replace('-',' → ')}</span></button>`
   :`<button role="option" data-i="${i}" aria-selected="${i===active}"><b>${o.airport}</b><span>${esc(airports[o.airport].city)}, ${esc(airports[o.airport].state)}<br>${esc(airports[o.airport].name)}</span></button>`).join('')
   ||'<p class="empty">No airport in this data matches. Try a code such as ATL, or a city.</p>';
 }
 function choose(i){const o=options[i];if(!o)return;q.value='';q.blur();box.classList.remove('open');if(o.route){state.airport=null;openRoute(o.route)}else openAirport(o.airport)}
 q.addEventListener('input',suggest);
 q.addEventListener('focus',()=>{if(narrow())setSnap(2);suggest()});
 q.addEventListener('blur',()=>setTimeout(()=>box.classList.remove('open'),150));
 q.addEventListener('keydown',e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();active=(active+(e.key==='ArrowDown'?1:-1)+options.length)%(options.length||1);paint()}
  else if(e.key==='Enter')choose(active);
  else if(e.key==='Escape'){q.value='';box.classList.remove('open');e.stopPropagation()}
 });
 box.addEventListener('pointerdown',e=>e.preventDefault());
 box.addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b)choose(+b.dataset.i);e.stopPropagation()});

 // ── mobile sheet ──
 const heights=()=>[Math.min(150,innerHeight*.22),innerHeight*.45,innerHeight*.74];
 function setSnap(n){state.snap=n;root.style.setProperty('--sheet',Math.round(heights()[n])+'px');relayout()}
 function bindGrip(grip){
  let y=null,moved=false;
  grip.onpointerdown=e=>{y=e.clientY;moved=false;grip.setPointerCapture(e.pointerId)};
  grip.onpointerup=e=>{if(y===null)return;const dy=e.clientY-y;y=null;if(Math.abs(dy)>30){moved=true;setSnap(Math.max(0,Math.min(2,state.snap+(dy<0?1:-1))))}};
  grip.onclick=e=>{e.stopPropagation();if(!moved)setSnap((state.snap+1)%3);moved=false};
 }
 bindGrip($('grip'));

 // ── view controls, keyboard, resizing ──
 $('in').onclick=()=>AtlasMap.zoomBy(1.6);$('out').onclick=()=>AtlasMap.zoomBy(1/1.6);
 $('reset').onclick=()=>{state.zone=null;state.collection=collections[0].id;renderZones();home()};
 addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(state.route)closeRoute();else if(state.airport)home()}
  if(e.key==='/'&&document.activeElement!==q){e.preventDefault();q.focus()}
 });
 let size='';
 function relayout(){const s=$('stage');size=`${s.clientWidth}x${s.clientHeight}`;AtlasMap.layout();AtlasMap.show(scene());frame(false)}
 let timer;
 new ResizeObserver(()=>{clearTimeout(timer);timer=setTimeout(()=>{const s=$('stage');if(`${s.clientWidth}x${s.clientHeight}`!==size)relayout()},120)}).observe($('stage'));
 let wasNarrow=narrow();
 addEventListener('resize',()=>{if(narrow()!==wasNarrow){wasNarrow=narrow();root.style.removeProperty('--sheet');state.snap=1;renderDetail(true)}});
 setInterval(()=>document.querySelectorAll('[data-clock]').forEach(el=>el.textContent=Time.nowIn(el.dataset.clock)),15000);

 // ── start, honouring a shared link ──
 const hash=new URLSearchParams(location.hash.slice(1));
 setTheme(hash.get('theme')||store('atlas-theme')||'light');
 if(collections.some(c=>c.id===hash.get('view')))state.collection=hash.get('view');
 if(airports[hash.get('airport')])state.airport=hash.get('airport');
 if(routes.has(hash.get('route'))){state.route=routes.get(hash.get('route'));
  const before=state.route.services.filter(s=>s.clock<0);
  state.service=state.route.services.indexOf(d3.greatest(before.length?before:[state.route.main],s=>s.dates.length));
  state.date=state.route.services[state.service].dates[0]}
 $('edition').innerHTML=`Schedules of ${esc(period)}<br>${totals.airports} airports · ${totals.routes.toLocaleString()} one-way routes<br>${totals.past} can arrive earlier by the clock`;
 renderKey();renderZones();renderBrowse();renderDetail();
 requestAnimationFrame(()=>{relayout();$('loading').remove()});
 document.fonts?.ready.then(()=>AtlasMap.redraw());
 window.__atlas={state,openRoute,openAirport,home};
})();
