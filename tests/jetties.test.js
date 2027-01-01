'use strict';
// The jetties that come from the map (scripts/extract-jetties.cjs): they stand
// clear of what is moored, built and sailed, and a boat feels them.
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node');
const sim=createSimulation(),C=sim.contact,W=sim.terrain;
const scope={};require('../assets/sea-chart.js')(scope);
const {ports,ferryRoute}=scope.SeaChart;
const added=ports.flatMap(port=>port.docks.filter(d=>d[6]).map(d=>({port,id:d[0],line:d[2],width:d[3],closed:d[4],floating:d[5]})));

const segment=(x,y,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);};
const distance=(x,y,line)=>Math.min(...line.slice(1).map((b,i)=>segment(x,y,line[i],b)));
const along=(line,step=.3)=>line.slice(1).flatMap((b,i)=>{const a=line[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step));return Array.from({length:n+1},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
const inside=(x,y,p)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[u,v]=p[j];if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)hit=!hit;}return hit;};

test('the harbours have the jetties of the map',()=>{
 assert.ok(added.length>=25,`${added.length} added`);
 assert.ok(added.filter(d=>d.port.id==='faaborg-havn').length>=20,'Faaborg');
});

test('no jetty from the map goes through a moored boat, a house or the ferry lane',()=>{
 for(const {port,id,line,width} of added){
  const cx=port.cx??port.x,cy=port.cy??port.y,points=along(line);
  for(const [x,y,bearing,length,kind] of port.boats||[]){
   const a=bearing*Math.PI/180,half=length*(kind===2||kind>3?.11:.15),r=length/2-half,c=Math.cos(a)*r,s=Math.sin(a)*r;
   for(const [u,v] of along([[cx+x-c,cy+y-s],[cx+x+c,cy+y+s]]))assert.ok(distance(u,v,line)>=width/2+half,`${id} through a boat in ${port.id}`);
  }
  for(const b of [...port.buildings||[],...port.town||[]]){
   const c=Math.cos(b[4]),s=Math.sin(b[4]);
   for(let k=5;k+3<b.length;k+=4){
    const [x,y,w,d]=b.slice(k,k+4),q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[cx+x+i*w/2*c-j*d/2*s,cy+y+i*w/2*s+j*d/2*c]);
    assert.ok(points.every(([u,v])=>!inside(u,v,q)),`${id} through house ${b[0]}`);
   }
  }
  assert.ok(points.every(([x,y])=>distance(x,y,ferryRoute)>8),`${id} in the ferry lane`);
 }
});

test('a boat stops against a jetty from the map, a fixed one and a floating one',()=>{
 const floating=ports.flatMap(port=>port.docks.filter(d=>d[5]).map(d=>({port,id:d[0],line:d[2],width:d[3],floating:1})));
 assert.ok(floating.length>=1);
 let tried=0;
 for(const jetty of [...added.filter(d=>!d.closed),...floating]){
  const {line,width,id}=jetty,z=jetty.floating?.3:.9;
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<6)continue;
   const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;if(W.heightAt(x,y)>-1)continue;
   assert.ok(C.solidAt(x,y,z),`${id} is hard`);tried++;
  }
 }
 assert.ok(tried>10,`${tried} places`);
});

test('a floating jetty lies low and has no piles; a fixed one has them',()=>{
 for(const port of ports.filter(p=>p.scale===1))for(const [id,stone,line,width,closed,floating] of port.docks){
  if(stone||closed)continue;
  const moorings=W.mooringsOf(port.id).filter(q=>distance(q.x,q.y,line)<width/2);
  if(floating){
   assert.ok(moorings.some(q=>q.what==='cleat'&&q.height<.8),`${id} has low cleats`);
   const [x,y]=[(line[0][0]+line[1][0])/2,(line[0][1]+line[1][1])/2];
   if(W.heightAt(x,y)<-1&&!port.docks.some(d=>d[0]!==id&&distance(x,y,d[2])<3))assert.equal(C.solidAt(x,y,.9),null,`${id} has nothing high above it`);
  }else if(Math.hypot(line[1][0]-line[0][0],line[1][1]-line[0][1])>8)assert.ok(moorings.some(q=>q.what==='pile'),`${id} has piles`);
 }
});

test('the jetties off the map take no groyne away',()=>{
 const groynes=docks=>{
  const g={SailingWorld:W,ArchipelagoData:sim.map,SeaChart:{ports:ports.map(p=>({...p,docks:docks(p)}))}};
  require('../assets/coast-data.js')(g);require('../assets/coast.js')(g);return g.SailingCoast.moles();
 };
 const without=groynes(p=>p.docks.filter(d=>!d[6]));
 assert.ok(without.length>10,`${without.length} groynes`);
 assert.deepEqual(groynes(p=>p.docks),without);
});

// A floating jetty is low, and a hull must not be driven up on it by her own
// engine: she would lie across the planks, or come down capsized behind them.
test('no boat with an engine gets up on a floating jetty with the throttle held open', () => {
 const env={speed:0,direction:270,gusts:0,waveHeight:0,chop:0,difficulty:'easy'};
 const jetties=ports.flatMap(port=>port.docks.filter(d=>d[5]).map(d=>({id:d[0],a:d[2][0],b:d[2][1],half:d[3]/2})));
 let tried=0;
 for(const {id,a,b,half} of jetties){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),x=(a[0]+b[0])/2,y=(a[1]+b[1])/2,nx=-(b[1]-a[1])/len,ny=(b[0]-a[0])/len;
  const side=[1,-1].find(k=>[3,5,7,9,12,20,26].every(r=>W.heightAt(x+nx*k*r,y+ny*k*r)<-.8));if(!side)continue;
  for(const {id:boatId} of sim.profiles.ALL.filter(c=>c.kind==='motor'&&!c.sailboard))for(const off of [14,26])for(const turn of [0,20]){
   // A long boat cannot begin clear of it from so close.
   if(sim.profiles.get(boatId).length>off)continue;
   const theta=Math.atan2(-ny*side,-nx*side)+turn*Math.PI/180,e={...env,boatId};
   const s=sim.createBoat(boatId,{x:x-Math.cos(theta)*off,y:y-Math.sin(theta)*off,theta,vx:2*Math.cos(theta),vy:2*Math.sin(theta)},e);
   let least=Infinity;
   for(let i=0;i<10*60;i++){
    sim.stepBoat(s,{difficulty:'easy',steer:0,trim:0,sheetTarget:.5,crewPose:1,motor:{throttle:i<7*60?1:0}},e,1/60);
    least=Math.min(least,((s.x-x)*nx+(s.y-y)*ny)*side);
   }
   tried++;assert.ok(least>half+.4,`${boatId} from ${off} m at ${turn} degrees: her middle came ${least.toFixed(2)} m from the middle of ${id}`);
   assert.ok(!s.capsized,`${boatId} capsized at ${id}`);
  }
 }
 assert.ok(tried>20,`${tried} runs`);
});
