// Seattle: Link, King County Metro and Washington State Ferries via OneBusAway, the Link car art and line numbers.
// Loaded by index.html only when this city is chosen. It may use the page's shared helpers and state.
registerCity((()=>{
/* ================= Seattle ================= */
// Data: OneBusAway Puget Sound. The rest of the app was written against the MBTA's JSON format, so get() takes the
// same request paths and returns the same shapes, built from OneBusAway responses.
const OBA='https://api.pugetsound.onebusaway.org/api/where/';
const OBA_KEY='TEST'; // shared public test key, heavily throttled; replace with a personal key
const WSF_CODE='825067da-6a23-4fc8-8f88-8ca497adb45d'; // Marco: your WSDOT access code goes between the quotes. Blank: boats come from OneBusAway.
const RAIL_IDS=['40_100479','40_2LINE'];
// Bus agencies and where each runs [south, west, north, east], from the feed's agencies-with-coverage. A company's buses
// are only downloaded while the map view reaches its area, to save phone data. Kitsap's east edge is pulled back from
// the Seattle waterfront (-122.34, its fast ferry dock) to its own side of the Sound.
const AREAS={
  '1':[47.18,-122.51,47.87,-121.78], // King County Metro
  '23':[47.59,-122.34,47.63,-122.31], // Seattle Streetcar
  '40':[47.09,-122.64,47.98,-122.01], // Sound Transit
  '29':[47.61,-122.39,48.28,-121.60], // Community Transit
  '3':[47.06,-122.63,47.39,-122.21], // Pierce Transit
  '97':[47.87,-122.31,48.01,-122.18], // Everett Transit
  '20':[47.41,-122.86,47.86,-122.46], // Kitsap Transit
  '19':[46.93,-122.98,47.17,-122.48]}; // Intercity Transit
const BUS_AGENCIES=Object.keys(AREAS).sort((a,b)=>(b==='1')-(a==='1')); // Metro first
const OTHERS={'29':'Community Transit','3':'Pierce Transit','97':'Everett Transit','20':'Kitsap Transit','19':'Intercity Transit'}; // named in search, where route numbers repeat
const inView=()=>{const v=map.getBounds();return BUS_AGENCIES.filter(a=>{const [s,w,n,e]=AREAS[a];return v.intersects([[s,w],[n,e]])})};
let asked=new Set(); // the agencies in the latest bus download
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
// Washington State Ferries (agency 95). The feed lists each direction of a crossing as its own route ("A - B" and
// "B - A"), so track and docks are fetched once per crossing and mirrored. Loaded the first time they're wanted, busiest
// first, and each crossing is drawn as it arrives (the shared key allows about one request a second).
const FERRY='95',BUSY=['Seattle','Edmonds','Mukilteo','Fauntleroy'];
// The feed names boats only by number. These are WSF's vessel numbers (wsdot.com/ferries/vesselwatch).
const BOATS={1:'Cathlamet',2:'Chelan',15:'Issaquah',17:'Kaleetan',18:'Kitsap',19:'Kittitas',25:'Puyallup',28:'Sealth',30:'Spokane',32:'Tacoma',
  33:'Tillikum',36:'Walla Walla',37:'Wenatchee',38:'Yakima',52:'Kennewick',65:'Chetzemoka',66:'Salish',68:'Tokitae',69:'Samish',74:'Chimacum',75:'Suquamish'};
const behind={}; // boat id -> seconds behind its timetable, from the latest reply
const ferry={}; // route id -> {from, to, dir, names}
const docks={}; // stop id -> [x, y]
const drawn=new Set(); // ferry route ids already on the map
let ferryLoad=null,ferrySituations=[],lastBoats=[],boatsAt=0;
const runs={}; // boat id -> the leg WSF says it is on; a docked boat has its scheduled departure, one under way its live arrival
async function loadFerries(){
  const fam=FAM.find(f=>f.id==='Ferry');
  const list=(await cached('routes-for-agency/'+FERRY+'.json',36e5)).list;
  const crossings={};
  for(const r of list){
    const [from,to]=r.longName.split(' - ');if(!to)continue;
    ferry[r.id]={from,to};famOf[r.id]=fam;
    (crossings[[from,to].sort().join('|')]||=[]).push(r.id);
  }
  fam.routes=Object.keys(ferry);
  try{await ferryVehicles()}catch(e){} // ask for the boats ahead of the 19 track requests, which would otherwise queue first
  poll(); // boats can show before their routes are drawn
  const rank=k=>{const i=BUSY.findIndex(n=>k.split('|').includes(n));return i<0?BUSY.length:i};
  for(const key of Object.keys(crossings).sort((a,b)=>rank(a)-rank(b))){
    const ids=crossings[key];if(ids.every(id=>drawn.has(id)))continue;
    const first=ids[0],g=(await routeStops(first))[0];if(!g||!g.lines.length||g.stops.length<2)continue;
    const line=longest(g.lines),added=[];
    for(const id of ids){
      const mirror=ferry[id].from!==ferry[first].from;
      const ll=mirror?[...line].reverse():line,stops=mirror?[...g.stops].reverse():g.stops;
      const a=stops[0],z=stops[stops.length-1];
      // boards have two columns: west and east, or south and north for a crossing that runs mostly up and down
      const dLat=z.lat-a.lat,dLon=(z.lon-a.lon)*Math.cos(a.lat*Math.PI/180),upDown=Math.abs(dLat)>2*Math.abs(dLon);
      Object.assign(ferry[id],{dir:(upDown?dLat>0:dLon>0)?1:0,names:upDown?['Southbound','Northbound']:['Westbound','Eastbound']});
      railStops[id]=new Set(stops.map(s=>s.pid));
      added.push(Object.assign(makePattern(id,ferry[id].dir,ll),{stopIds:stops.map(s=>s.id)}));
      drawn.add(id);
    }
    const sts=[];
    for(const s of g.stops){
      stopInfo[s.id]={pid:s.pid,name:s.name};(platforms[s.pid]||=new Set()).add(s.id);
      const [x,y]=proj(s.lat,s.lon);docks[s.id]=[x,y];
      if(![...stations,...sts].some(o=>o.ids.includes(s.pid)))sts.push({name:s.name,ids:[s.pid],x,y,w:merc(s.lat,s.lon),fams:['Ferry'],bus:false,xfer:false,both:false});
    }
    patterns=[...added,...patterns];stations=[...stations,...sts];finishStatic(); // added first, so it draws underneath
  }
}
// WSF's own vessel positions. It answers as JSONP (a script that calls us back), so no relay is needed.
function wsfLocations(){
  return new Promise((done,fail)=>{
    const name='wsf'+Date.now()+Math.floor(Math.random()*1e4),js=document.createElement('script');
    const end=()=>{clearTimeout(t);js.remove();window[name]=()=>{delete window[name]}}; // a late reply is ignored
    const t=setTimeout(()=>{end();fail(new Error('WSF timed out'))},10000);
    window[name]=d=>{end();done(d)};
    js.onerror=()=>{end();fail(new Error('WSF unreachable'))};
    js.src='https://www.wsdot.wa.gov/Ferries/API/Vessels/rest/vessellocations?apiaccesscode='+encodeURIComponent(WSF_CODE)+'&callback='+name;
    document.head.appendChild(js);
  });
}
const plain=n=>String(n||'').toLowerCase().replace(/[^a-z]/g,'');
const sameDock=(a,b)=>{a=plain(a);b=plain(b);return !!a&&!!b&&(a.startsWith(b)||b.startsWith(a))};
// the feed's route for the crossing a boat is on: both docks if it names both, else one it is leaving or touching
function crossing(from,to){
  const ids=Object.keys(ferry);
  return ids.find(id=>sameDock(ferry[id].from,from)&&sameDock(ferry[id].to,to))
    ||ids.find(id=>sameDock(ferry[id].from,from))||ids.find(id=>sameDock(ferry[id].to,from))||ids[0];
}
const wsfTime=t=>+(/\d+/.exec(t||'')?.[0]||0); // "/Date(1798407000000-0800)/"
function wsfBoats(list){
  const out=[];
  for(const b of list){
    // in service and heard from in the last 3 minutes: never an old position
    if(!b.InService||b.Latitude==null||Date.now()-wsfTime(b.TimeStamp)>180000)continue;
    const route=crossing(b.DepartingTerminalName,b.ArrivingTerminalName),id=FERRY+'_'+b.VesselID;
    const left=wsfTime(b.LeftDock),due=wsfTime(b.ScheduledDeparture);
    behind[id]=left&&due?(left-due)/1000:null;
    runs[id]={from:b.DepartingTerminalName,to:b.ArrivingTerminalName,atDock:!!b.AtDock,due:b.AtDock?due:0,eta:b.AtDock?0:wsfTime(b.Eta)};
    const next=patterns.find(p=>p.route===route)?.stopIds.find(s=>sameDock(stopInfo[s]?.name,b.AtDock?b.DepartingTerminalName:b.ArrivingTerminalName));
    out.push({id,attributes:{latitude:b.Latitude,longitude:b.Longitude,bearing:b.Heading,
        direction_id:ferry[route]?.dir||0,current_status:b.AtDock?'STOPPED_AT':'IN_TRANSIT_TO'},
      relationships:{route:{data:{id:route}},stop:{data:{id:next}}}});
  }
  return out;
}
// A boat's reported position is used as it is: the feed's estimate along the route can be kilometres out on open water.
// Only boats on a predicted trip are shown.
async function ferryVehicles(){
  if(WSF_CODE){
    // OneBusAway is still asked now and then for its ferry service alerts, without holding up the boats
    cached('vehicles-for-agency/'+FERRY+'.json',60000).then(d=>{ferrySituations=d.references.situations||[]}).catch(()=>{});
    return wsfBoats(await wsfLocations());
  }
  const d=await cached('vehicles-for-agency/'+FERRY+'.json',5000),trips=byId(d.references.trips),out=[];
  ferrySituations=d.references.situations||[];
  for(const x of d.list){
    const st=x.tripStatus,route=trips[st?.activeTripId]?.routeId;
    if(!st?.predicted||!x.location||!ferry[route])continue;
    behind[x.vehicleId]=st.scheduleDeviation;
    const [px,py]=proj(x.location.lat,x.location.lon),docked=Object.values(docks).some(([a,b])=>Math.hypot(a-px,b-py)<300);
    out.push({id:x.vehicleId,attributes:{latitude:x.location.lat,longitude:x.location.lon,bearing:(450-(st.orientation||0))%360,
        direction_id:ferry[route].dir||0,current_status:docked?'STOPPED_AT':'IN_TRANSIT_TO'},
      relationships:{route:{data:{id:route}},trip:{data:{id:st.activeTripId}},stop:{data:{id:st.nextStop}}}});
  }
  return out;
}
function ferryAlerts(){ // they arrive with the boat positions
  const now=Date.now();
  return {data:ferrySituations.filter(x=>!x.activeWindows?.length||x.activeWindows.some(w=>(!w.from||w.from<=now)&&(!w.to||w.to>=now)))
    .map(x=>({id:x.id,attributes:{header:x.summary?.value||x.description?.value||'',severity:SEVERITY[x.severity]||0,service_effect:'Alert'}}))};
}
const busShort=r=>r.agencyId==='23'?(r.id==='23_100340'?'SLU':r.id==='23_102638'?'FH':r.shortName):r.shortName;
const isBus=r=>r.type===3||r.agencyId==='23';
async function busVehicles(){
  const out=new Map(),sit=new Map(),list=inView();let ok=0,failed=null;
  asked=new Set(list);
  for(const a of list){
    try{
      const d=await oba('vehicles-for-agency/'+a+'.json'),trips=byId(d.references.trips);
      for(const r of d.references.routes||[])if(isBus(r))busNames[r.id]=busShort(r)||r.id; // numbers for agencies first seen now
      for(const x of d.references.situations||[])sit.set(x.id,x);
      for(const x of d.list){const v=vehicleOf(x.tripStatus,trips,null);if(v)out.set(v.id,v)}
      ok++;
    }catch(e){if(a==='1')throw e;failed=e}
  }
  if(failed&&!ok)throw failed;
  busSituations=[...sit.values()];
  return {data:[...out.values()]};
}
async function busList(){
  const data=[];
  for(const a of BUS_AGENCIES){
    const d=await cached('routes-for-agency/'+a+'.json',36e5);
    for(const r of d.list){
      if(!isBus({...r,agencyId:a}))continue;
      const short=busShort({...r,agencyId:a}),long=a==='23'?r.shortName:r.longName||r.description||'';
      data.push({id:r.id,attributes:{short_name:short,long_name:[OTHERS[a],long].filter(Boolean).join(' \u00b7 '),direction_destinations:[]}});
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
      if(ferry[a.routeId])data[data.length-1].attributes.direction_id=ferry[a.routeId].dir||0;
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
// Washington State Ferries, drawn from a side view of the MV Wenatchee: double-ended, so it reads right either way round.
// Full detail at the two closest zooms, where it is also longer than a train; simpler shapes farther out.
const WSF_ART=`<path d="M255 500L261 440H267L273 500Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.5"/><path d="M264 440V424M248 450H280M252 466H276M255 500L267 466M273 500L261 466" fill="none" stroke="#55646B" stroke-width="2.4"/><rect x="258" y="444" width="12" height="5" rx="2" fill="#55646B"/><path d="M196 512L170 496" fill="none" stroke="#55646B" stroke-width="2.4"/><path d="M781 500L787 440H793L799 500Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.5"/><path d="M790 440V424M774 450H806M778 466H802M781 500L793 466M799 500L787 466" fill="none" stroke="#55646B" stroke-width="2.4"/><rect x="784" y="444" width="12" height="5" rx="2" fill="#55646B"/><path d="M858 512L884 496" fill="none" stroke="#55646B" stroke-width="2.4"/><path d="M455 505L462 474H528L537 505Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.5"/><rect x="462" y="464" width="66" height="11" rx="3" fill="#1D2529"/><path d="M457.5 494H534.5L536 500H456Z" fill="#0F6B52"/><path d="M512 479H531.0" fill="none" stroke="#1D2529" stroke-width="2.6"/><path d="M512 484H532.25" fill="none" stroke="#1D2529" stroke-width="2.6"/><path d="M512 489H533.5" fill="none" stroke="#1D2529" stroke-width="2.6"/><path d="M408 520V502Q408 497 414 497H640Q646 497 646 502V520Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.3"/><path d="M372 520V511Q372 506 378 506H434Q440 506 440 511V520Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.3"/><path d="M614 520V511Q614 506 620 506H676Q682 506 682 511V520Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.3"/><rect x="382" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="396" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="410" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="424" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="438" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="452" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="466" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="480" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="494" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="508" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="522" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="536" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="550" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="564" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="578" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="592" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="606" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="620" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="634" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="648" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="662" y="510" width="9" height="6" rx="1" fill="#24333D"/><rect x="250" y="507" width="86" height="13" rx="2" fill="#B9D3D6" stroke="#8D989C" stroke-width="1.3"/><path d="M260 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M270 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M280 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M290 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M300 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M310 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M320 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M330 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><rect x="248" y="504" width="90" height="4" rx="2" fill="#FBFBF8" stroke="#8D989C" stroke-width="1"/><rect x="718" y="507" width="86" height="13" rx="2" fill="#B9D3D6" stroke="#8D989C" stroke-width="1.3"/><path d="M728 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M738 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M748 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M758 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M768 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M778 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M788 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M798 507V520" fill="none" stroke="#FBFBF8" stroke-width="2"/><rect x="716" y="504" width="90" height="4" rx="2" fill="#FBFBF8" stroke="#8D989C" stroke-width="1"/><path d="M208 520L211 503L266 503L272 520Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.3"/><path d="M201 492L250 492L248 504L206 504Z" fill="#24333D"/><path d="M214 492V504" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M225 492V504" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M236 492V504" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M196 486L254 486L252 493L199 493Z" fill="#17906F"/><path d="M846 520L843 503L788 503L782 520Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.3"/><path d="M853 492L804 492L806 504L848 504Z" fill="#24333D"/><path d="M840 492V504" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M829 492V504" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M818 492V504" fill="none" stroke="#FBFBF8" stroke-width="2"/><path d="M858 486L800 486L802 493L855 493Z" fill="#17906F"/><path d="M150 533H202M852 533H904" fill="none" stroke="#0F6B52" stroke-width="2.5"/><path d="M338 513H372M682 513H716" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M342 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M350 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M358 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M366 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M686 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M694 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M702 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M710 513V520" fill="none" stroke="#8D989C" stroke-width="1.5"/><path d="M135 571V545L141 538H196L204 520H850L858 538H913L919 545V571Z" fill="#FBFBF8" stroke="#8D989C" stroke-width="1.6"/><path d="M204 539H850M160 560H894" fill="none" stroke="#D3D8D6" stroke-width="2"/><rect x="206" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="219" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="232" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="245" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="258" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="271" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="284" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="297" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="310" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="323" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="336" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="349" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="362" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="375" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="388" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="401" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="414" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="427" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="440" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="453" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="466" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="479" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="492" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="505" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="518" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="531" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="544" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="557" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="570" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="583" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="596" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="609" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="622" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="635" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="648" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="661" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="674" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="687" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="700" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="713" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="726" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="739" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="752" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="765" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="778" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="791" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="804" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="817" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="830" y="526" width="8" height="10" rx="1.5" fill="#24333D"/><rect x="172" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="185" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="198" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="211" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="224" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="237" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="250" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="263" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="276" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="289" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="302" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="315" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="328" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="341" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="354" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="367" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="380" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="393" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="406" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="419" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="432" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="445" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="458" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="471" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="484" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="497" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="510" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="523" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="536" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="549" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="562" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="575" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="588" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="601" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="614" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="627" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="640" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="653" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="666" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="679" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="692" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="705" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="718" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="731" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="744" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="757" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="770" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="783" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="796" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="809" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="822" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="835" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="848" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="861" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="874" y="546" width="8.5" height="8" rx="1.5" fill="#24333D"/><rect x="245" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="259" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="273" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="287" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="301" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="315" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="329" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="343" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="357" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="371" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="385" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="399" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="413" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="427" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="441" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="455" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="469" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="483" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="497" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="511" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="525" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="539" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="553" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="567" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="581" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="595" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="609" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="623" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="637" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="651" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="665" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="679" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="693" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="707" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="721" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="735" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="749" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="763" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="777" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="791" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><rect x="805" y="559.5" width="10" height="8" rx="1.5" fill="#24333D"/><path d="M150 571V556Q150 550 158 550H178L184 571Z" fill="#5C686C"/><path d="M904 571V556Q904 550 896 550H876L870 571Z" fill="#5C686C"/><path d="M205 558H236V569H205Z" fill="#3A4448"/><path d="M207 563Q220 558 236 563L232 568H211Z" fill="#E4632A"/><path d="M127 570H927L928 578Q920 592 905 597Q885 601 850 601H204Q169 601 149 597Q134 592 126 578Z" fill="#0A4636"/><path d="M127 570H927L928 580H126Z" fill="#0F6B52"/><path d="M128 570H926" fill="none" stroke="#E9EFEC" stroke-width="2.5"/>`;
function wsfMarker(fam,l,st){
  const L=STEP_LEN[l]*(l>=7?1.7:l===6?1.4:1),LIT='#FFE19A',G='#0F6B52',DG='#0A4636',k=L/200;
  const wake=!st&&l>=3?`<path d="M-108 16h-22M-106 28h-30M-104 4h-14" transform="scale(${k})" stroke="${fam.c}" stroke-width="6" stroke-linecap="round" fill="none"/>`:'';
  if(l>=6){
    const s=L/801,h=177*s;
    let g=`<g transform="scale(${s}) translate(-527 -512.5)">${WSF_ART}`;
    if(st)g+=[150,842].map(x=>`<rect x="${x}" y="537" width="62" height="34" rx="5" fill="${LIT}" stroke="#9EA3A9" stroke-width="4"/>`).join(''); // lit car decks: loading
    return {g:g+'</g>'+(wake&&`<g transform="translate(0 ${h/2-30*k})">${wake}</g>`),L,h};
  }
  const h=STEP_H[l]*1.25,top=l<2?-10:l<4?-24:-34,sw=l<4?8:4;
  let g=`<path d="M-100 4H100Q94 30 70 32H-70Q-94 30 -100 4Z" fill="${l<2&&st?LIT:G}" stroke="${DG}" stroke-width="${l<4?9:4}"/>`;
  g+=`<path d="M-86 4V${l<2?-10:-14}H86V4Z" fill="${l<2&&st?LIT:'#fff'}" stroke="${DG}" stroke-width="${sw}"/>`;
  if(l>=2)g+=`<path d="M-72 -14V-24H-42V-14ZM42 -14V-24H72V-14ZM-16 -14L-12 -30H12L16 -14Z" fill="#fff" stroke="${DG}" stroke-width="${sw}"/>`;
  if(l>=4)g+=`<path d="M-76 -7H76M-84 14H84" stroke="#24333D" stroke-width="7" stroke-dasharray="9 6"/><path d="M-12 -30H12" stroke="#1D2529" stroke-width="8"/><path d="M-74 -24H-40M40 -24H74" stroke="#17906F" stroke-width="6"/>`;
  if(st&&l>=2)g+=`<rect x="-16" y="-10" width="32" height="30" fill="${LIT}" stroke="#9EA3A9" stroke-width="3"/>`;
  return {g:`<g transform="scale(${k},${h/(32-top)}) translate(0 ${-(32+top)/2})">${g}</g>`+(wake&&`<g transform="scale(1 ${h/(32-top)/k})">${wake}</g>`),L,h};
}
const SEA={
  id:'sea',name:'Sound Transit',ferry:true,markers:{Ferry:wsfMarker},tz:'America/Los_Angeles',agency:'the data feed',rail:false,subwayLabel:'Link',busMs:30000,seenStore:'seaAlertsSeen',
  dataCredit:'Train, bus and alert data: Sound Transit, King County Metro, Community, Pierce, Everett, Kitsap and Intercity Transit, via <a href="https://onebusaway.org" target="_blank" rel="noopener">OneBusAway</a>. Ferry data: Washington State Ferries',
  notAffiliated:'Not affiliated with or endorsed by any transit agency or Washington State Ferries.',
  lineName:r=>famOf[r]&&famOf[r]!==BUS?famOf[r].name:'Bus '+busName(r),
  famName:id=>FAM.find(f=>f.id===id)?.name||id,
  tagOf:r=>ferry[r]?ferry[r].to:famOf[r]&&famOf[r]!==BUS?famOf[r].name.replace(' Line',''):'',
  skipBus:r=>!busNames[r], // the bus feed includes Link trains
  moreBuses:()=>inView().some(a=>!asked.has(a)), // has the view reached another company?
  letter:linkNumber,lateness:id=>behind[id]==null?null:Math.round(behind[id]/60),vehicleName:id=>id.startsWith(FERRY+'_')?BOATS[id.slice(FERRY.length+1)]:'',boatRun:id=>runs[id],tinyDots:true,carArt:linkSVG,carSmall:linkSmall,doors:[42,70,128,156],cars:true,startOn:{ferry:true},home:{lat:47.606,lon:-122.347,z:11.5},lat0:47.6,lon0:-122.32,builtInKey:'',hiddenStore:'seaHidden',
  credit:'Transit data: Sound Transit and King County Metro via OneBusAway; ferries: WSF',loading:'Loading Link lines and stations…',
  noTrains:'No trains are reporting right now. Link runs from about 5 AM to 1 AM.',
  fam:[
    {id:'L1',name:'1 Line',c:'#28813F',routes:['40_100479']},
    {id:'L2',name:'2 Line',c:'#007CAD',routes:['40_2LINE']},
    {id:'Ferry',name:'Ferry',c:'#008EAA',routes:[]} // filled when first wanted
  ],
  pollMs:()=>10000,
  async get(path){
    const u=new URL(path,'https://x/'),p=u.pathname,f=n=>(u.searchParams.get('filter['+n+']')||'').split(',').filter(Boolean);
    if(p==='/route_patterns')return routePatterns(f('route'));
    if(p==='/vehicles')return f('route_type').length?busVehicles():routeVehicles(f('route'));
    if(p==='/routes'&&f('id').length&&f('id').every(id=>ferry[id]))return {data:f('id').map(id=>{const r=ferry[id],to=[];to[r.dir||0]=r.to;return {id,attributes:{direction_names:r.names||[],direction_destinations:to}}})};
    if(p==='/alerts'&&f('route_type').includes('4'))return ferryAlerts();
    if(p==='/routes'){
      // only search (it asks for long names) needs the route lists; bus downloads bring their own route numbers
      if(f('type').length)return (u.searchParams.get('fields[route]')||'').includes('long_name')?busList():{data:[]};
      const data=[];for(const id of f('id')){const g=await routeStops(id),to=[];g.forEach(x=>to[x.dir]=x.name);data.push({id,attributes:{direction_names:[],direction_destinations:to}})}
      return {data};
    }
    if(p==='/trips')return trips(f('id'));
    if(p==='/alerts')return alerts(f('route'),f('route_type').includes('3'));
    if(p==='/predictions'&&f('trip').length)return tripPredictions(f('trip')[0]);
    return arrivals(f('stop'),f('route'),p==='/predictions');
  },
  all(){return FAM.filter(f=>f.id!=='Ferry').flatMap(f=>f.routes).join(',')},
  async loadRail(){},
  loadFerry(){return ferryLoad||=loadFerries().catch(e=>{ferryLoad=null;throw e})}, // after a failure, carries on where it stopped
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
  async fetchLive(){
    const trains=(await this.get('/vehicles?filter[route]='+this.all())).data;
    if(!shown.has('Ferry')||!Object.keys(ferry).length)return trains;
    // a missed reply leaves the boats as they were for up to 2 minutes, and the trains unaffected
    try{lastBoats=await ferryVehicles();boatsAt=Date.now()}catch(e){if(Date.now()-boatsAt>120000)lastBoats=[]}
    return [...trains,...lastBoats];
  },
  snap(route,dir,x,y,prevPat){
    let cands=patterns.filter(p=>p.route===route&&p.dir===dir);
    if(!cands.length)cands=patterns.filter(p=>p.route===route);
    let best=null;
    for(const p of cands){const r=nearest(p,x,y);if(!best||r.d<best.d)best={pat:p,...r}}
    if(prevPat&&best&&prevPat!==best.pat&&cands.includes(prevPat)){const r=nearest(prevPat,x,y);if(r.d<best.d+20)best={pat:prevPat,...r}}
    const lim=famOf[route]?.id==='Silver'?80:famOf[route]?.id==='Ferry'?150:400; // farther than this, a bus is drawn where it reports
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
      const boat=famOf[route].id==='Ferry',bus=famOf[route].id==='Silver'||boat; // like a bus, a boat may leave its drawn route
      const rail=famOf[route].id==='Rail'||boat;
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
      else{anim=moveAnim(c,sn,x,y,wang,now,now-(old.changed||0),pollMs);old.changed=now}
      Object.assign(old,info,{anim,gone:0});
    }
    for(const [id,v] of vehicles)if(!v.bus&&!seen.has(id)&&!v.gone)v.gone=now;
  }
};
return SEA;
})());
