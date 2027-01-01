// Going ashore: where one can stand and walk in Faaborg harbour, and how close
// one must be to step aboard. The rules of assets/walk.js against the real map.
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createSimulation}=require('../assets/simulation/node'),Walk=require('../assets/walk');

const sim=createSimulation(),town=sim.town,slip=sim.slipway,port=town.port;
const walk=Walk.rules({town,slip,world:sim.terrain,tow:sim.tow});

// A straight quay edge with a few metres of free ground inside it and water
// outside: the middle of it, the way along it and the way inland.
function freeQuay(length){
  for(const island of sim.terrain.ISLANDS.filter(i=>i.id==='fyn'||i.id==='faaborg-havnekvarter'))for(const [from,to] of island.quays||[])for(let i=from+1;i<=to;i++){
    const a=island.points[i-1],b=island.points[i],len=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/len,uy=(b.y-a.y)/len;
    if(len<length||!town.inside(a.x,a.y)||!town.inside(b.x,b.y))continue;
    for(const side of [1,-1]){
      const nx=-uy*side,ny=ux*side,at=(s,d)=>({x:a.x+ux*s+nx*d,y:a.y+uy*s+ny*d});
      for(let s=0;s+length<=len;s+=2){
        const run=Array.from({length:length*4+1},(_,k)=>at(s+k/4,1.2));
        if(run.every(p=>walk.stand(p.x,p.y)!==null)&&Array.from({length:12},(_,k)=>at(s+k*length/12,-3)).every(p=>walk.ground(p.x,p.y)===null))return {at,s,ux,uy,nx,ny};
      }
    }
  }
}
const quay=freeQuay(30);
const stand=p=>({...p,h:walk.stand(p.x,p.y)});

test('one can walk 30 metres along a quay in Faaborg',()=>{
  assert.ok(quay,'a free stretch of quay');
  let at=stand(quay.at(quay.s,1.2));
  for(let i=0;i<30*60/1.8;i++)at=walk.move(at,quay.ux*.03,quay.uy*.03);
  assert.ok(Math.hypot(at.x-quay.at(quay.s+30,1.2).x,at.y-quay.at(quay.s+30,1.2).y)<.1);
});

test('a bollard does not hold him: he goes round it',()=>{
  const post=sim.terrain.mooringsOf('faaborg-havn').find(q=>{const near=(x,y)=>Math.hypot(x-quay.at(quay.s+15,0).x,y-quay.at(quay.s+15,0).y);return q.what==='bollard'&&near(q.x,q.y)<15;});
  assert.ok(post);
  const along=(post.x-quay.at(0,0).x)*quay.ux+(post.y-quay.at(0,0).y)*quay.uy,from=quay.at(along-2,.75);
  let at={...from,h:walk.stand(from.x,from.y)??1.5};
  for(let i=0;i<300;i++)at=walk.move(at,quay.ux*.03,quay.uy*.03);
  assert.ok((at.x-post.x)*quay.ux+(at.y-post.y)*quay.uy>1,'past it');
});

test('the water stops him, also with a long stride',()=>{
  let at=stand(quay.at(quay.s+5,1.2));
  for(const stride of [.03,.5,6]){
    const to=walk.move(at,-quay.nx*stride*(stride<1?100:1),-quay.ny*stride*(stride<1?100:1));
    assert.notEqual(walk.ground(to.x,to.y),null);
    assert.ok((to.x-quay.at(0,0).x)*quay.nx+(to.y-quay.at(0,0).y)*quay.ny>-.3,'never past the edge');
  }
});

test('nowhere in a house, a pole or a parked car',()=>{
  let houses=0;
  for(const [,,,,angle,...parts] of [...port.buildings,...port.town])for(let k=0;k<parts.length;k+=4){
    const x=port.cx+parts[k],y=port.cy+parts[k+1];if(!town.inside(x,y)||town.roof(x,y)<0)continue;
    assert.equal(walk.stand(x,y),null);houses++;
  }
  assert.ok(houses>100,`${houses} houses`);
  for(const [x,y] of town.STANDING.poles)assert.equal(walk.stand(port.cx+x,port.cy+y),null);
  for(const [x,y] of town.STANDING.things)assert.equal(walk.stand(port.cx+x,port.cy+y),null);
});

test('a wall stops him, and he never ends up inside it',()=>{
  // From all round each of the first houses, straight at its middle.
  let tried=0;
  for(const [,,,,,x,y] of port.buildings.slice(0,60))for(let k=0;k<8;k++){
    const c=Math.cos(k*Math.PI/4),s=Math.sin(k*Math.PI/4),from={x:port.cx+x+c*14,y:port.cy+y+s*14},h=walk.stand(from.x,from.y);
    if(h===null)continue;const to=walk.move({...from,h},-c*14,-s*14);tried++;
    assert.notEqual(walk.stand(to.x,to.y),null);
  }
  assert.ok(tried>50,`${tried} walks`);
});

test('the jetties carry him, the slipway walls do not',()=>{
  const plank=port.docks.find(d=>!d[1]&&!d[4]&&d[2].length>1),[[ax,ay],[bx,by]]=plank[2];
  assert.ok(walk.ground((ax+bx)/2,(ay+by)/2)>.9);
  const j=slip.world(10,slip.jetty.at),wall=slip.world(6,slip.wall.at);
  assert.equal(walk.ground(j.x,j.y),slip.jetty.deck);
  assert.equal(walk.ground(wall.x,wall.y),null);
});

test('E aboard only when close to the hull',()=>{
  const boat=Walk.hullOf({x:0,y:0,theta:0},{length:6,beam:2});
  assert.ok(Walk.canBoard(boat,0,2.5));
  assert.ok(Walk.canBoard(boat,-4.5,0));
  assert.ok(!Walk.canBoard(boat,0,4));
  assert.ok(!Walk.canBoard(boat,10,0));
  // Turned across, the same spot by her side is off her end.
  assert.ok(!Walk.canBoard({...boat,theta:Math.PI/2},3.6,0));
});

test('there is a footing beside a boat that lies along the quay',()=>{
  const q=quay.at(quay.s+10,-1.3),boat=Walk.hullOf({x:q.x,y:q.y,theta:Math.atan2(quay.uy,quay.ux)},{length:4.2,beam:1.4});
  const spot=Walk.landingSpot(walk,boat);
  assert.ok(spot&&Walk.canBoard(boat,spot.x,spot.y));
  assert.equal(Walk.landingSpot(walk,{...boat,x:boat.x-quay.nx*20,y:boat.y-quay.ny*20}),null,'not from out on the water');
});

test('only a boat that is made fast and lies still is left',()=>{
  const berth={phase:'fast',lines:[1,2,3,4]};
  assert.ok(Walk.moored({vx:0,vy:0,gear:{berth}}));
  assert.ok(Walk.moored({vx:0,vy:0,motor:{moored:true}}));
  assert.ok(!Walk.moored({vx:0,vy:0,gear:{}}));
  assert.ok(!Walk.moored({vx:1,vy:0,gear:{berth}}));
  assert.ok(!Walk.moored({vx:0,vy:0,gear:{berth:{...berth,off:.3}}}));
  assert.ok(!Walk.moored({vx:0,vy:0,capsized:true,gear:{berth}}));
});

test('the boat weighs less while the helm is ashore', () => {
  const sim = require('../assets/simulation/node.js').createSimulation();
  for (const [id, gone] of [['rib', 80], ['dinghy', 80], ['racer', null]]) {
    const all = sim.profiles.get(id), left = sim.profiles.get({ boatId: id, ashore: true });
    assert.ok(left.mass < all.mass && left.crewMass > 0);
    if (gone) assert.ok(Math.abs(all.mass - left.mass - gone) < 1e-6);
    assert.equal(sim.profiles.get({ boatId: id }).mass, all.mass);
  }
});

test('every boat sails on without an invalid number while the helm is ashore', () => {
  const sim = require('../assets/simulation/node.js').createSimulation();
  const env = { speed: 8, direction: 200, gusts: .2, waveHeight: .4, shelter: false };
  const bad = (v, at = '', d = 0) => typeof v === 'number' ? Number.isFinite(v) ? null : at
    : v && typeof v === 'object' && d < 5 ? Object.keys(v).map(k => bad(v[k], at + '.' + k, d + 1)).find(Boolean) ?? null : null;
  for (const { id } of sim.profiles.ALL) {
    const all = sim.profiles.get(id), left = sim.profiles.get({ boatId: id, ashore: true });
    assert.ok(left.mass > 0 && left.mass <= all.mass && left.crewMass > 0, id);
    const s = sim.createBoat(id, { x: 0, y: -16000, theta: 0, vx: 0, vy: 0 }, env);
    const sail = seconds => { for (let i = 0; i < seconds / sim.fixedDt; i++) sim.stepBoat(s, { steer: 0, trim: 0, motor: { throttle: 0 } }, env, sim.fixedDt); };
    sail(1);
    for (const ashore of [true, false]) {
      s.ashore = ashore;
      const heel = s.heel, rate = s.heelRate;
      sail(sim.fixedDt);
      // No jolt in the step where the weight leaves or comes back.
      assert.ok(Math.abs(s.heel - heel) < .05 && Math.abs(s.heelRate - rate) < 2, `${id} jolts: ${s.heel - heel} ${s.heelRate - rate}`);
      sail(2);
      assert.equal(bad(s), null, id);
    }
  }
});

// From a low boat to a high quay he stood upright in the air before the wall:
// his hips went up to the quay while his feet stayed on the tube, further
// than legs reach. Whatever the heights, the feet stay within reach of the
// hips all the way over.
test('climbing over the side, the feet stay within reach of the hips', () => {
  require('../assets/craft-kit');
  const kit = global.TackCraftKit, body = kit.body;let seen;
  kit.body = o => { seen = o; return {}; };
  try {
    for (const [D, Q] of [[1.1, 1.4], [.8, 1.45], [.35, 1.5], [.25, 1.9], [1.6, 1.3]]) {
      let leg = 0;
      for (let k = 0; k <= 1.0001; k += .01) {
        Walk.climb(k, { D, Q, sR: .9, sE: 1.3, sL: 2.3 });
        for (const f of seen.feet) leg = Math.max(leg, Math.hypot(f.x - seen.pelvis.x, f.y - seen.pelvis.y));
      }
      assert.ok(leg < 1.0, `deck ${D}, quay ${Q}: a foot ${leg.toFixed(2)} m from the hips`);
    }
  } finally { kit.body = body; }
});

// On the Sportsfisker he went ashore through the side of her saloon: the way
// over the side ran from a guess at the helm to a spot abreast her middle.
// From every motor boat he leaves from her open cockpit, and the spot ashore
// lies abreast of it, so the way does not cross her cabin.
test('ashore from the open cockpit, to a spot abreast of it', () => {
  const ids = ['rib', 'jetski', 'mahogni', 'gummi', 'minijet', 'speedboat', 'racerkat', 'sportsfisker', 'wakeboard'];
  for (const id of ids) {
    const m = sim.profiles.get(id), c = m.cockpit, theta = Math.atan2(quay.uy, quay.ux);
    const q = quay.at(quay.s + 2 + m.length / 2, -(Walk.hullOf({ theta }, m).beam / 2 + .55));
    const boat = Walk.hullOf({ x: q.x, y: q.y, theta }, m), spot = Walk.landingSpot(walk, boat);
    assert.ok(spot, id + ': no spot');
    const along = (spot.x - boat.x) * Math.cos(theta) + (spot.y - boat.y) * Math.sin(theta);
    assert.ok(boat.step >= c.minX && boat.step <= c.maxX, id + ': leaves from ' + boat.step + ', not in the cockpit');
    assert.ok(along >= c.minX - .5 && along <= c.maxX + .5, `${id}: spot ${along.toFixed(1)} m along, cockpit ${c.minX}..${c.maxX}`);
  }
});
