// Date-aware time zone arithmetic on the browser's tz database. No fixed offsets.
const Time=(()=>{
 const cache={};
 const formatter=tz=>cache[tz]??=new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'});
 // Wall-clock reading in a zone, expressed as if it were UTC milliseconds
 function wall(tz,instant){
  const p={};for(const x of formatter(tz).formatToParts(instant))p[x.type]=+x.value;
  return Date.UTC(p.year,p.month-1,p.day,p.hour%24,p.minute);
 }
 const offset=(tz,instant)=>Math.round((wall(tz,instant)-Math.floor(instant/60000)*60000)/60000);
 function toInstant(tz,wallMs){
  const first=offset(tz,wallMs),guess=wallMs-first*60000,second=offset(tz,guess);
  return second===first?guess:wallMs-second*60000;
 }
 // A departure on a local date, `elapsed` minutes of real time, seen from both ends
 function itinerary(fromTz,toTz,isoDate,depMinutes,elapsed){
  const [y,m,d]=isoDate.split('-').map(Number),depWall=Date.UTC(y,m-1,d,0,depMinutes);
  const depAt=toInstant(fromTz,depWall),arrAt=depAt+elapsed*60000,arrWall=wall(toTz,arrAt);
  const fromOffset=offset(fromTz,depAt),toOffset=offset(toTz,arrAt);
  return {depAt,arrAt,depWall,arrWall,fromOffset,toOffset,zoneShift:toOffset-fromOffset,
   clock:Math.round((arrWall-depWall)/60000),dayShift:Math.round((Math.floor(arrWall/864e5)-Math.floor(depWall/864e5)))};
 }
 const hhmm=v=>(Math.floor(v/100)*60+v%100)%1440;
 const clock12=ms=>{const d=new Date(ms),h=d.getUTCHours();return `${h%12||12}:${String(d.getUTCMinutes()).padStart(2,'0')} ${h<12?'AM':'PM'}`};
 const day=ms=>new Date(ms).toLocaleDateString('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
 const span=v=>{v=Math.abs(Math.round(v));const h=Math.floor(v/60),m=v%60;return h?(m?`${h} h ${m} m`:`${h} h`):`${m} min`};
 const signed=v=>(v>0?'+':v<0?'−':'±')+span(v);
 const words=v=>{v=Math.abs(Math.round(v));const h=Math.floor(v/60),m=v%60,s=(n,w)=>`${n} ${w}${n===1?'':'s'}`;return [h&&s(h,'hour'),(m||!h)&&s(m,'minute')].filter(Boolean).join(' ')};
 const utc=o=>`UTC${o<0?'−':'+'}${Math.floor(Math.abs(o)/60)}${o%60?':'+String(Math.abs(o)%60).padStart(2,'0'):''}`;
 const nowIn=tz=>clock12(wall(tz,Date.now()));
 const abbr=(tz,instant)=>new Intl.DateTimeFormat('en-US',{timeZone:tz,timeZoneName:'short'}).formatToParts(instant).find(p=>p.type==='timeZoneName').value;
 return {wall,offset,itinerary,hhmm,clock12,day,span,signed,words,utc,nowIn,abbr};
})();
