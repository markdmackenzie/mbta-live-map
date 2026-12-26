// Boston: MBTA V3 API, and the Green and Red Line branch letters.
// Loaded by index.html only when this city is chosen. It may use the page's shared helpers and state.
registerCity((()=>{
/* ================= MBTA ================= */
const MBTA_API='https://api-v3.mbta.com';
const MBTA={
  id:'mbta',name:'MBTA',cars:true,tz:'America/New_York',agency:'the MBTA',rail:true,ferry:true,markers:{Ferry:boatMarker},subwayLabel:'Subway',busMs:10000,seenStore:'mbtaAlertsSeen',
  dataCredit:'Train, bus and alert data: <a href="https://www.mbta.com/developers" target="_blank" rel="noopener">MBTA</a>',
  notAffiliated:'Not affiliated with or endorsed by the MBTA.',
  lineName:r=>railNames[r]?railNames[r]:famOf[r]===BUS?(r.startsWith('Shuttle')?'Shuttle bus':'Bus '+busName(r)):SL[r]?'Silver Line '+SL[r]:r.startsWith('Green-')?'Green Line '+r.slice(6):r==='Mattapan'?'Mattapan Line':r+' Line',
  famName:id=>id==='Green'?'Green Line':id==='Silver'?'Silver Line':id==='Rail'?'Commuter Rail':id==='Ferry'?'Ferry':id==='Mattapan'?'Mattapan Line':id+' Line',
  tagOf:r=>r.startsWith('Green-')?r.slice(6):SL[r]||(railNames[r]||'').replace(/ (Line|Ferry)$/,''),
  shortNames:{741:'SL1',742:'SL2',743:'SL3',751:'SL4',749:'SL5',746:'Waterfront'},
  letter:bostonLetter,
  skipBus:r=>famOf[r]?.id==='Silver', // the Silver Line belongs to the subway layer
  lat0:42.35,lon0:-71.08,keyStore:'mbtaKey',builtInKey:'79472ca8b4cb4831a0da32d5b361642f',hiddenStore:'mbtaHidden2',
  credit:'Train data: MBTA',loading:'Loading lines and stations from the MBTA…',
  noTrains:'No trains are reporting right now. Service runs from about 5 AM to 1 AM.',
  keyTitle:'MBTA API key (optional)',
  keyText:'Without a key the MBTA allows 20 requests a minute, so you can run out. A free key raises the limit; trains refresh every 10 seconds either way. Get one at <a href="https://api-v3.mbta.com/register" target="_blank" rel="noopener">api-v3.mbta.com/register</a>. It is kept only in this browser.',
  fam:[
    {id:'Red',name:'Red',c:'#DA291C',routes:['Red']},
    {id:'Mattapan',name:'Mattapan',c:'#DA291C',routes:['Mattapan']},
    {id:'Orange',name:'Orange',c:'#ED8B00',routes:['Orange']},
    {id:'Blue',name:'Blue',c:'#003DA5',routes:['Blue']},
    {id:'Green',name:'Green',c:'#00843D',routes:['Green-B','Green-C','Green-D','Green-E']},
    {id:'Silver',name:'Silver',c:'#7C878E',routes:['741','742','743','751','749','746']},
    {id:'Rail',name:'Commuter Rail',c:'#80276C',routes:[]}, // routes come from the MBTA when the layer is first turned on
    {id:'Ferry',name:'Ferry',c:'#008EAA',routes:[]} // likewise
  ],
  pollMs:()=>10000, // 10 s even with a key: 3 s used over three times the data for little new
  url(path){return MBTA_API+path+(key?(path.includes('?')?'&':'?')+'api_key='+encodeURIComponent(key):'')},
  async get(path){const r=await fetch(this.url(path));if(key&&(r.status===400||r.status===403)){key='';pollMs=this.pollMs();return this.get(path)} // key rejected
    if(r.status===429)throw new Error('rate');if(!r.ok)throw new Error('HTTP '+r.status);return r.json()},
  all(){return FAM.filter(f=>f.id!=='Rail'&&f.id!=='Ferry'||shown.has(f.id)).flatMap(f=>f.routes).join(',')},
  loadRail(){return this.loadExtra('Rail',2)},
  loadFerry(){return this.loadExtra('Ferry',4)},
  async loadExtra(famId,type){ // Commuter Rail and ferries: fetched the first time they're wanted
    const fam=FAM.find(f=>f.id===famId),ferry=famId==='Ferry';if(fam.routes.length)return;
    const rr=await this.get('/routes?filter[type]='+type+'&fields[route]=long_name');
    const ids=rr.data.map(o=>o.id);rr.data.forEach(o=>railNames[o.id]=o.attributes.long_name);
    const rp=await this.get('/route_patterns?filter[route]='+ids.join(',')+'&include=representative_trip.shape,representative_trip.stops&fields[route_pattern]=direction_id,typicality,canonical&fields[trip]=&fields[shape]=polyline&fields[stop]=name,latitude,longitude');
    if(fam.routes.length)return;
    const inc={};(rp.included||[]).forEach(o=>inc[o.type+':'+o.id]=o);
    ids.forEach(r=>famOf[r]=fam);
    const st={},pats=[],rank=p=>p.attributes.canonical?0:p.attributes.typicality;
    for(const p of rp.data.filter(p=>p.attributes.canonical||p.attributes.typicality<=3).sort((a,b)=>rank(a)-rank(b))){
      const route=p.relationships.route.data.id,dir=p.attributes.direction_id;
      const trip=inc['trip:'+p.relationships.representative_trip.data.id];if(!trip)continue;
      const sh=inc['shape:'+trip.relationships.shape?.data?.id];if(!sh)continue;
      const stopIds=(trip.relationships.stops?.data||[]).map(x=>x.id);
      for(const id of stopIds){
        const so=inc['stop:'+id];if(!so)continue;
        const pid=so.relationships?.parent_station?.data?.id||id;
        const name=ferry?so.attributes.name.replace(/ - Gate .*$| \((North|South)\)/g,''):so.attributes.name;
        stopInfo[id]={pid,name};
        (railStops[route]||=new Set()).add(pid);
        const e=st[pid]||(st[pid]={name,la:0,lo:0,n:0});
        e.la+=so.attributes.latitude;e.lo+=so.attributes.longitude;e.n++;
      }
      // many patterns repeat the same track: keep one only if it adds track for its route and direction
      const pts=simplify(decode(sh.attributes.polyline).map(([a,b])=>proj(a,b)),8);
      const kept=pats.filter(k=>k.route===route&&k.dir===dir),has=(x,y)=>kept.some(k=>nearest(k,x,y).d<150);
      if(kept.length&&pts.every((q,i)=>has(q[0],q[1])&&(!i||has((q[0]+pts[i-1][0])/2,(q[1]+pts[i-1][1])/2))))continue;
      pats.push(Object.assign(makePattern(route,dir,pts.map(([x,y])=>unproj(x,y))),{stopIds}));
    }
    const sts=Object.entries(st).map(([pid,e])=>{
      const la=e.la/e.n,lo=e.lo/e.n,[x,y]=proj(la,lo);
      // a station shared with the subway keeps the subway's dot and name while the subway is showing
      return {name:e.name,ids:[pid],x,y,w:merc(la,lo),fams:[famId],bus:false,xfer:false,shared:stations.some(o=>o.ids.includes(pid))};
    });
    // docks that now share a name and sit close together become one
    const one=[];for(const s of sts){const m=ferry&&one.find(o=>o.name===s.name&&Math.hypot(o.x-s.x,o.y-s.y)<250);if(m)m.ids.push(...s.ids);else one.push(s)}
    fam.routes=ids;
    patterns=[...pats,...patterns];stations=[...stations,...one];finishStatic(); // added first, so it draws underneath
  },
  async load(){
    const rp=await this.get('/route_patterns?filter[route]='+this.all()+'&include=representative_trip.shape,representative_trip.stops&fields[route_pattern]=direction_id,typicality,canonical&fields[trip]=&fields[shape]=polyline&fields[stop]=name,latitude,longitude');
    const inc={};(rp.included||[]).forEach(o=>inc[o.type+':'+o.id]=o);
    const st={},pats=[];
    for(const p of rp.data){
      const route=p.relationships.route.data.id,fam=famOf[route],A=p.attributes;
      if(!fam)continue;
      if(!(fam.id==='Silver'?A.typicality===1:A.canonical))continue;
      const trip=inc['trip:'+p.relationships.representative_trip.data.id];if(!trip)continue;
      const sh=inc['shape:'+trip.relationships.shape?.data?.id];if(!sh)continue;
      pats.push(Object.assign(makePattern(route,A.direction_id,decode(sh.attributes.polyline)),{stopIds:(trip.relationships.stops?.data||[]).map(s=>s.id)}));
      for(const s of trip.relationships.stops?.data||[]){
        const so=inc['stop:'+s.id];if(!so)continue;
        const pid=so.relationships?.parent_station?.data?.id||so.id;
        stopInfo[so.id]={pid,name:so.attributes.name};
        const e=st[pid]||(st[pid]={name:so.attributes.name,la:0,lo:0,n:0,fams:new Set(),ids:new Set()});e.ids.add(pid);
        e.la+=so.attributes.latitude;e.lo+=so.attributes.longitude;e.n++;e.fams.add(fam.id);
      }
    }
    let sts=Object.values(st).map(e=>{
      const f=[...e.fams],la=e.la/e.n,lo=e.lo/e.n,[x,y]=proj(la,lo);
      return {name:e.name,ids:[...e.ids],x,y,w:merc(la,lo),fams:f,bus:f.every(k=>k==='Silver'),xfer:new Set(f.map(k=>k==='Mattapan'?'Red':k)).size>1};
    });
    // collapse stations that share a name and sit close together (e.g. separate platforms)
    const merged=[];for(const s of sts){const m=merged.find(o=>o.name===s.name&&Math.hypot(o.x-s.x,o.y-s.y)<250);if(m){m.ids.push(...s.ids);m.fams=[...new Set([...m.fams,...s.fams])];m.bus=m.bus&&s.bus}else merged.push(s)}
    merged.sort((a,b)=>(b.xfer-a.xfer)||(a.bus-b.bus));
    patterns=pats;stations=merged;finishStatic();
  },
  async fetchLive(){return (await this.get('/vehicles?filter[route]='+this.all()+'&filter[revenue]=REVENUE'+'&fields[vehicle]=latitude,longitude,bearing,current_status,direction_id')).data},
  snap(route,dir,x,y,prevPat){
    let cands=patterns.filter(p=>p.route===route&&p.dir===dir);
    if(!cands.length)cands=patterns.filter(p=>p.route===route);
    let best=null;
    for(const p of cands){const r=nearest(p,x,y);if(!best||r.d<best.d)best={pat:p,...r}}
    if(prevPat&&best&&prevPat!==best.pat&&cands.includes(prevPat)){const r=nearest(prevPat,x,y);if(r.d<best.d+20)best={pat:prevPat,...r}}
    const lim=famOf[route]?.id==='Silver'?80:famOf[route]?.id==='Ferry'?150:400; // farther than this, a bus or boat is drawn where it reports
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
      const ferry=famOf[route].id==='Ferry',bus=famOf[route].id==='Silver'||ferry; // like a bus, a boat may leave its drawn route
      const rail=famOf[route].id==='Rail'||ferry;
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

// Branch letters, shown from the zoom LETTER_Z:
//   westbound Green Line, Government Center to Kenmore (E: to Copley): B/C/D/E on the roof
//   southbound Red Line, Downtown Crossing to Savin Hill: A (Ashmont) or B (Braintree), upright, left of the car
// The feed gives both Red Line branches one route id. The next stop settles it once that is on a branch; before then
// the trip's headsign does, and for added trips (no trip record) the stops it has predictions for. Each trip is
// looked up once, and only when its letter is about to be drawn, to spare phone data.
const BRANCH_STOPS={A:['Savin Hill','Fields Corner','Shawmut','Ashmont'],B:['North Quincy','Wollaston','Quincy Center','Quincy Adams','Braintree']};
const branchOfStop=id=>{const n=stopInfo[id]?.name;return Object.keys(BRANCH_STOPS).find(k=>BRANCH_STOPS[k].includes(n))||''};
const branches=new Map(); // trip id -> {b:'A'|'B'|'',at:time asked}
function letterBranch(v){
  const near=branchOfStop(v.stop);if(near)return near;
  if(!v.trip)return '';
  let e=branches.get(v.trip);
  if(!e||(!e.b&&Date.now()-e.at>60000)){e={b:'',at:Date.now()};branches.set(v.trip,e);lookUpBranch(v.trip,e)}
  return e.b;
}
async function lookUpBranch(trip,e){
  const id=encodeURIComponent(trip);
  try{
    const t=(await S.get('/trips?filter[id]='+id+'&fields[trip]=headsign')).data[0],h=t?.attributes.headsign;
    e.b=h==='Ashmont'?'A':h==='Braintree'?'B':'';
    if(!e.b){
      const r=await S.get('/predictions?filter[trip]='+id+'&fields[prediction]=direction_id');
      e.b=r.data.map(d=>branchOfStop(d.relationships.stop?.data?.id)).find(Boolean)||'';
    }
  }catch(err){} // asked again in a minute
}
function bostonLetter(v,p){
  if(!p.pat||v.dir!==0)return null;
  const g=/^Green-([BCDE])$/.exec(v.route);
  if(g)return inSpan(p,'Green','Government Center',g[1]==='E'?'Copley':'Kenmore')?{t:g[1]}:null;
  if(v.route!=='Red'||!inSpan(p,'Red','Downtown Crossing','Savin Hill'))return null;
  const t=letterBranch(v);return t?{t,left:true}:null;
}
// Ferry marker, same 8 zoom steps as the trains: a pointed hull, with a white cabin once there's room for it.
// Under way it trails a wake; at the dock its door is lit.
function boatMarker(fam,l,st){
  const L=Math.round(STEP_LEN[l]*.9),h=Math.max(STEP_H[l],L*.34),C=fam.c,DK=fam.dark,LIT='#FFE19A';
  let g=`<path d="M-100 -4H40Q80 -2 100 8Q84 30 60 32H-86Q-98 30 -100 18Z" fill="${l<2&&st?LIT:C}" stroke="${DK}" stroke-width="${l<4?9:4}"/>`;
  if(l>=2)g+=`<path d="M-78 -4V-24H30Q46 -22 58 -4Z" fill="#fff" stroke="${DK}" stroke-width="${l<4?8:4}"/>`;
  if(l>=4){
    for(let i=0;i<5;i++)g+=`<rect x="${-68+i*21}" y="-18" width="13" height="10" rx="2" fill="#23272B"/>`;
    g+=`<path d="M-48 -24V-32H-8L2 -24Z" fill="${C}"/><path d="M-96 14H86" stroke="#fff" stroke-width="5"/>`;
  }
  if(st&&l>=2)g+=`<rect x="-30" y="-20" width="18" height="24" fill="${LIT}" stroke="#9EA3A9" stroke-width="2"/>`;
  if(!st&&l>=3)g+=`<path d="M-108 16h-22M-106 30h-32M-104 3h-14" stroke="${C}" stroke-width="6" stroke-linecap="round" fill="none"/>`;
  return {g:`<g transform="scale(${L/200},${h/64})">${g}</g>`,L,h};
}
return MBTA;
})());
