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
 * points [x, y] from the one berth to the next. `knots` is her speed at sea,
 * `dwell` the minutes alongside. A round trip takes what it takes; she then
 * waits at the first harbour for the next departure on the clock, every
 * `every` minutes from midnight. */
const LINES=[
 {id:'bjorno',boat:'ferry',name:'Bjørnø-færgen',stops:['faaborg-havn','bjorno-havn'],knots:8,dwell:4,every:20,legs:null},
 {id:'lyo',boat:'faaborg3',name:'Lyø-færgen',stops:['faaborg-havn','lyo-havn','avernako-havn'],knots:11,dwell:5,every:30,legs:null}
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
 * ends. Made once per line. */
function build(line){
 if(line.built||!line.legs)return line.built||null;
 const cruise=line.knots*KNOT,ports=line.stops.map(port),c=config(line.boat);
 const legs=line.legs.map((pts,k)=>{
  const at=[0];for(let i=1;i<pts.length;i++)at.push(at[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  const L=at.at(-1),harbours=[ports[k],ports[(k+1)%ports.length]],STEP=2,s=[],t=[];
  const point=d=>{let i=1;while(i<at.length-1&&at[i]<d)i++;const u=(d-at[i-1])/((at[i]-at[i-1])||1);return [pts[i-1][0]+(pts[i][0]-pts[i-1][0])*u,pts[i-1][1]+(pts[i][1]-pts[i-1][1])*u];};
  let time=0;
  for(let d=0;d<=L+STEP;d+=STEP){
   const x=Math.min(d,L),[px,py]=point(x);
   const near=Math.min(...harbours.map(p=>Math.hypot((p.cx??p.x)-px,(p.cy??p.y)-py)));
   const speed=Math.max(.6,Math.min(cruise,Math.sqrt(2*ACCEL*x+.36),Math.sqrt(2*ACCEL*(L-x)+.36),near<HARBOUR.radius?HARBOUR.knots*KNOT:Infinity));
   s.push(x);t.push(time);time+=STEP/speed;if(x>=L)break;
  }
  // She lies as her berths have her, and turns from that once clear of the quay.
  const heads=[berthOf(line,line.stops[k]),berthOf(line,line.stops[(k+1)%line.stops.length])].map(q=>q?q.heading:null);
  const ends=[at[1],L-at.at(-2)],way=d=>{const [ax,ay]=point(Math.max(0,d-12)),[bx,by]=point(Math.min(L,d+12));return Math.atan2(by-ay,bx-ax);};
  // Where she is on her way at the end of the turn, and which way round she
  // turns to get there: chosen once, so a berth that points against her way
  // (bow in, backing out) never flips her from one side to the other.
  const settled=[way(Math.min(L/2,ends[0]+50)),way(Math.max(L/2,L-ends[1]-50))];
  const turns=heads.map((h,i)=>h===null?0:wrap(settled[i]-h));
  return {pts,at,L,s,t,time:t.at(-1),point,heads,ends,settled,turns};
 });
 // Her minutes at every harbour, the first included.
 const dwell=line.dwell*60,round=legs.reduce((a,l)=>a+l.time+dwell,0),period=Math.max(1,Math.ceil(round/(line.every*60)))*line.every*60;
 line.built={legs,dwell,round,period,length:c?.length||20};
 return line.built;
}

/* Where the line's ferry is at `clock` seconds (the time of day as the page
 * has it: seconds since 1970, UTC): x, y, heading, speed over the ground, and
 * whether she lies alongside, and where. Null for a line without a way. */
function at(line,clock){
 const b=build(line);if(!b)return null;
 let t=((clock%b.period)+b.period)%b.period;const trip=Math.floor(clock/b.period);
 // She leaves the first harbour as the period begins, lies her minutes at each
 // of the others, and at the first again until the next departure.
 for(let k=0;k<b.legs.length;k++){
  if(k){if(t<b.dwell)return {...alongside(line,b,k,t,b.dwell),trip};t-=b.dwell;}
  if(t<b.legs[k].time)return {...under(line,b.legs[k],t),trip};
  t-=b.legs[k].time;
 }
 const rest=b.period-(b.round-b.dwell);
 // Back at the first harbour after the last leg: the next trip's wait.
 return {...alongside(line,b,0,t,rest),trip:trip+1};
}
function alongside(line,b,k,t,wait){
 const berth=berthOf(line,line.stops[k]),pts=b.legs[k].pts,[x,y]=pts[0];
 return {line:line.id,boat:line.boat,x,y,theta:berth?berth.heading:0,speed:0,vx:0,vy:0,alongside:line.stops[k],since:t,leaves:wait-t};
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
/* Her way over the last `seconds`, oldest first, on a grid of `apart` seconds
 * of the clock so that the points stand still in the water: her pose, the
 * clock it was (`c`) and the grid's number. Every window works out the same. */
function history(line,clock,seconds,apart=.5){
 const out=[];
 for(let n=Math.ceil((clock-seconds)/apart);n*apart<=clock;n++){const p=at(line,n*apart);if(p)out.push({...p,c:n*apart,n});}
 return out;
}
/* The stern waves of the ferries out on their lines, as `state` feels them at
 * `clock` (her own time `time`), through the same arms as every boat's
 * (wakes.js). `wakes` is kept by the caller. Null where none can reach her. */
const WAKE_REACH=700,WAKE_ROUND=50;
function wakes(into,clock,time,state,sailed=[],grid=48){
 for(const line of LINES){
  const now=!sailed.includes(line.boat)&&at(line,clock);
  if(!now||Math.hypot(now.x-state.x,now.y-state.y)>WAKE_REACH){into.tracks.delete(line);continue;}
  into.lay(line,history(line,clock,root.SailingWakes.SHIP_LIFE).map(p=>({x:p.x,y:p.y,t:time-(clock-p.c),vx:p.vx,vy:p.vy,boatId:p.boat})),time);
 }
 // Within the grid of the hulls' water round her (boat-water.js) that has the
 // waves already.
 return into.tracks.size?into.reader(state,{reach:WAKE_ROUND,from:.5*grid,to:.9*grid}):null;
}
// The next departure of each line from each of its harbours after `clock`.
function departures(line,clock){
 const b=build(line);if(!b)return [];
 const start=clock-((clock%b.period)+b.period)%b.period;let t=0;const out=[];
 for(let k=0;k<b.legs.length;k++){if(k)t+=b.dwell;out.push({from:line.stops[k],at:start+t});t+=b.legs[k].time;}
 return out.map(d=>d.at<clock?{...d,at:d.at+b.period}:d);
}
// The time of day the page goes by.
const clock=()=>Date.now()/1000;

root.TackFerryLines={LINES,plan,build,at,all,history,wakes,departures,clock,berthOf,wet,HARBOUR};
});
