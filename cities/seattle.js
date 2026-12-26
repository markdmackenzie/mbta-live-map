// Seattle: Link and King County Metro via OneBusAway, the Link car art and line numbers.
// Loaded by index.html only when this city is chosen. It may use the page's shared helpers and state.
registerCity((()=>{
/* ================= Seattle ================= */
// Data: OneBusAway Puget Sound. The rest of the app was written against the MBTA's JSON format, so get() takes the
// same request paths and returns the same shapes, built from OneBusAway responses.
const OBA='https://api.pugetsound.onebusaway.org/api/where/';
const OBA_KEY='TEST'; // shared public test key, heavily throttled; replace with a personal key
const RAIL_IDS=['40_100479','40_2LINE'],BUS_AGENCIES=['1','23','40']; // King County Metro, Seattle Streetcar, Sound Transit
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let obaGate=Promise.resolve();
async function oba(path){
  for(let tries=0;;tries++){
    const turn=obaGate;obaGate=turn.then(()=>sleep(OBA_KEY==='TEST'?1100:100));await turn; // requests leave one at a time
    let r=null;try{r=await fetch(OBA+path+(path.includes('?')?'&':'?')+'key='+OBA_KEY)}catch(e){} // a throttled reply can arrive unreadable
    let j=null;if(r?.ok)j=await r.json();
    const code=j?j.code:r?r.status:429;
    if(code===429){if(tries>=5)throw new Error('rate');await sleep(1500+tries*1000);continue}
    if(code!==200||!j?.data)throw new Error('HTTP '+code);
    return j.data;
  }
}
const platforms={}; // station id -> its platform ids
const memo=new Map(); // path -> {t, p}
function cached(path,ms){
  const c=memo.get(path);if(c&&performance.now()-c.t<ms)return c.p;
  const p=oba(path);memo.set(path,{t:performance.now(),p});p.catch(()=>memo.delete(path));return p;
}
const byId=list=>Object.fromEntries((list||[]).map(o=>[o.id,o]));
const q1=id=>encodeURIComponent(id);
// route shapes and stops change rarely: keep them for a day so a reload costs no requests
async function routeStops(id){
  const k='seaRoute1:'+id;
  try{const c=JSON.parse(store.get(k)||'null');if(c&&Date.now()-c.at<864e5)return c.d}catch(e){}
  const data=await cached('stops-for-route/'+q1(id)+'.json?includePolylines=true',36e5);
  const stops=byId(data.references.stops);
  const d=(data.entry.stopGroupings[0]?.stopGroups||[]).map(g=>({dir:+g.id||0,name:g.name.name,
    lines:g.polylines.map(p=>p.points),
    stops:g.stopIds.map(i=>stops[i]).filter(Boolean).map(s=>({id:s.id,pid:s.parent||s.id,name:s.name,lat:s.lat,lon:s.lon}))}));
  store.set(k,JSON.stringify({at:Date.now(),d}));return d;
}
function encode(ll){let pa=0,po=0,o='';const put=v=>{v=v<0?~(v<<1):v<<1;while(v>=32){o+=String.fromCharCode((32|(v&31))+63);v>>=5}o+=String.fromCharCode(v+63)};
  for(const[a,b]of ll){const x=Math.round(a*1e5),y=Math.round(b*1e5);put(x-pa);put(y-po);pa=x;po=y}return o}
const longest=lines=>lines.map(decode).sort((a,b)=>b.length-a.length)[0];
const stopObj=s=>({type:'stop',id:s.id,attributes:{name:s.name,latitude:s.lat,longitude:s.lon},relationships:{parent_station:{data:{id:s.pid||s.parent||s.id}}}});
async function routePatterns(ids){
  const data=[],included=[];
  for(const id of ids){
    const groups=await routeStops(id);
    // Link's direction 0 comes as one clean line; direction 1 comes in pieces, so it is direction 0 reversed
    const main=RAIL_IDS.includes(id)?longest(groups.find(g=>g.dir===0).lines):null;
    for(const g of groups){
      const shapes=main?[g.dir===0?main:[...main].reverse()]:g.lines.map(decode);
      shapes.forEach((ll,n)=>{
        const key=id+'|'+g.dir+'|'+n;
        data.push({relationships:{route:{data:{id}},representative_trip:{data:{id:key}}},attributes:{direction_id:g.dir,typicality:1,canonical:true}});
        included.push({type:'trip',id:key,relationships:{shape:{data:{id:key}},stops:{data:g.stops.map(s=>({id:s.id}))}}},
          {type:'shape',id:key,attributes:{polyline:encode(ll)}});
      });
      included.push(...g.stops.map(stopObj));
    }
  }
  return {data,included};
}
function vehicleOf(st,trips,fallbackRoute){
  if(!st||!st.predicted||!st.vehicleId||!st.position)return null; // scheduled-only trips have no real position
  const t=trips[st.activeTripId],route=t?.routeId||fallbackRoute;if(!route)return null;
  const stopped=st.nextStopTimeOffset===0||Math.abs(st.closestStopTimeOffset)<=5;
  return {id:st.vehicleId,attributes:{latitude:st.position.lat,longitude:st.position.lon,bearing:(450-(st.orientation||0))%360,
      direction_id:t?+t.directionId:0,current_status:stopped?'STOPPED_AT':'IN_TRANSIT_TO'},
    relationships:{route:{data:{id:route}},trip:{data:{id:st.activeTripId}},stop:{data:{id:st.nextStop}}}};
}
async function routeVehicles(ids){
  const out=new Map();
  for(const id of ids){
    const d=await cached('trips-for-route/'+q1(id)+'.json?includeStatus=true&includeSchedule=false',5000),trips=byId(d.references.trips);
    for(const x of d.list){const v=vehicleOf(x.status,trips,x.status?.activeTripId===x.tripId?id:null);if(v)out.set(v.id,v)}
  }
  return {data:[...out.values()]};
}
// Service alerts ride along in OneBusAway's replies ("situations"), so they cost no extra requests
let busSituations=[];
const SEVERITY={severe:3,verySevere:3,normal:2,slight:1,verySlight:1};
async function alerts(routes,buses){
  let list=buses?busSituations:[];
  for(const id of routes)list=list.concat((await cached('trips-for-route/'+q1(id)+'.json?includeStatus=true&includeSchedule=false',60000)).references.situations||[]);
  const now=Date.now(),want=a=>buses?a.routeId?!RAIL_IDS.includes(a.routeId):BUS_AGENCIES.includes(a.agencyId):routes.includes(a.routeId);
  const data=list.filter(x=>(x.allAffects||[]).some(want)&&(!x.activeWindows?.length||x.activeWindows.some(w=>(!w.from||w.from<=now)&&(!w.to||w.to>=now))))
    .map(x=>({id:x.id,attributes:{header:x.summary?.value||x.description?.value||'',severity:SEVERITY[x.severity]||0,service_effect:'Alert'}}));
  return {data};
}
async function busVehicles(){
  const out=new Map(),sit=new Map();let ok=0;
  for(const a of BUS_AGENCIES){
    try{
      const d=await oba('vehicles-for-agency/'+a+'.json'),trips=byId(d.references.trips);ok++;
      for(const x of d.references.situations||[])sit.set(x.id,x);
      for(const x of d.list){const v=vehicleOf(x.tripStatus,trips,null);if(v)out.set(v.id,v)}
    }catch(e){if(a==='1')throw e}
  }
  busSituations=[...sit.values()];
  return {data:[...out.values()]};
}
async function busList(){
  const data=[];
  for(const a of BUS_AGENCIES){
    const d=await cached('routes-for-agency/'+a+'.json',36e5);
    for(const r of d.list){
      if(!(r.type===3||a==='23'))continue;
      const short=a==='23'?(r.id==='23_100340'?'SLU':r.id==='23_102638'?'FH':r.shortName):r.shortName;
      data.push({id:r.id,attributes:{short_name:short,long_name:a==='23'?r.shortName:r.longName||r.description||'',direction_destinations:[]}});
    }
  }
  return {data};
}
const iso=ms=>ms?new Date(ms).toISOString():null;
async function tripPredictions(id){
  const d=await cached('trip-details/'+q1(id)+'.json',8000),e=d.entry,st=e.status,dev=st?.predicted?st.scheduleDeviation:0;
  const day=e.serviceDate||st?.serviceDate;
  const data=(e.schedule?.stopTimes||[]).map(s=>({attributes:{arrival_time:iso(day+(s.arrivalTime+dev)*1000),departure_time:iso(day+(s.departureTime+dev)*1000),schedule_relationship:''},relationships:{stop:{data:{id:s.stopId}}}}));
  return {data,included:d.references.stops.map(stopObj)};
}
async function trips(ids){
  const data=[],included=[];
  for(const id of ids){
    let d;try{d=await cached('trip-details/'+q1(id)+'.json',8000)}catch(e){if(e.message==='rate')throw e;continue}
    const t=d.references.trips.find(x=>x.id===id),times=d.entry.schedule?.stopTimes||[];if(!t?.shapeId||!times.length)continue;
    const shape=await cached('shape/'+q1(t.shapeId)+'.json',36e5);
    data.push({id,attributes:{headsign:t.tripHeadsign,direction_id:+t.directionId},relationships:{route:{data:{id:t.routeId}},shape:{data:{id:t.shapeId}},stops:{data:times.map(s=>({id:s.stopId}))}}});
    included.push({type:'shape',id:t.shapeId,attributes:{polyline:shape.entry.points}},...d.references.stops.map(stopObj));
  }
  return {data,included};
}
// next arrivals at some platforms: live ones for /predictions, the timetable for /schedules
async function arrivals(stopIds,routes,live){
  const want=new Set(routes),data=[],included=[];
  for(const stop of stopIds.flatMap(i=>platforms[i]?[...platforms[i]]:[i])){
    const d=await cached('arrivals-and-departures-for-stop/'+q1(stop)+'.json?minutesBefore=2&minutesAfter=180',9000),refs=byId(d.references.trips);
    for(const a of d.entry.arrivalsAndDepartures){
      if(!want.has(a.routeId)||(live&&!a.predicted))continue;
      const arr=live?a.predictedArrivalTime||a.scheduledArrivalTime:a.scheduledArrivalTime,
        dep=live?a.predictedDepartureTime||a.scheduledDepartureTime:a.scheduledDepartureTime;
      const ends=a.totalStopsInTrip&&a.stopSequence>=a.totalStopsInTrip-1;
      data.push({attributes:{arrival_time:iso(arr),departure_time:ends?null:iso(dep),direction_id:+(refs[a.tripId]?.directionId||0),schedule_relationship:''},
        relationships:{route:{data:{id:a.routeId}},trip:{data:{id:a.tripId}}}});
      included.push({type:'trip',id:a.tripId,attributes:{headsign:a.tripHeadsign}});
    }
  }
  return {data,included};
}
// Seattle: southbound Link cars wear their line number where the 1 and 2 Lines share track, from the north end to
// International District. "Southbound" is read from the order of the track's stops, not from the feed's direction number.
function linkNumber(v,p){
  const P=p.pat;if(!P)return null;
  if(P.southbound===undefined){
    const names=(P.stopIds||[]).map(i=>stopInfo[i]?.name),a=names.indexOf('Westlake'),b=names.indexOf("Int'l Dist/Chinatown");
    P.southbound=a>=0&&b>a;
  }
  return P.southbound&&inSpan(p,v.route===RAIL_IDS[1]?'L2':'L1','Lynnwood City Center',"Int'l Dist/Chinatown")?{t:v.route===RAIL_IDS[1]?'2':'1',left:true}:null;
}
// Link light rail car, drawn after a photo of the real thing: white body, black windows, two dark articulation joints
// around a short middle section, navy skirt with a teal wave. Both lines share the livery, so the roof edge carries the
// line colour. No Sound Transit or Link logos. Same 236x62 box and body position as carSVG.
function linkSVG(line,stopped){
  const WHITE='#FAFBFC',NAVY='#0E3A6B',TEAL='#14918F',D='#1C2228',G='#B9BFC5',LIT='#FFE19A',J='#2B3036',EDGE='#59626B';
  const body='M26 6H180Q190 7 196 26V46Q196 50 192 50H8Q4 50 4 46V26Q10 7 26 6Z';
  let b=`<defs><clipPath id="c"><path d="${body}"/></clipPath></defs><path d="M34 6V1H66V6ZM92 6V2H108V6ZM134 6V1H172V6Z" fill="#4A5158"/><g clip-path="url(#c)"><rect x="0" y="4" width="200" height="48" fill="${WHITE}"/><rect x="0" y="4" width="200" height="8" fill="${line}"/>`;
  // wave: a teal crest with navy under it
  b+=`<path d="M0 34Q12 41 24 37T50 36T76 35T102 37T128 35T154 36T180 34T200 34V52H0Z" fill="${TEAL}"/><path d="M0 41Q14 47 28 43T56 42T84 41T112 43T140 41T168 42T200 40V52H0Z" fill="${NAVY}"/>`;
  for(const [x,w] of [[23,11],[52,10],[93,14],[138,10],[166,11]])b+=`<rect x="${x}" y="16" width="${w}" height="15" rx="1.5" fill="${D}"/>`;
  b+=`<path d="M9 27Q11 18 18 16V31H9Z" fill="${D}"/><path d="M182 16Q189 18 192 30H182Z" fill="${D}"/>`; // cab windows
  for(const d of [36,64,122,150])b+=stopped?`<rect x="${d-2}" y="14" width="16" height="36" fill="${LIT}"/><path d="M${d-4} 14h4v36h-4zM${d+12} 14h4v36h-4z" fill="${G}" stroke="${EDGE}" stroke-width="1"/>`
    :`<rect x="${d}" y="14" width="13" height="36" fill="none" stroke="${G}" stroke-width="2"/><path d="M${d+2} 17h3.5v17h-3.5zM${d+7.5} 17h3.5v17h-3.5z" fill="${D}"/>`;
  b+=`<path d="M80 4h8v48h-8zM112 4h8v48h-8z" fill="${J}"/></g><path d="${body}" fill="none" stroke="${EDGE}" stroke-width="2.5"/><rect x="188" y="37" width="6" height="5" rx="1.5" fill="#FFF4C2" stroke="${EDGE}" stroke-width="1"/>`;
  if(!stopped)b=`<g transform="translate(7 0) skewX(-8)">${b}</g><g stroke="#8A8F96" stroke-width="4" stroke-linecap="round"><path d="M-14 17H-2M-16 27H-2M-12 37H-2"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-18 0 236 62" width="236" height="62"><path d="M24 50a8 8 0 0 0 16 0zM42 50a8 8 0 0 0 16 0zM92 50a8 8 0 0 0 16 0zM142 50a8 8 0 0 0 16 0zM160 50a8 8 0 0 0 16 0z" fill="#1d1f22"/>${b}</svg>`;
}
function linkSmall(fam,L,h,st){ // the same livery reduced for marker steps 5 and 6
  const x=f=>-L/2+L*f,y=f=>-h/2+h*f,r=h*.45;
  const body=`M${x(0)+r} ${y(0)}H${L/2-r}Q${L/2} ${y(0)} ${L/2} ${y(.55)}V${y(1)}H${x(0)}V${y(.55)}Q${x(0)} ${y(0)} ${x(0)+r} ${y(0)}Z`;
  let g=`<path d="${body}" fill="#FAFBFC"/><rect x="${x(.06)}" y="${y(0)}" width="${L*.88}" height="${h*.2}" fill="${fam.c}"/><rect x="${x(0)}" y="${y(.66)}" width="${L}" height="${h*.12}" fill="#14918F"/><rect x="${x(0)}" y="${y(.76)}" width="${L}" height="${h*.24}" fill="#0E3A6B"/>`;
  for(const [a,w] of [[.1,.26],[.46,.08],[.64,.26]])g+=`<rect x="${x(a)}" y="${y(.3)}" width="${L*w}" height="${h*.3}" fill="#1C2228"/>`;
  for(const a of [.39,.58])g+=`<rect x="${x(a)}" y="${y(0)}" width="${L*.035}" height="${h}" fill="#2B3036"/>`;
  if(st)for(const a of [.2,.74])g+=`<rect x="${x(a)}" y="${y(.25)}" width="${L*.08}" height="${h*.75}" fill="#FFE19A" stroke="#59626B" stroke-width="${Math.max(.4,h*.05)}"/>`;
  g+=`<path d="${body}" fill="none" stroke="#59626B" stroke-width="${Math.max(.6,h*.06)}"/><circle cx="${L/2-h*.15}" cy="${h*.25}" r="${Math.max(.6,h*.09)}" fill="#FFF4C2"/>`;
  return st?g:`<g transform="skewX(-9)">${g}</g>`;
}
// Where the two Link lines share track, each is drawn half a line width to its own side: 1 Line west, 2 Line east.
function markShared(){
  for(const p of patterns){
    const others=patterns.filter(o=>o.fam!==p.fam),side=p.fam.id==='L1'?-1:1;
    const near=p.pts.map(([x,y])=>others.some(o=>nearest(o,x,y).d<40));
    p.runs=[];
    for(let a=0,i=1;i<p.pts.length;i++){
      const sh=near[i-1]&&near[i];
      if(i===p.pts.length-1||(near[i]&&near[i+1])!==sh){p.runs.push({a,b:i,off:sh?side*(p.pts[i][1]>p.pts[a][1]?1:-1)*.65:0});a=i}
    }
  }
}
const SEA={
  id:'sea',name:'Sound Transit',tz:'America/Los_Angeles',agency:'the data feed',rail:false,subwayLabel:'Link',busMs:30000,seenStore:'seaAlertsSeen',
  dataCredit:'Train, bus and alert data: Sound Transit and King County Metro, via <a href="https://onebusaway.org" target="_blank" rel="noopener">OneBusAway</a>',
  notAffiliated:'Not affiliated with or endorsed by Sound Transit or King County Metro.',
  lineName:r=>famOf[r]&&famOf[r]!==BUS?famOf[r].name:'Bus '+busName(r),
  famName:id=>FAM.find(f=>f.id===id)?.name||id,
  tagOf:r=>famOf[r]&&famOf[r]!==BUS?famOf[r].name.replace(' Line',''):'',
  skipBus:r=>!busNames[r], // the bus feed includes Link trains
  letter:linkNumber,tinyDots:true,carArt:linkSVG,carSmall:linkSmall,doors:[42,70,128,156],cars:true,lat0:47.6,lon0:-122.32,keyStore:'seaKey',builtInKey:'',hiddenStore:'seaHidden',
  credit:'Transit data: Sound Transit and King County Metro via OneBusAway',loading:'Loading Link lines and stations…',
  noTrains:'No trains are reporting right now. Link runs from about 5 AM to 1 AM.',
  fam:[
    {id:'L1',name:'1 Line',c:'#28813F',routes:['40_100479']},
    {id:'L2',name:'2 Line',c:'#007CAD',routes:['40_2LINE']}
  ],
  pollMs:()=>10000,
  async get(path){
    const u=new URL(path,'https://x/'),p=u.pathname,f=n=>(u.searchParams.get('filter['+n+']')||'').split(',').filter(Boolean);
    if(p==='/route_patterns')return routePatterns(f('route'));
    if(p==='/vehicles')return f('route_type').length?busVehicles():routeVehicles(f('route'));
    if(p==='/routes'){
      if(f('type').length)return busList();
      const data=[];for(const id of f('id')){const g=await routeStops(id),to=[];g.forEach(x=>to[x.dir]=x.name);data.push({id,attributes:{direction_names:[],direction_destinations:to}})}
      return {data};
    }
    if(p==='/trips')return trips(f('id'));
    if(p==='/alerts')return alerts(f('route'),f('route_type').includes('3'));
    if(p==='/predictions'&&f('trip').length)return tripPredictions(f('trip')[0]);
    return arrivals(f('stop'),f('route'),p==='/predictions');
  },
  all(){return FAM.flatMap(f=>f.routes).join(',')},
  async loadRail(){},
  async load(){
    const rp=await this.get('/route_patterns?filter[route]='+this.all());
    const inc={};rp.included.forEach(o=>inc[o.type+':'+o.id]=o);
    const st={},pats=[];
    for(const p of rp.data){
      const route=p.relationships.route.data.id,fam=famOf[route],trip=inc['trip:'+p.relationships.representative_trip.data.id];
      pats.push(Object.assign(makePattern(route,p.attributes.direction_id,decode(inc['shape:'+trip.relationships.shape.data.id].attributes.polyline)),{stopIds:trip.relationships.stops.data.map(s=>s.id)}));
      for(const s of trip.relationships.stops.data){
        const so=inc['stop:'+s.id],pid=so.relationships.parent_station.data.id;
        stopInfo[so.id]={pid,name:so.attributes.name};
        const e=st[pid]||(st[pid]={name:so.attributes.name,la:0,lo:0,n:0,fams:new Set(),ids:new Set()});e.ids.add(pid);(platforms[pid]||=new Set()).add(so.id);
        e.la+=so.attributes.latitude;e.lo+=so.attributes.longitude;e.n++;e.fams.add(fam.id);
      }
    }
    const sts=Object.values(st).map(e=>{const la=e.la/e.n,lo=e.lo/e.n,[x,y]=proj(la,lo);return {name:e.name,ids:[...e.ids],x,y,w:merc(la,lo),fams:[...e.fams],bus:false,xfer:false}});
    const merged=[];for(const s of sts){const m=merged.find(o=>o.name===s.name&&Math.hypot(o.x-s.x,o.y-s.y)<250);if(m){m.ids.push(...s.ids);m.fams=[...new Set([...m.fams,...s.fams])]}else merged.push(s)}
    merged.forEach(s=>s.both=s.fams.length>1);
    patterns=pats;stations=merged;finishStatic();markShared();
  },
  async fetchLive(){return (await this.get('/vehicles?filter[route]='+this.all())).data},
  snap(route,dir,x,y,prevPat){
    let cands=patterns.filter(p=>p.route===route&&p.dir===dir);
    if(!cands.length)cands=patterns.filter(p=>p.route===route);
    let best=null;
    for(const p of cands){const r=nearest(p,x,y);if(!best||r.d<best.d)best={pat:p,...r}}
    if(prevPat&&best&&prevPat!==best.pat&&cands.includes(prevPat)){const r=nearest(prevPat,x,y);if(r.d<best.d+20)best={pat:prevPat,...r}}
    const lim=famOf[route]?.id==='Silver'?80:400; // farther than this, a bus is drawn where it reports
    return best&&best.d<lim?best:null;
  },
  ingest(list,now){
    const seen=new Set();
    for(const d of list){
      const A=d.attributes,route=d.relationships.route?.data?.id;if(!famOf[route]||A.latitude==null)continue;
      const [x,y]=proj(A.latitude,A.longitude);
      const old=vehicles.get(d.id);
      const sn=this.snap(route,A.direction_id,x,y,old?.anim?.pat);
      // Guard against momentary bad GPS. A reading is suspect if it is farther from the last good one than 300 m plus
      // 35 m/s, or newly off the route. A vehicle already on screen stays put until that repeats. Buses can detour, so
      // one that stays off route is drawn where it reports. Trains can't, so theirs fades out on the 3rd reading.
      const bus=famOf[route].id==='Silver';
      const rail=famOf[route].id==='Rail';
      const jump=old?.fix&&Math.hypot(x-old.fix.x,y-old.fix.y)>(rail?600+.045*(now-old.fix.t):300+.035*(now-old.fix.t));
      if(old&&!old.gone&&(jump||(!sn&&!(bus&&old.off)))){
        old.badSince=old.badSince||now;
        if(now-old.badSince<(!sn&&!bus?19000:8000)){seen.add(d.id);continue}
      }else if(old)old.badSince=0;
      if(!sn&&!bus)continue; // a train off its track (bad GPS or a yard move): not drawn
      seen.add(d.id);
      const wang=((A.bearing||0)-90)*Math.PI/180;
      // The feed's STOPPED_AT often lags behind a departing train, so doors open only when the
      // train is reported stopped, is within a platform length of one of its stations, and its
      // reported position hasn't moved since the last update.
      let moved=false;
      let ref=old?.ref||{x,y},movedAt=old?.movedAt||0;
      if(Math.hypot(x-ref.x,y-ref.y)>15){ref={x,y};movedAt=now}
      moved=movedAt>0&&now-movedAt<9000;
      const famId=famOf[route].id,near=stations.some(s=>s.fams.includes(famId)&&Math.hypot(s.x-x,s.y-y)<(rail?250:150));
      const info={id:d.id,route,dir:A.direction_id,trip:d.relationships.trip?.data?.id,stop:d.relationships.stop?.data?.id,ref,movedAt,badSince:0,off:!sn,fix:{x,y,t:now},stopped:A.current_status==='STOPPED_AT'&&near&&!moved};
      if(!old){
        const anim=sn?{pat:sn.pat,s0:sn.s,s1:sn.s,t0:now,dur:0}:{x0:x,y0:y,x1:x,y1:y,wang,t0:now,dur:0};
        vehicles.set(d.id,{...info,anim,born:now,changed:now,gone:0});continue;
      }
      const c=curPos(old,now);let anim;
      if(sn&&old.anim.pat===sn.pat&&Math.abs(sn.s-old.anim.s1)<1)anim=old.anim;
      else if(sn&&c.pat===sn.pat&&Math.abs(sn.s-c.s)<4000){anim={pat:sn.pat,s0:c.s,s1:sn.s,t0:now,dur:Math.min(Math.max(now-(old.changed||0),pollMs),10000)};old.changed=now}
      else{
        const tx=sn?at(sn.pat,sn.s):{x,y};
        const far=Math.hypot(tx.x-c.x,tx.y-c.y)>2500;
        if(sn)anim={pat:sn.pat,s0:sn.s,s1:sn.s,t0:now,dur:0,...(far?{}:{blendFrom:c,blendDur:Math.min(pollMs,4000)})};
        else anim={x0:far?x:c.x,y0:far?y:c.y,x1:x,y1:y,wang,t0:now,dur:far?0:pollMs};
      }
      Object.assign(old,info,{anim,gone:0});
    }
    for(const [id,v] of vehicles)if(!v.bus&&!seen.has(id)&&!v.gone)v.gone=now;
  }
};
return SEA;
})());
