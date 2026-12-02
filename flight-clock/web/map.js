// The cartographic canvas: zones and states (SVG), quiet network (canvas), routes and airports (SVG)
const AtlasMap=(()=>{
 const {airports,zones,hubs,rank,links,all,weekly}=Atlas;
 const stage=document.getElementById('stage'),over=d3.select('#over'),base=d3.select('#base'),net=document.getElementById('network'),ctx=net.getContext('2d');
 const clip=base.append('defs').append('clipPath').attr('id','land'),world=base.append('g');
 const gNames=over.append('g'),gRoutes=over.append('g'),gHits=over.append('g'),gSel=over.append('g'),gDots=over.append('g'),gStamp=over.append('g');
 const states=topojson.feature(TOPO,TOPO.objects.states).features,nation=topojson.mesh(TOPO,TOPO.objects.states,(a,b)=>a===b&&+a.id<60&&a.id!=='72');
 const isPR=f=>['72','78'].includes(f.id),isGU=f=>['66','69'].includes(f.id),main=states.filter(f=>+f.id<60&&f.id!=='72');
 // Unordered regular pairs, once each, for the background network
 const pairs=[...new Map(all.filter(r=>r.days>=weekly).map(r=>[[r.from,r.to].sort().join(),r])).values()];
 let T=d3.zoomIdentity,pos={},names=[],W=0,H=0,scene={routes:[],selected:null,airport:null,zone:null},hovered=null,on={};
 const narrow=()=>innerWidth<=900;

 function layout(){
  W=stage.clientWidth;H=stage.clientHeight;
  for(const s of [base,over])s.attr('viewBox',`0 0 ${W} ${H}`);
  const dpr=devicePixelRatio||1;net.width=W*dpr;net.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  const bar=narrow()?0:46,small=W<640,iw=small?56:88,ih=small?32:54,iy=H-bar-ih-18;
  const usa=d3.geoAlbersUsa().fitExtent([[small?8:36,small?10:34],[W-(small?8:36),H-bar-(small?ih+20:30)]],{type:'FeatureCollection',features:main});
  const inset=(features,x,rotate)=>{const fc={type:'FeatureCollection',features},p=d3.geoMercator().rotate([rotate,0]);
   return {p:p.fitExtent([[x+7,iy+7],[x+iw-7,iy+ih-7]],fc),fc,x}};
  const pr=inset(states.filter(isPR),W-iw-12,0),gu=inset(states.filter(isGU),W-2*iw-20,-145),path=d3.geoPath(usa);
  world.selectAll('*').remove();clip.selectAll('*').remove();
  clip.selectAll('path').data(main).join('path').attr('d',path);
  world.append('g').attr('clip-path','url(#land)').selectAll('path').data(ZONEGEO.features.filter(f=>!['atlantic','chamorro'].includes(f.properties.zone))).join('path')
   .attr('class','zfill').attr('data-zone',f=>f.properties.zone).style('fill',f=>`var(--z-${f.properties.zone})`).attr('d',path);
  world.append('g').selectAll('path').data(main).join('path').attr('class','state').attr('d',path);
  world.append('path').attr('class','coast').datum(nation).attr('d',path);
  for(const [s,label,zone] of [[pr,'Puerto Rico & V.I.','atlantic'],[gu,'Guam & Saipan','chamorro']]){
   world.append('rect').attr('class','frame').attr('x',s.x).attr('y',iy).attr('width',iw).attr('height',ih);
   world.append('g').selectAll('path').data(s.fc.features).join('path').attr('class','zfill').attr('data-zone',zone).style('fill',`var(--z-${zone})`).attr('d',d3.geoPath(s.p));
   world.append('text').attr('class','cap').attr('x',s.x+iw/2).attr('y',iy+ih+12).attr('text-anchor','middle').style('font-size',small?'7px':null).text(label);
  }
  names=[['pacific',-120,44.2],['mountain',-109.5,46.3],['central',-97.5,45.6],['eastern',-80,37.8]].map(([zone,x,y])=>({zone,p:usa([x,y])}));
  pos={};
  for(const [code,a] of Object.entries(airports)){
   const ll=[a.lon,a.lat],p=a.lon>0?gu.p(ll):(a.lat<20&&a.lon>-70)?pr.p(ll):usa(ll);
   if(p)pos[code]=p;
  }
 }

 // Routes bow to the right of travel, so the two directions stay apart
 function curve(r){
  const a=T.apply(pos[r.from]),b=T.apply(pos[r.to]),dx=b[0]-a[0],dy=b[1]-a[1];
  return {a,b,c:[(a[0]+b[0])/2-dy*.18,(a[1]+b[1])/2+dx*.18]};
 }
 const line=r=>{const {a,b,c}=curve(r);return `M${a}Q${c} ${b}`};
 const drawable=r=>pos[r.from]&&pos[r.to];

 function network(){
  ctx.clearRect(0,0,W,H);
  if(narrow()&&T.k<2)return;
  const quiet=scene.selected||scene.airport?.35:1;
  ctx.strokeStyle=`rgba(${getComputedStyle(document.documentElement).getPropertyValue('--net')},${(narrow()?.028:.045)*quiet})`;
  ctx.lineWidth=.7;ctx.beginPath();
  for(const r of pairs){if(!drawable(r))continue;const {a,b,c}=curve(r);ctx.moveTo(...a);ctx.quadraticCurveTo(...c,...b)}
  ctx.stroke();
 }

 function airportsLayer(){
  const sel=scene.selected,active=new Set();
  if(sel){active.add(sel.route.from);active.add(sel.route.to)}
  else if(scene.airport){active.add(scene.airport);for(const e of scene.routes){active.add(e.route.from);active.add(e.route.to)}}
  const focus=!!(sel||scene.airport);
  over.classed('has-focus',focus).classed('has-selection',!!sel);
  const grow=narrow()?Math.min(1,.6+T.k*.12):1;
  const sparse=narrow()&&!focus&&T.k<2;
  const g=gDots.selectAll('g').data(hubs.filter(c=>pos[c]&&(!sparse||rank[c]<40)),c=>c).join(enter=>{const g=enter.append('g');g.append('circle');g.append('text').attr('x',8).attr('y',-5);return g});
  const level=c=>rank[c]<14?'hub':rank[c]<75?'mid':'';
  const chosen=c=>c===scene.airport||sel&&(c===sel.route.from||c===sel.route.to);
  g.attr('class',c=>`ap ${level(c)}${active.has(c)?' on':''}${chosen(c)?' chosen':''}`).attr('transform',c=>`translate(${T.apply(pos[c])})`).attr('data-code',c=>c)
   .on('pointerenter',(e,c)=>{if(e.pointerType!=='touch')on.airportHover(e,c)}).on('pointermove',on.move).on('pointerleave',on.leave)
   .on('click',(e,c)=>{e.stopPropagation();on.airport(c)});
  g.select('circle').attr('r',c=>(chosen(c)?6.5:rank[c]<14?3.4+Math.sqrt(links[c].size)*.14:rank[c]<75?2.6:1.6)*grow);
  // Label what matters and skip collisions
  const wanted=hubs.filter(c=>pos[c]&&!(sel&&active.has(c))&&(scene.airport?active.has(c)&&(!narrow()||T.k>=2||rank[c]<12||c===scene.airport):sel?false:rank[c]<(narrow()&&T.k<2?5:14)||T.k>3.2))
   .sort((a,b)=>(b===scene.airport)-(a===scene.airport)||rank[a]-rank[b]);
  const taken=[],show=new Set();
  for(const c of wanted){const [x,y]=T.apply(pos[c]);if(taken.every(([u,v])=>Math.abs(u-x)>36||Math.abs(v-y)>15)){taken.push([x,y]);show.add(c)}}
  g.select('text').text(c=>show.has(c)?c:'');
 }

 // Paired local-time labels at both ends of the selected route
 function stamps(){
  const sel=scene.selected;
  const data=sel&&drawable(sel.route)?[{code:sel.route.from,label:'Departs',time:sel.times[0]},{code:sel.route.to,label:'Arrives',time:sel.times[1]}]:[];
  const g=gStamp.selectAll('g').data(data).join(enter=>{const g=enter.append('g').attr('class','stamp');g.append('rect');g.append('text').attr('class','small');g.append('text').attr('class','big');return g});
  const spots=data.map(d=>T.apply(pos[d.code]));
  g.each(function(d,i){
   const [x,y]=spots[i],other=spots[1-i],w=94,h=34;
   let left=x<other[0]?x-w-10:x+10,top=Math.abs(x-other[0])<110&&y>other[1]?y+10:y-h-8;
   left=Math.max(4,Math.min(W-w-4,left));top=Math.max(4,Math.min(H-h-50,top));
   const s=d3.select(this);
   s.select('rect').attr('x',left).attr('y',top).attr('width',w).attr('height',h);
   s.select('.small').attr('x',left+7).attr('y',top+12).text(`${d.label} ${d.code}`);
   s.select('.big').attr('x',left+7).attr('y',top+27).text(d.time);
  });
 }

 let travelling=null;
 function draw(){
  if(!W)return;
  network();
  const data=scene.routes.filter(e=>drawable(e.route));
  gRoutes.selectAll('path').data(data,e=>e.route.key).join('path').attr('class',e=>`route ${e.cat}${hovered===e.route.key?' hover':''}`).attr('d',e=>line(e.route));
  gHits.selectAll('path').data(narrow()?[]:data,e=>e.route.key).join('path').attr('class','hit').attr('d',e=>line(e.route))
   .on('pointerenter',(ev,e)=>{highlight(e.route.key);on.routeHover(ev,e)}).on('pointermove',on.move).on('pointerleave',()=>{highlight(null);on.leave()})
   .on('click',(ev,e)=>{ev.stopPropagation();on.route(e)});
  const sel=scene.selected&&drawable(scene.selected.route)?[scene.selected]:[];
  gSel.selectAll('path.halo').data(sel).join('path').attr('class','halo').attr('d',e=>line(e.route));
  gSel.selectAll('path.selected').data(sel).join('path').attr('class','selected').attr('d',e=>line(e.route));
  gSel.selectAll('circle').data(sel).join('circle').attr('class','traveller').attr('r',5);
  travelling=sel[0]?gSel.select('path.selected').node():null;
  airportsLayer();stamps();
  gNames.selectAll('text').data(narrow()||scene.airport||sel.length?[]:names.filter(n=>n.p)).join('text').attr('class','zname').attr('text-anchor','middle')
   .attr('transform',n=>`translate(${T.apply(n.p)})`).text(n=>zones[n.zone][0].toUpperCase());
  world.selectAll('.zfill').style('opacity',function(){return !scene.zone||this.getAttribute('data-zone')===scene.zone?1:.25});
 }
 d3.timer(ms=>{
  if(!travelling)return;
  const p=travelling.getPointAtLength(travelling.getTotalLength()*Math.min(1,(ms%3600)/3000));
  gSel.select('circle').attr('cx',p.x).attr('cy',p.y);
 });
 function highlight(key){hovered=key;gRoutes.selectAll('path').classed('hover',e=>e.route.key===key)}

 const zoom=d3.zoom().scaleExtent([.7,16]).on('zoom',e=>{T=e.transform;world.attr('transform',T);on.leave&&on.leave();draw()});
 over.call(zoom);
 const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
 // Move the view to a set of airports, clear of whatever covers the map
 function frame(codes,cover,animate=true){
  const pts=codes.map(c=>pos[c]).filter(Boolean);
  let t=d3.zoomIdentity;
  const width=W-cover,height=H-50;
  if(pts.length){
   const [x0,x1]=d3.extent(pts,p=>p[0]),[y0,y1]=d3.extent(pts,p=>p[1]);
   const k=Math.max(.7,Math.min(4.5,.7*Math.min(width/Math.max(x1-x0,1),height/Math.max(y1-y0,1))));
   t=d3.zoomIdentity.translate(width/2,height/2).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2);
  }else if(cover){t=d3.zoomIdentity.translate(0,H*(1-width/W)/2).scale(width/W)}
  over.interrupt();
  (animate&&!still()?over.transition().duration(700):over).call(zoom.transform,t);
 }
 // A tap close to an airport selects it: fingers are blunter than cursors
 over.on('click',e=>{const [x,y]=d3.pointer(e),near=c=>{const p=T.apply(pos[c]);return Math.hypot(p[0]-x,p[1]-y)};
  const c=d3.least(hubs.filter(c=>pos[c]),near);if(near(c)<(narrow()?20:10))on.airport(c)});

 return {
  bind:handlers=>on=handlers,
  layout:()=>{layout();T=d3.zoomIdentity;world.attr('transform',T);over.property('__zoom',T)},
  show:next=>{scene=next;hovered=null;draw()},
  redraw:draw,highlight,frame,
  zoomBy:k=>(still()?over:over.transition()).call(zoom.scaleBy,k)
 };
})();
