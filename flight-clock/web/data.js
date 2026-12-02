// The dataset, indexed, and the discoveries computed from it
const Atlas=(()=>{
 const {airports,zones,dates,period}=DATA, days=dates.length;
 const weekly=Math.max(1,Math.round(days/7)), mostDays=Math.ceil(days*2/3);
 const AIRLINES={AA:'American',AS:'Alaska',B6:'JetBlue',DL:'Delta',F9:'Frontier',G4:'Allegiant',HA:'Hawaiian',NK:'Spirit',UA:'United',WN:'Southwest',SY:'Sun Country',
  '9E':'Endeavor',C5:'CommuteAir',G7:'GoJet',MQ:'Envoy',OH:'PSA',OO:'SkyWest',PT:'Piedmont',QX:'Horizon',YV:'Mesa',YX:'Republic'};
 const airline=c=>{const [brand,op]=c.split('/');return (AIRLINES[brand]||brand)+(op?`, flown by ${AIRLINES[op]||op}`:'')};
 const tz=code=>zones[airports[code].zone][1];
 const category=(elapsed,clock)=>clock<0?'past':elapsed<=60?'short':clock<=60?'zone':'other';
 const bits=hex=>{const out=[];let m=BigInt('0x'+hex);for(let i=0;m;i++,m>>=1n)if(m&1n)out.push(i);return out};

 const routes=new Map();
 for(const r of DATA.routes){
  const key=`${r.Origin}-${r.Dest}`;
  const services=DATA.services[key].map(([flight,carrier,dep,arr,elapsed,clock,dayShift,mask])=>
   ({flight,carrier,dep,arr,elapsed,clock,dayShift,dates:bits(mask),cat:category(elapsed,clock)}));
  const count={};for(const s of services)if(s.cat!=='other')count[s.cat]=(count[s.cat]||0)+s.dates.length;
  const main=d3.greatest(services,s=>s.dates.length);
  const cheap=d3.sum(Object.values(count));
  routes.set(key,{key,from:r.Origin,to:r.Dest,elapsed:r.elapsed,clock:r.clock,n:r.n,days:r.days,airlines:r.airlines,services,main,cheap,
   cat:cheap?(count.past?'past':d3.greatest(Object.keys(count),k=>count[k])):'other'});
 }
 const all=[...routes.values()];
 const out={},inn={},links={};
 for(const r of all){(out[r.from]??=[]).push(r);(inn[r.to]??=[]).push(r);
  (links[r.from]??=new Set()).add(r.to);(links[r.to]??=new Set()).add(r.from)}
 const hubs=Object.keys(links).sort((a,b)=>links[b].size-links[a].size||a.localeCompare(b));
 const rank=Object.fromEntries(hubs.map((c,i)=>[c,i]));

 // One entry per route: the timetable that shows the phenomenon most clearly
 function collect(test,score,limit){
  const found=[];
  for(const r of all){
   const fit=r.services.filter(s=>test(s,r));
   if(!fit.length)continue;
   const best=d3.least(fit,s=>[score(s),-s.dates.length].reduce((a,b)=>a+b/1e6));
   found.push({route:r,service:best,operated:new Set(fit.flatMap(s=>s.dates)).size});
  }
  found.sort((a,b)=>score(a.service)-score(b.service)||b.operated-a.operated);
  return limit?found.slice(0,limit):found;
 }
 const regular=s=>s.dates.length>=weekly;
 const collections=[
  {id:'before',title:'Arrive before you leave',deck:'The arrival clock reads earlier than the departure clock.',
   items:collect(s=>s.clock<0,s=>s.clock)},
  {id:'still',title:'The clock barely moves',deck:'At least 75 minutes in the air, yet the clock moves 20 minutes or less.',
   items:collect(s=>regular(s)&&s.elapsed>=75&&Math.abs(s.clock)<=20,s=>Math.abs(s.clock)-s.elapsed/1000,40)},
  {id:'gains',title:'The biggest clock-time jumps',deck:'The clock advances far more than the time spent flying.',
   items:collect(s=>regular(s)&&s.clock>s.elapsed,s=>s.elapsed-s.clock,40)},
  {id:'hops',title:'Short flights across time zones',deck:'An hour or so of flying that also changes the zone.',
   items:collect(s=>regular(s)&&s.elapsed<=75&&s.clock!==s.elapsed,s=>s.elapsed,60)},
  {id:'dates',title:'Land on another date',deck:'Arrivals dated before departure, or two days after it.',
   items:collect(s=>s.dayShift<0||s.dayShift>1,s=>s.dayShift*10000+s.clock)},
  {id:'hubs',title:'America’s most connected airports',deck:'Ranked by the number of airports linked by a nonstop.',items:[]},
  {id:'all',title:'Every regular route',deck:`All routes scheduled on at least ${weekly} days.`,
   items:all.filter(r=>r.days>=weekly).map(r=>({route:r,service:r.main,operated:r.days})).sort((a,b)=>b.operated-a.operated||b.route.n-a.route.n)}
 ].filter(c=>c.id==='hubs'||c.items.length);

 const totals={routes:all.length,airports:hubs.length,
  past:all.filter(r=>r.services.some(s=>s.cat==='past')).length,
  cheap:all.filter(r=>r.cheap).length};
 return {airports,zones,dates,period,days,weekly,mostDays,routes,all,out,inn,links,hubs,rank,collections,totals,tz,airline,category};
})();
