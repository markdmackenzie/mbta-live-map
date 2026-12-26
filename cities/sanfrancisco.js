// San Francisco (BART). Parked: not yet listed in CITIES.
// Loaded by index.html only when this city is chosen. It may use the page's shared helpers and state.
registerCity((()=>{
const asArr=x=>x==null?[]:Array.isArray(x)?x:[x];
/* ================= BART ================= */
// BART publishes arrival estimates per station, not train locations,
// so each train's position is worked out from its next-station estimate.
const BART_API='https://api.bart.gov/api/';
const BART_PUBLIC='MW9S-E7SL-26DU-VV8V'; // BART's published public key
const BART_ORDER=['Yellow','Orange','Red','Green','Blue','Beige']; // left-to-right order inside shared corridors
const OVERPASS=['https://overpass-api.de/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const SHAPE_STORE='bartShapes1',SHAPE_DAYS=30;
const BART={
  id:'bart',name:'BART',agency:'BART',seenStore:'bartAlertsSeen',rail:false,subwayLabel:'BART',lat0:37.80,lon0:-122.27,keyStore:'bartKey',hiddenStore:'bartHidden1',
  credit:'Train data: BART &middot; Track shapes: &copy; OpenStreetMap',loading:'Loading lines and stations from BART…',
  noTrains:'No trains are reporting right now. BART runs from early morning until about midnight.',
  keyTitle:'BART API key (optional)',
  keyText:'The map uses BART’s public key, so no setup is needed. If you have your own key from <a href="https://api.bart.gov/api/register.aspx" target="_blank" rel="noopener">api.bart.gov</a>, paste it here. BART publishes arrival times rather than train locations, so each train’s position is estimated from when it is due at its next station.',
  fam:[
    {id:'Yellow',name:'Yellow',c:'#F2C500',routes:[]},
    {id:'Orange',name:'Orange',c:'#F7941D',routes:[]},
    {id:'Red',name:'Red',c:'#ED1C24',routes:[]},
    {id:'Green',name:'Green',c:'#4DB848',routes:[]},
    {id:'Blue',name:'Blue',c:'#00A6E9',routes:[]},
    {id:'Beige',name:'Airport',c:'#B3A97E',routes:[]}
  ],
  offsets:true,
  pollMs:()=>15000,
  async get(path){
    const r=await fetch(BART_API+path+'&key='+encodeURIComponent(key||BART_PUBLIC)+'&json=y');
    if(r.status===429)throw new Error('rate');if(!r.ok)throw new Error('HTTP '+r.status);
    const j=await r.json(),err=j?.root?.message?.error;
    if(err)throw new Error(typeof err==='string'?err:(err.text||'BART error'));
    return j.root;
  },
  async load(g){
    const [st,rl]=await Promise.all([this.get('stn.aspx?cmd=stns'),this.get('route.aspx?cmd=routes')]);
    const stns={};
    for(const s of asArr(st.stations?.station))stns[s.abbr]={abbr:s.abbr,name:s.name,la:+s.gtfs_latitude,lo:+s.gtfs_longitude};
    const list=asArr(rl.routes?.route),meta={};list.forEach(r=>meta[r.number]=r);
    const info=await Promise.all(list.map(r=>this.get('route.aspx?cmd=routeinfo&route='+encodeURIComponent(r.number)).then(x=>asArr(x.routes?.route)[0]).catch(()=>null)));
    const byName={};FAM.forEach(f=>byName[f.id.toUpperCase()]=f);
    this.routes=[];
    for(const r of info){
      if(!r)continue;
      const m=meta[r.number]||{},cname=String(r.color||m.color||'').toUpperCase();
      let fam=byName[cname];
      if(!fam){fam=FAM.find(f=>f.c.toLowerCase()===String(r.hexcolor||m.hexcolor||'').toLowerCase());}
      if(!fam)continue;
      const stops=asArr(r.config?.station).filter(a=>stns[a]);if(stops.length<2)continue;
      const id=String(r.number);
      fam.routes.push(id);famOf[id]=fam;
      this.routes.push({id,fam,stops,idx:Object.fromEntries(stops.map((a,i)=>[a,i]))});
    }
    if(!this.routes.length)throw new Error('no routes');
    this.stns=stns;
    let shapes=null;
    try{const c=JSON.parse(store.get(SHAPE_STORE)||'null');if(c&&c.v===1&&Date.now()-c.t<SHAPE_DAYS*864e5)shapes=c.shapes}catch(e){}
    this.build(shapes||{});
    if(!shapes)this.refine(g); // fetch real track shapes in the background
  },
  pairs(){const set=new Set();for(const r of this.routes)for(let i=1;i<r.stops.length;i++){const a=r.stops[i-1],b=r.stops[i];set.add(a<b?a+'|'+b:b+'|'+a)}return [...set]},
  shape(shapes,a,b){
    const k=a<b?a+'|'+b:b+'|'+a,sh=shapes[k],A=this.stns[a],B=this.stns[b];
    if(!sh)return [[A.la,A.lo],[B.la,B.lo]];
    return a<b?sh:sh.slice().reverse();
  },
  build(shapes){
    const pats=[],seg={};
    for(const r of this.routes)for(let i=1;i<r.stops.length;i++){const a=r.stops[i-1],b=r.stops[i];(seg[a<b?a+'|'+b:b+'|'+a]||=new Set()).add(r.fam.id)}
    for(const r of this.routes){
      const ll=[],stopV=[];
      r.stops.forEach((a,i)=>{
        if(!i){const A=this.stns[a];ll.push([A.la,A.lo]);stopV.push(0);return}
        const sh=this.shape(shapes,r.stops[i-1],a);
        for(let k=0;k<sh.length;k++){const q=sh[k],l=ll[ll.length-1];if(Math.abs(q[0]-l[0])+Math.abs(q[1]-l[1])>1e-6)ll.push(q)}
        stopV.push(ll.length-1);
      });
      const p=makePattern(r.id,0,ll);
      p.stops=r.stops;p.stopV=stopV;p.stopS=stopV.map(v=>p.cum[v]);
      p.T=p.stopS.map((s,i)=>i?.6+(s-p.stopS[i-1])/1150:0); // minutes between stations (about 69 km/h including dwell)
      p.off=r.stops.map((a,i)=>{
        if(!i)return 0;const b=r.stops[i-1],f=BART_ORDER.filter(x=>seg[a<b?a+'|'+b:b+'|'+a].has(x)),k=f.indexOf(r.fam.id)-(f.length-1)/2;
        return b<a?k:-k; // same side of the corridor whichever way the train runs
      });
      pats.push(p);
    }
    const st={};
    for(const p of pats)p.stops.forEach((a,i)=>{
      const e=st[a]||(st[a]={a,fams:new Set(),nb:new Set(),term:false,n:1});
      e.fams.add(p.fam.id);if(i)e.nb.add(p.stops[i-1]);if(i<p.stops.length-1)e.nb.add(p.stops[i+1]);
      if(i===0||i===p.stops.length-1)e.term=true;
      const k=x=>{const b=p.stops[x];return a<b?a+'|'+b:b+'|'+a};
      if(i)e.n=Math.max(e.n,seg[k(i-1)].size);if(i<p.stops.length-1)e.n=Math.max(e.n,seg[k(i+1)].size);
    });
    const sts=Object.values(st).map(e=>{
      const A=this.stns[e.a],[x,y]=proj(A.la,A.lo),f=[...e.fams];
      return {name:A.name,x,y,w:merc(A.la,A.lo),fams:f,bus:false,n:e.n,xfer:f.length>1&&(e.nb.size>2||e.term)};
    });
    sts.sort((a,b)=>b.xfer-a.xfer);
    patterns=pats;stations=sts;finishStatic();
  },
  // real track geometry from OpenStreetMap, routed station to station along BART's mapped track
  async refine(g){
    const q='[out:json][timeout:90];(relation["type"="route"]["route"~"^(subway|train|light_rail|monorail)$"]["network"~"BART|Bay Area Rapid Transit"](37.2,-122.7,38.2,-121.6);relation["type"="route"]["route"~"^(subway|train|light_rail|monorail)$"]["operator"~"BART|Bay Area Rapid Transit"](37.2,-122.7,38.2,-121.6););out geom;';
    let j=null;
    for(const u of OVERPASS){try{const r=await fetch(u,{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'}});if(r.ok){j=await r.json();break}}catch(e){}}
    if(!j||g!==gen)return;
    const id=new Map(),P=[],adj=[],done=new Set();
    const vid=(la,lo)=>{const k=la.toFixed(6)+','+lo.toFixed(6);let i=id.get(k);if(i==null){i=P.length;id.set(k,i);P.push(proj(la,lo));adj.push([])}return i};
    for(const rel of j.elements||[])for(const m of rel.members||[]){
      if(m.type!=='way'||/platform|stop|station/.test(m.role||'')||done.has(m.ref)||!m.geometry)continue;done.add(m.ref);
      let prev=-1;for(const n of m.geometry){if(!n){prev=-1;continue}const v=vid(n.lat,n.lon);if(prev>=0&&prev!==v){const d=Math.hypot(P[v][0]-P[prev][0],P[v][1]-P[prev][1]);adj[prev].push(v,d);adj[v].push(prev,d)}prev=v}
    }
    if(P.length<100)return;
    const snapV={};
    for(const a in this.stns){const A=this.stns[a],[x,y]=proj(A.la,A.lo);let b=-1,bd=1e18;for(let i=0;i<P.length;i++){const d=(P[i][0]-x)**2+(P[i][1]-y)**2;if(d<bd){bd=d;b=i}}if(bd<300*300)snapV[a]=b}
    const shapes={};let got=0;
    for(const k of this.pairs()){
      const [a,b]=k.split('|');if(snapV[a]==null||snapV[b]==null)continue;
      const path=route(P,adj,snapV[a],snapV[b]);if(!path)continue;
      const A=this.stns[a],B=this.stns[b],[ax,ay]=proj(A.la,A.lo),[bx,by]=proj(B.la,B.lo),straight=Math.hypot(bx-ax,by-ay);
      let len=0;for(let i=1;i<path.length;i++)len+=Math.hypot(P[path[i]][0]-P[path[i-1]][0],P[path[i]][1]-P[path[i-1]][1]);
      if(len>straight*1.6+600)continue; // routed the long way round: keep the straight line
      const pts=simplify(path.map(i=>P[i]),3);
      shapes[k]=[[A.la,A.lo],...pts.map(([x,y])=>unproj(x,y).map(v=>+v.toFixed(6))),[B.la,B.lo]];got++;
    }
    if(!got||g!==gen)return;
    store.set(SHAPE_STORE,JSON.stringify({v:1,t:Date.now(),shapes}));
    this.build(shapes);vehicles.clear();poll();
  },
  async fetchLive(){return asArr((await this.get('etd.aspx?cmd=etd&orig=ALL')).station)},
  match(station,dest,color){
    const fam=FAM.find(f=>f.id.toUpperCase()===color);
    for(const r of this.routes){if(fam&&r.fam!==fam)continue;const i=r.idx[station],d=r.idx[dest];if(i!=null&&d!=null&&d>i)return r}
    return null;
  },
  ingest(list,now){
    // minutes until departure, per route and station
    const est={};
    for(const st of list)for(const e of asArr(st.etd))for(const x of asArr(e.estimate)){
      if(x.cancelflag==='1')continue;
      const m=x.minutes==='Leaving'?0:parseFloat(x.minutes);if(!isFinite(m))continue;
      const r=this.match(st.abbr,e.abbreviation,String(x.color||'').toUpperCase());if(!r)continue;
      ((est[r.id]||={})[st.abbr]||=[]).push(m);
    }
    const trains=[];
    for(const p of patterns){
      const E=est[p.route];if(!E)continue;
      let leftPrev=false;
      for(let i=0;i<p.stops.length;i++){
        const ms=(E[p.stops[i]]||[]).slice().sort((a,b)=>a-b);
        let leaving=false;
        if(!i){if(ms[0]===0){trains.push({p,k:0,s:p.stopS[0],stopped:true});leaving=true}leftPrev=leaving;continue}
        const T=p.T[i],len=p.stopS[i]-p.stopS[i-1];
        const cand=ms.filter(m=>m<=T+.5);
        // the train shown leaving the previous station also shows up here, about one hop away
        if(leftPrev){const j=cand.findLastIndex(m=>m>=T-1.5);if(j>=0)cand.splice(j,1)}
        for(const m of cand){
          if(m===0){trains.push({p,k:i,s:p.stopS[i],stopped:true});leaving=true}
          else{const f=Math.min(1,(m+.3)/T);trains.push({p,k:i,s:p.stopS[i]-f*len,v:len/(T*60000),stopped:false})}
        }
        leftPrev=leaving;
      }
    }
    // keep each train's identity from one update to the next so it glides instead of jumping
    const claimed=new Set();
    trains.sort((a,b)=>b.s-a.s);
    for(const t of trains){
      let best=null,bd=1e9;
      for(const v of vehicles.values()){
        if(v.gone||claimed.has(v)||v.route!==t.p.route)continue;
        const c=curPos(v,now),d=t.s-c.s;
        if(d>-500&&d<3500&&Math.abs(d)<bd){bd=Math.abs(d);best={v,c}}
      }
      const end=t.p.stopS[t.k],s1=t.stopped?t.s:Math.min(end,t.s+t.v*pollMs);
      if(best){
        claimed.add(best.v);const s0=best.c.s;
        // never slide backwards for a small correction; a big one is a real re-estimate
        const hold=s1<s0&&s0-s1<800;
        best.v.anim={pat:t.p,s0,s1:hold?s0:s1,t0:now,dur:pollMs};
        best.v.stopped=t.stopped;
      }else{
        const v={id:'b'+(++this.seq),route:t.p.route,stopped:t.stopped,anim:{pat:t.p,s0:t.s,s1,t0:now,dur:pollMs},born:now,gone:0};
        vehicles.set(v.id,v);claimed.add(v);
      }
    }
    for(const v of vehicles.values())if(!claimed.has(v)&&!v.gone)v.gone=now;
  },
  seq:0
};
function route(P,adj,s,t){ // A* along the track graph
  const n=P.length,g=new Float64Array(n).fill(Infinity),from=new Int32Array(n).fill(-1),h=i=>Math.hypot(P[i][0]-P[t][0],P[i][1]-P[t][1]);
  const heap=[[h(s),s]];g[s]=0;
  const push=x=>{heap.push(x);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}};
  const pop=()=>{const top=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){const a=2*i+1,b=a+1;let m=i;if(a<heap.length&&heap[a][0]<heap[m][0])m=a;if(b<heap.length&&heap[b][0]<heap[m][0])m=b;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return top};
  while(heap.length){
    const [f,u]=pop();if(u===t)break;if(f-h(u)>g[u]+1e-6)continue;
    const A=adj[u];for(let k=0;k<A.length;k+=2){const v=A[k],nd=g[u]+A[k+1];if(nd<g[v]){g[v]=nd;from[v]=u;push([nd+h(v),v])}}
  }
  if(!isFinite(g[t]))return null;
  const path=[];for(let u=t;u!==-1;u=from[u])path.push(u);return path.reverse();
}
return BART;
})());
