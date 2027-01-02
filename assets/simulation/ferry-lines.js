/* The island ferries of the game sail their lines by the clock, whoever plays:
 * Lillebjørn between Faaborg and Bjørnø, Faaborg III round Lyø and Avernakø.
 * A line is data: the boat, the harbours in turn, her speed, the minutes she
 * lies at each quay, and the way from quay to quay as points on the chart. The
 * ways were found once over the chart's depths (plan) and are kept here, so
 * every window, the host's and the server's sail the very same ferry. Where a
 * ferry is follows from the time of day alone (at): nobody has to tell anyone,
 * and two players see her in the same place. She keeps her timetable and gives
 * way to nobody; the others keep clear, as they must of a ferry in a fairway.
 * Metres east (x) and north (y), as on the chart. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const KNOT=.514444,PI=Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Gathering way and taking it off: about a tenth of a metre a second every second.
const ACCEL=.12;
// Within a harbour she keeps to harbour speed.
const HARBOUR={radius:120,knots:4};
/* `legs[k]` runs from stops[k] to stops[k+1] (the last back to the first), as
 * points [x, y] from the one berth to the next; the other way round she sails
 * the same points backwards. `knots` is her speed at sea, `dwell` the least
 * minutes alongside.
 * `trips` is her summer timetable, as the ferry companies print it: each trip
 * the harbours in the order she calls and the time she leaves each (Danish
 * time), then home to the first. The chart is smaller than the sea, so she is
 * mostly early, and lies alongside until the time printed. Night and the hours
 * between trips she lies at the first harbour.
 * Bjørnø: bjoernoefaergen.dk, summer 1 May-30 September, weekdays with the
 * school-holiday trips (c) and those on request (a, b, d, *).
 * Lyø and Avernakø: oefaergen.fmk.dk, high season 1 June-31 August 2027, a
 * Friday (the 20.00 sails on Fridays); she calls at Avernakø first on the 8.00
 * and 16.00. The game keeps no weekday: every day is that summer day. */
const F='faaborg-havn',BJ='bjorno-havn',LY='lyo-havn',AV='avernako-havn';
const LINES=[
 {id:'bjorno',boat:'ferry',name:'Bjørnø-færgen',stops:[F,BJ],knots:8,dwell:4,legs:null,trips:[
  [[F,'06:05'],[BJ,'06:25']],[[F,'06:50'],[BJ,'07:25']],[[F,'08:00'],[BJ,'08:30']],[[F,'10:00'],[BJ,'10:50']],
  [[F,'11:10'],[BJ,'11:30']],[[F,'13:10'],[BJ,'13:40']],[[F,'15:00'],[BJ,'15:30']],[[F,'16:15'],[BJ,'16:40']],
  [[F,'17:00'],[BJ,'17:20']],[[F,'17:45'],[BJ,'18:05']]]},
 {id:'lyo',boat:'faaborg3',name:'Lyø-færgen',stops:[F,LY,AV],knots:11,dwell:5,legs:null,trips:[
  [[F,'05:50'],[LY,'06:30'],[AV,'07:00']],[[F,'08:00'],[AV,'08:30'],[LY,'09:00']],[[F,'10:00'],[LY,'10:40'],[AV,'11:10']],
  [[F,'12:00'],[LY,'12:40'],[AV,'13:10']],[[F,'14:00'],[LY,'14:40'],[AV,'15:10']],[[F,'16:00'],[AV,'16:30'],[LY,'17:00']],
  [[F,'18:00'],[LY,'18:40'],[AV,'19:10']],[[F,'20:00'],[LY,'20:40'],[AV,'21:10']]]}
];
const WAYS=/*WAYS*/{
 bjorno:[
  [[-24.1,90.2],[-17.8,103.8],[-39.5,97.4],[-55.4,66.9],[-71.3,27.9],[-102.8,-58.8],[-144.8,-86.8],[-121.1,-173.4],[-93,-238.9],[-52.6,-312.3],[20.5,-430.2],[178.9,-673.8],[183,-688.2]],
  [[183,-688.2],[178.9,-673.8],[-144.8,-100.8],[-136.9,-85],[-130.8,-76.3],[-123.8,-69.3],[-115,-62.3],[-104.5,-55.3],[-94.9,-42.1],[-86.1,-22.9],[-78.3,2.5],[-71.3,34],[-64.3,59.4],[-57.3,78.6],[-50.3,91.7],[-43.3,98.7],[-37.1,103.7],[-31.7,106.5],[-26.2,106.8],[-17.8,103.8],[-24.1,90.2]]
 ],
 lyo:[
  [[97.2,-68.3],[75.1,-110.7],[63.4,-116.5],[38.9,-170.7],[-2.2,-275.2],[-80.5,-482.4],[-253.7,-947],[-474.2,-986.4],[-615.9,-1007.3],[-752.3,-1022.9],[-951.5,-1041],[-1344.7,-1072],[-1312.8,-1107.7]],
  [[-1312.8,-1107.7],[-1344.7,-1072],[-927.9,-1102.4],[-694.5,-1132.5],[-505.6,-1172.4],[-266.7,-1242],[166.7,-1391],[170.5,-1438.8]],
  [[170.5,-1438.8],[166.7,-1391],[-149.9,-622],[-31.8,-338.5],[21.6,-212.1],[49.8,-148.2],[66.6,-114.8],[75.1,-110.7],[97.2,-68.3]]
 ]
}/*/WAYS*/;
for(const line of LINES)line.legs=WAYS[line.id]||null;

const config=id=>root.SailingBoats?.CONFIGS?.[id];
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Away from the quay, whichever way her bow points there.
const away=q=>q.quayHeading??q.heading;
const port=id=>(root.SeaChart?.ports||[]).find(p=>p.id===id);
// Where the line's boat lies in each of its harbours, as ferry.js has it.
function berthOf(line,id){return (root.SailingFerry?.berths?.(line.boat)||[]).find(b=>b.id===id)||null;}

/* ---- The way: found once over the chart ---------------------------------
 * A search over squares of `cell` metres of water deep enough for her, a
 * little cheaper along the fairways the chart draws. Then straightened where
 * the water allows and its corners rounded. Used to write WAYS, and by the
 * test that every way still lies in water deep enough. */
function wet(x,y,c,margin){
 const W=root.SailingWorld;
 return W.heightAt(x,y)<-(c.hullDepth+margin)&&W.dockClear(x,y,c.beam/2+2);
}
function plan(line,k,{cell=14,margin=1.2}={}){
 const c=config(line.boat),a=berthOf(line,line.stops[k]),b=berthOf(line,line.stops[(k+1)%line.stops.length]);
 if(!c||!a||!b)return null;
 const chart=root.SeaChart,fair=[...(chart.routes||[]).map(r=>r[2]),chart.ferryRoute||[]];
 const nearFair=(x,y)=>fair.some(pts=>pts.some((p,i)=>{if(!i)return false;const [ax,ay]=pts[i-1],dx=p[0]-ax,dy=p[1]-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(x-ax-t*dx,y-ay-t*dy)<30;}));
 // Straight out from the quay, and in the same way: a berth lies against a
 // quay, where no square is wet.
 const out=q=>({x:q.x+Math.cos(away(q))*c.length*1.2,y:q.y+Math.sin(away(q))*c.length*1.2});
 const from=out(a),to=out(b);
 const x0=Math.min(from.x,to.x)-2500,y0=Math.min(from.y,to.y)-2500,nx=Math.ceil((Math.max(from.x,to.x)+2500-x0)/cell),ny=Math.ceil((Math.max(from.y,to.y)+2500-y0)/cell);
 const at=(i,j)=>[x0+(i+.5)*cell,y0+(j+.5)*cell],key=(i,j)=>j*nx+i;
 // Water all the way between two points, not only at them: a narrow jetty lies between squares.
 const clear=(p,q)=>{const d=Math.hypot(q[0]-p[0],q[1]-p[1]);for(let s=0;s<=d;s+=3){const t=d?s/d:0;if(!wet(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,c,margin*.6))return false;}return true;};
 const ok=new Int8Array(nx*ny).fill(-1),cost=new Float32Array(nx*ny);
 const can=(i,j)=>{const n=key(i,j);if(ok[n]<0){const [x,y]=at(i,j);ok[n]=wet(x,y,c,margin)?1:0;cost[n]=ok[n]?(nearFair(x,y)?.75:1)*(root.SailingWorld.heightAt(x,y)>-(c.hullDepth+3)?1.6:1):0;}return ok[n]===1;};
 const cellOf=p=>[clamp(Math.floor((p.x-x0)/cell),0,nx-1),clamp(Math.floor((p.y-y0)/cell),0,ny-1)];
 const [si,sj]=cellOf(from),[gi,gj]=cellOf(to);
 ok[key(si,sj)]=1;cost[key(si,sj)]=1;ok[key(gi,gj)]=1;cost[key(gi,gj)]=1;
 const g=new Float32Array(nx*ny).fill(Infinity),prev=new Int32Array(nx*ny).fill(-1),h=(i,j)=>Math.hypot(i-gi,j-gj)*.75;
 const heap=[];const push=(f,n)=>{heap.push([f,n]);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p;}};
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){const l=2*i+1,r=l+1;let m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m;}}return top;};
 g[key(si,sj)]=0;push(h(si,sj),key(si,sj));
 const steps=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
 while(heap.length){
  const [,n]=pop(),i=n%nx,j=(n-i)/nx;
  if(i===gi&&j===gj)break;
  for(const [di,dj,d] of steps){const a2=i+di,b2=j+dj;if(a2<0||b2<0||a2>=nx||b2>=ny||!can(a2,b2))continue;if(!(i===si&&j===sj)&&!(a2===gi&&b2===gj)&&!clear(at(i,j),at(a2,b2)))continue;const m=key(a2,b2),v=g[n]+d*cost[m];if(v<g[m]){g[m]=v;prev[m]=n;push(v+h(a2,b2),m);}}
 }
 if(prev[key(gi,gj)]<0)return null;
 let pts=[];for(let n=key(gi,gj);n>=0;n=prev[n]){const i=n%nx,j=(n-i)/nx;pts.unshift(at(i,j));}
 pts[0]=[from.x,from.y];pts[pts.length-1]=[to.x,to.y];
 // Straight where the water allows.
 const straight=[pts[0]];for(let i=0;i<pts.length-1;){let j=pts.length-1;while(j>i+1&&!clear(pts[i],pts[j]))j--;straight.push(pts[j]);i=j;}
 // Corners rounded twice, the ends kept; a corner whose cut would cross the
 // shore keeps its point.
 let round=straight;for(let r=0;r<2;r++){
  const next=[round[0]];
  for(let i=1;i<round.length-1;i++){
   const [p,q,n]=[round[i-1],round[i],round[i+1]],a2=[.25*p[0]+.75*q[0],.25*p[1]+.75*q[1]],b2=[.75*q[0]+.25*n[0],.75*q[1]+.25*n[1]];
   if(clear(a2,b2)&&clear(next.at(-1),a2))next.push(a2,b2);else next.push(q);
  }
  next.push(round.at(-1));round=next;
 }
 return [[a.x,a.y],...round,[b.x,b.y]].map(([x,y])=>[Math.round(x*10)/10,Math.round(y*10)/10]);
}

/* ---- The timetable -------------------------------------------------------
 * Each leg as distance run against time, from the speed she can make at each
 * point: harbour speed near a harbour, gathering and taking off way at the
 * ends. Made once per leg, either way round. */
function leg(line,pts,from,to){
 const cruise=line.knots*KNOT,harbours=[port(from),port(to)];
 const at=[0];for(let i=1;i<pts.length;i++)at.push(at[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 const L=at.at(-1),STEP=2,s=[],t=[];
 const point=d=>{let i=1;while(i<at.length-1&&at[i]<d)i++;const u=(d-at[i-1])/((at[i]-at[i-1])||1);return [pts[i-1][0]+(pts[i][0]-pts[i-1][0])*u,pts[i-1][1]+(pts[i][1]-pts[i-1][1])*u];};
 let time=0;
 for(let d=0;d<=L+STEP;d+=STEP){
  const x=Math.min(d,L),[px,py]=point(x);
  const near=Math.min(...harbours.map(p=>p?Math.hypot((p.cx??p.x)-px,(p.cy??p.y)-py):Infinity));
  const speed=Math.max(.6,Math.min(cruise,Math.sqrt(2*ACCEL*x+.36),Math.sqrt(2*ACCEL*(L-x)+.36),near<HARBOUR.radius?HARBOUR.knots*KNOT:Infinity));
  s.push(x);t.push(time);time+=STEP/speed;if(x>=L)break;
 }
 // She lies as her berths have her, and turns from that once clear of the quay.
 const heads=[berthOf(line,from),berthOf(line,to)].map(q=>q?q.heading:null);
 const ends=[at[1],L-at.at(-2)],way=d=>{const [ax,ay]=point(Math.max(0,d-12)),[bx,by]=point(Math.min(L,d+12));return Math.atan2(by-ay,bx-ax);};
 // Where she is on her way at the end of the turn, and which way round she
 // turns to get there: chosen once, so a berth that points against her way
 // (bow in, backing out) never flips her from one side to the other.
 const settled=[way(Math.min(L/2,ends[0]+50)),way(Math.max(L/2,L-ends[1]-50))];
 const turns=heads.map((h,i)=>h===null?0:wrap(settled[i]-h));
 return {from,to,pts,at,L,s,t,time:t.at(-1),point,heads,ends,settled,turns};
}
const minutes=hm=>{const [h,m]=hm.split(':').map(Number);return h*3600+m*60;};
/* The day as she sails it, in seconds after midnight: every leg with the
 * moment she casts off, in order. She leaves a harbour at the time printed, or
 * when her least minutes alongside are up if she came late. */
function build(line){
 if(line.built||!line.legs)return line.built||null;
 const ways=new Map(),dwell=line.dwell*60;
 line.stops.forEach((id,k)=>{const to=line.stops[(k+1)%line.stops.length],pts=line.legs[k];
  ways.set(id+'>'+to,leg(line,pts,id,to));if(!ways.has(to+'>'+id))ways.set(to+'>'+id,leg(line,[...pts].reverse(),to,id));});
 const legs=[],home=line.stops[0];let free=0;
 for(const trip of line.trips){
  const calls=[...trip,[home,null]];
  for(let i=0;i<trip.length;i++){
   const [from,time]=calls[i],to=calls[i+1][0],w=ways.get(from+'>'+to);
   if(!w)throw new Error(line.id+': no way from '+from+' to '+to);
   const go=Math.max(minutes(time),free+(legs.length?dwell:0));
   legs.push({leg:w,go,come:go+w.time});free=go+w.time;
  }
 }
 line.built={legs,ways,dwell,home,length:config(line.boat)?.length||20};
 return line.built;
}
/* Seconds after midnight in Denmark at `clock` (seconds since 1970, UTC), and
 * that midnight, so every window and the server agree. The offset, summer or
 * winter time, is asked once an hour. */
let zone={hour:NaN,offset:3600};
function danish(clock){
 const hour=Math.floor(clock/3600);
 if(hour!==zone.hour){
  let offset=3600;
  try{
   const f=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Copenhagen',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
   const p=Object.fromEntries(f.formatToParts(new Date(hour*3600e3)).map(x=>[x.type,x.value]));
   offset=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute)/1000-hour*3600;
  }catch{}
  zone={hour,offset};
 }
 const local=clock+zone.offset,day=Math.floor(local/86400);
 return {t:local-day*86400,midnight:day*86400-zone.offset,day};
}

/* Where the line's ferry is at `clock` seconds (the time of day as the page
 * has it: seconds since 1970, UTC): x, y, heading, speed over the ground, and
 * whether she lies alongside, and where. Null for a line without a way. */
function at(line,clock){
 const b=build(line);if(!b)return null;
 const {t,day}=danish(clock),L=b.legs;
 let k=0;while(k<L.length&&L[k].go<=t)k++;
 // Under way on the leg she last cast off on.
 if(k&&t<L[k-1].come)return {...under(line,L[k-1].leg,t-L[k-1].go),trip:day*100+k-1};
 // Alongside: where the last leg brought her (home overnight), until the next.
 const came=k?L[k-1]:null,next=k<L.length?L[k]:{go:L[0].go+86400};
 const where=came?came.leg.to:b.home,since=came?t-came.come:t+86400-L.at(-1).come;
 return {...alongside(line,where,since,next.go-t),trip:day*100+k};
}
function alongside(line,id,since,leaves){
 const b=line.built,w=[...b.ways.values()].find(w=>w.from===id),berth=berthOf(line,id),[x,y]=w.pts[0];
 return {line:line.id,boat:line.boat,x,y,theta:berth?berth.heading:0,speed:0,vx:0,vy:0,alongside:id,since,leaves};
}
function under(line,leg,t){
 let lo=0,hi=leg.t.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(leg.t[m]<=t)lo=m;else hi=m;}
 const u=(t-leg.t[lo])/((leg.t[hi]-leg.t[lo])||1),d=leg.s[lo]+(leg.s[hi]-leg.s[lo])*u,speed=(leg.s[hi]-leg.s[lo])/((leg.t[hi]-leg.t[lo])||1);
 const [x,y]=leg.point(d),look=Math.min(12,leg.L/4),[ax,ay]=leg.point(Math.max(0,d-look)),[bx,by]=leg.point(Math.min(leg.L,d+look));
 const way=Math.atan2(by-ay,bx-ax);
 // Off the quay she keeps her berth's heading, astern if that is how she lay,
 // and turns onto her way over the next fifty metres; so too coming in.
 const i=d<leg.L/2?0:1,h=leg.heads[i],gone=i?leg.L-d:d,k=smooth(leg.ends[i],leg.ends[i]+50,gone);
 const theta=h===null||k>=1?way:wrap(h+(leg.turns[i]+wrap(way-leg.settled[i]))*k);
 return {line:line.id,boat:line.boat,x,y,theta,speed,vx:Math.cos(way)*speed,vy:Math.sin(way)*speed,alongside:null,leaves:0};
}
// Every line's ferry at `clock`, but for those whose boat a player sails:
// that one is hers to sail, and two of the same ferry would meet at the quay.
function all(clock,sailed=[]){return LINES.filter(l=>l.legs&&!sailed.includes(l.boat)).map(l=>at(l,clock)).filter(Boolean);}
// The next departure of each line from each of its harbours after `clock`.
function departures(line,clock){
 const b=build(line);if(!b)return [];
 const {t,midnight}=danish(clock);
 return line.stops.map(id=>{
  const next=b.legs.find(l=>l.leg.from===id&&l.go>t)||b.legs.find(l=>l.leg.from===id);
  return {from:id,at:midnight+next.go+(next.go>t?0:86400)};
 });
}
// The time of day the page goes by.
const clock=()=>Date.now()/1000;

root.TackFerryLines={LINES,plan,build,at,all,departures,danish,clock,berthOf,wet,HARBOUR};
});
