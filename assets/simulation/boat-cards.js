/* The boat card: what each boat carries and how she is handled, in one place.
 * gear.js, contact.js and course.js read their tables from it, so that a new
 * boat is her config in boats.js and one card here (owner, 29 Dec, point 7).
 *
 * gear: the gear she carries, the keys of gear.js's tools.
 * anchor: anchor mass (kg), chain and rope (m), chain mass (kg/m), the rope's
 *   stiffness EA (N), the pull of the windlass or crew (N), the deepest water
 *   it holds in (m), and windlass: 'big', 'small' or 'hands'.
 * line: a mooring line's stiffness EA (N) and the pull of the crew on it (N).
 * fender: how far fenders stand out and their length (m), and where they hang
 *   as a share of her length from the middle.
 * hove: hove to, the main sheet and how far the jib is hauled to windward (°).
 * draft: how deep the hull itself goes at rest, without keel, boards or
 *   drive (m). The water she leaves is worked out from it and her other
 *   numbers below, so no card holds numbers for wake or waves.
 * mark: the blow her side takes before it marks (J).
 * kick: the jolt when her gear bites: change of speed (m/s) and of pitch rate
 *   (rad/s) for a free boat (powerboat.js).
 * skin: what her side is made of against a quay (contact.js's MATTER).
 * course: the practice course laid for her (course.js).
 * startSheet: how far home the sheet is when she starts under sail, 0 to 1
 *   (index.html). Without it a keelboat starts at .45.
 *
 * A card may also bring what is heard and seen of her, in the form those files
 * use: near (sea-audio.js), hull (hull-audio.js), rig (sail-audio.js),
 * upright, in degrees (helm-view.js), shake and nod (engine-shake.js), camera
 * (craft-camera.js) and guests (guests.js, each seat as the arguments of its
 * seat(): x, y, z, face, floor). The boats that came before the card still
 * keep theirs in those files (owner, 30 Dec: scaling change 2).
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const CARDS={
 laser:{
  // Day 2017, figur 1: kølen 9 cm under vandet ved 160 kg.
  draft:.09,
  gear:['board','rudder','anchor','release','vang','berth'],
  anchor:{mass:2.5,chain:2,rope:48,chainMass:.7,EA:2e4,pull:260,maxDepth:18,windlass:'hands'},
  line:[1.5e4,120],
  mark:40,
  course:{expectedUpwindVMG:1.8,gateWidth:16, roundingRadius:5, reach:1}
 },
 optimist:{
  // Modellen flydende i ro, uden sværd.
  draft:.07,
  // The Optimist's rudder is a fixed blade; her daggerboard is pulled up by hand.
  gear:['board','anchor','release','vang','berth'],
  anchor:{mass:1.5,chain:1,rope:20,chainMass:.4,EA:9e3,pull:150,maxDepth:10,windlass:'hands'},
  line:[9e3,80],
  mark:30
 },
 dinghy:{
  // Modellen flydende i ro, uden køl; Melges 32 ORC-attest styrer skroget.
  draft:.23,
  kick:{dv:.07,dw:.08},
  gear:['anchor','release','heaveTo','vang','traveller','engine','furl','berth','fenders'],
  // Her line goes to a cockpit winch. Two hands alone lose to a fresh wind.
  anchor:{mass:10,chain:6,rope:85,chainMass:1.4,EA:6e4,pull:1200,maxDepth:26,windlass:'hands'},
  line:[6e4,450],
  fender:{across:.20,length:.58,at:[-.32,-.13,.05,.21]},
  hove:{sheet:.55,jib:58},
  mark:60,
  course:{expectedUpwindVMG:3.0,gateWidth:34, roundingRadius:10,reach:1.1}
 },
 folkboat:{
  // Modellen flydende i ro; klassereglen giver 1,20 m med kølen.
  draft:.51,
  gear:['anchor','release','heaveTo','vang','traveller','mooring','berth','fenders'],
  anchor:{mass:12,chain:6,rope:25,chainMass:1,EA:5e4,pull:500,maxDepth:16,windlass:'hands'},
  line:[5e4,400],
  fender:{across:.16,length:.50,at:[-.30,-.08,.14]},
  hove:{sheet:.48,jib:60},
  mark:55,
  skin:{name:'wood',mu:1,e:1},
  course:{expectedUpwindVMG:1.9,gateWidth:28, roundingRadius:8, reach:1.1}
 },
 '12metre':{
  // Modellen flydende i ro; klassemålet er 2,67 m med kølen (tolvmeter.js).
  draft:1.56,
  // An auxiliary diesel for the harbour (owner, 31 Dec). A big anchor, hauled by the crew.
  gear:['anchor','release','heaveTo','vang','traveller','engine','berth','fenders'],
  anchor:{mass:70,chain:30,rope:80,chainMass:3.2,EA:2e5,pull:5000,maxDepth:32,windlass:'hands'},
  line:[1.6e5,1600],
  fender:{across:.30,length:.90,at:[-.28,-.10,.06,.20]},
  hove:{sheet:.45,jib:60},
  mark:110,
  skin:{name:'wood',mu:1,e:1},
  course:{expectedUpwindVMG:3.0,gateWidth:64, roundingRadius:20,reach:1.25},
  near:32,
  hull:{hard:.3,lap:.70,flow:[.4,3.6,.44],fast:[2.6,5.5,.40],rate:.82,long:6,slap:'glass',splash:.85},
  rig:{rig:1.05,halyard:.8,pitch:.80,flap:1.05,strain:1,pawl:2200},
  upright:28
 },
 yacht:{
  // Modellen flydende i ro, uden køl; ingen klasse.
  draft:.59,
  kick:{dv:.05,dw:.06},
  gear:['anchor','release','heaveTo','vang','traveller','preventer','pilot','mooring','engine','furl','berth','fenders'],
  anchor:{mass:20,chain:60,rope:70,chainMass:2.3,EA:1.5e5,pull:5000,maxDepth:32,windlass:'big'},
  line:[1.2e5,900],
  fender:{across:.25,length:.76,at:[-.32,-.13,.05,.21]},
  hove:{sheet:.42,jib:62},
  mark:90,
  course:{expectedUpwindVMG:3.8,gateWidth:48, roundingRadius:14,reach:1.2}
 },
 ac75:{
  // Modellen flydende i ro, uden foils; ingen klassemål for skrog alene.
  draft:.43,
  gear:['anchor','release','berth'],
  anchor:{mass:35,chain:20,rope:100,chainMass:2.3,EA:1.8e5,pull:4000,maxDepth:30,windlass:'big'},
  line:[1.6e5,1800],
  mark:60,
  course:{expectedUpwindVMG:7.6,gateWidth:88, roundingRadius:27,reach:1.3}
 },
 ac72:{
  // Modellen flydende i ro, uden foils; ingen klassemål for skrog alene.
  draft:.43,
  gear:['anchor','release','berth'],
  anchor:{mass:45,chain:20,rope:100,chainMass:2.3,EA:1.8e5,pull:4000,maxDepth:30,windlass:'big'},
  line:[1.6e5,1800],
  mark:60,
  course:{expectedUpwindVMG:8.8,gateWidth:104,roundingRadius:32,reach:1.4}
 },
 ferry:{
  // Modellen flydende i ro; oplyst dybgang 2,03 m er med kølen (ferry.js).
  draft:.83,
  kick:{dv:.04,dw:.03},
  gear:['anchor','pilot','berth','fenders'],
  anchor:{mass:70,chain:110,rope:0,chainMass:4,EA:1e7,pull:11000,maxDepth:30,windlass:'big'},
  line:[2.4e5,1600],
  fender:{across:.35,length:1,at:[-.36,-.14,.08,.27]},
  mark:1500,
  skin:{name:'steel',mu:.9,e:.9,give:.05,press:2.4e6,damp:.5}
 },
 faaborg3:{
  // Modellen flydende i ro; oplyst dybgang er med thrustere og køl.
  draft:1.77,
  kick:{dv:.04,dw:.03},
  gear:['anchor','pilot','berth','fenders'],
  anchor:{mass:900,chain:200,rope:0,chainMass:25,EA:1.5e8,pull:90000,maxDepth:35,windlass:'big'},
  line:[3e6,16000],
  fender:{across:.6,length:1.8,at:[-.34,-.12,.12,.28]},
  mark:3500,
  skin:{name:'steel',mu:.9,e:.9,give:.08,press:6e7,damp:.6}
 },
 rib:{
  // Modellen flydende i ro, uden drev.
  draft:.49,
  kick:{dv:.14,dw:.15},
  gear:['anchor','berth','tube'],
  // A small electric windlass under the bow hatch.
  anchor:{mass:12,chain:6,rope:60,chainMass:1.6,EA:7e4,pull:1200,maxDepth:22,windlass:'small'},
  line:[5e4,500],
  skin:{name:'tube',mu:1.2,e:1,give:.16,press:7e4,damp:.22}
 },
 jetski:{
  // Modellen flydende i ro.
  draft:.30,
  gear:['anchor','berth','tube'],
  // A small folding anchor from the locker in the bow, hauled by hand.
  anchor:{mass:1.6,chain:1,rope:24,chainMass:.4,EA:9e3,pull:200,maxDepth:10,windlass:'hands'},
  line:[9e3,180],
  mark:45,
  skin:{name:'plastic',mu:.8,e:1.3}
 },
 mahogni:{
  // Modellen flydende i ro; oplyst dybgang 0,60 m er med skruer (powerboat-lines.js).
  draft:.37,
  kick:{dv:.13,dw:.14},
  gear:['anchor','berth','fenders','tube'],
  // A bright anchor on the fore deck, with a small windlass under the hatch.
  anchor:{mass:14,chain:8,rope:60,chainMass:1.6,EA:7e4,pull:1400,maxDepth:24,windlass:'small'},
  line:[6e4,600],
  fender:{across:.20,length:.56,at:[-.30,-.07,.14]},
  mark:60,
  skin:{name:'wood',mu:1,e:1}
 },
 gummi:{
  // Modellen flydende i ro, uden motorben.
  draft:.14,
  kick:{dv:.20,dw:.27},
  gear:['anchor','berth'],
  // A small folding anchor and a line in a bag, hauled by hand.
  anchor:{mass:2.5,chain:1,rope:24,chainMass:.5,EA:9e3,pull:220,maxDepth:12,windlass:'hands'},
  line:[9e3,180],
  mark:40,
  skin:{name:'tube',mu:1.2,e:1,give:.30,press:3.5e3,damp:.5}
 },
 minijet:{
  // Modellen flydende i ro.
  draft:.20,
  gear:['anchor','berth'],
  anchor:{mass:1.6,chain:1,rope:20,chainMass:.4,EA:9e3,pull:200,maxDepth:10,windlass:'hands'},
  line:[9e3,160],
  mark:35,
  skin:{name:'plastic',mu:.8,e:1.3}
 },
 speedboat:{
  // Modellen flydende i ro, uden drev.
  draft:.40,
  gear:['anchor','berth','tube'],
  // A small folding one and a line in the locker under the bow.
  anchor:{mass:8,chain:4,rope:40,chainMass:1.2,EA:5e4,pull:800,maxDepth:18,windlass:'hands'},
  line:[4e4,420],
  mark:55,
  skin:{name:'laminate',mu:.9,e:1.2}
 },
 racerkat:{
  // No stated draught found; 55 % of the hull depth, as the drawing uses.
  draft:.69,
  kick:{dv:.10,dw:.08},
  gear:['anchor','berth','fenders'],
  // A folding one and a line in a sponson locker.
  anchor:{mass:14,chain:8,rope:50,chainMass:1.6,EA:7e4,pull:1400,maxDepth:22,windlass:'hands'},
  line:[6e4,600],
  fender:{across:.20,length:.56,at:[-.30,-.08,.12]},
  mark:80,
  skin:{name:'laminate',mu:.9,e:1.2},
  near:18,
  hull:{lap:.55,flow:[.4,4,.30],fast:[5,30,.40],rate:.90,long:3.0,slap:'shell',splash:1}
 },
 sportsfisker:{
  // Modellen flydende i ro; oplyst dybgang 1,50 m (sportsfisker.js).
  draft:1.54,
  kick:{dv:.06,dw:.05},
  gear:['anchor','berth','fenders'],
  // A big anchor on the bow pulpit with an electric windlass.
  anchor:{mass:60,chain:80,rope:40,chainMass:3.5,EA:2.5e5,pull:8000,maxDepth:35,windlass:'big'},
  line:[2.5e5,2500],
  fender:{across:.32,length:.90,at:[-.34,-.14,.06,.24]},
  mark:400,
  skin:{name:'laminate',mu:.9,e:1},
  near:24,
  hull:{lap:.60,flow:[.4,4,.34],fast:[5,20,.34],rate:.80,long:3.4,slap:'shell',splash:1},
  shake:{shift:.0030,roll:.0011,kick:.006,order:.75,idle:600,fast:1600},nod:.004,
  camera:{
   dip:.07,
   chase:{back:28,side:8,up:8.5,look:[8,-2.2],grow:.15},
   top:{up:55,grow:.40,back:30,look:-3},
   side:{out:28,up:3.6,ahead:2,look:1.9,grow:.10},
   // At the skipper's eyes on the flybridge, over the screen and the bow.
   aboard:{eye:[-.95,4.95,.35],look:[10,2.4,0],fov:68}
  },
  // Beside the skipper's bench on the flybridge, the fighting chair and the lid aft.
  guests:{max:3,seats:[[.20,3.74,-.35,0,3.19],[-5.85,1.27,0,2,.55],[-.55,3.72,1.45,-1,3.19]],dog:[-4.6,.57,.9]}
 },
 wakeboard:{
  // Her own simulation at rest with empty tanks: the keel .36 m under.
  draft:.36,
  kick:{dv:.12,dw:.12},
  gear:['anchor','berth','fenders','tube','ballast','surf','wedge'],
  anchor:{mass:10,chain:5,rope:45,chainMass:1.4,EA:6e4,pull:1000,maxDepth:20,windlass:'hands'},
  line:[5e4,450],
  fender:{across:.20,length:.56,at:[-.30,-.07,.14]},
  mark:60,
  skin:{name:'laminate',mu:.9,e:1.2},
  near:14.6,
  hull:{lap:.55,flow:[.4,4,.30],fast:[5,20,.30],rate:.94,long:3.0,slap:'shell',splash:1}
 },
 windsurfer:{
  // Modellen flydende i ro, uden finne.
  draft:.08,
  gear:[],
  mark:25,
  skin:{name:'plastic',mu:.8,e:1.2}
 },
 skiff:{
  // Modellen flydende i ro, uden sværd.
  draft:.10,
  gear:['board','anchor','release','vang','berth','balance'],
  // As for the Laser: a small folding one, taken along for a stop.
  anchor:{mass:2.5,chain:2,rope:48,chainMass:.7,EA:2e4,pull:300,maxDepth:18,windlass:'hands'},
  line:[1.5e4,150],
  mark:40,
  course:{expectedUpwindVMG:2.9,gateWidth:26, roundingRadius:8, reach:1.2}
 },
 '29er':{
  // Modellen flydende i ro, uden sværd.
  draft:.12,
  gear:['board','anchor','release','vang','berth','balance'],
  anchor:{mass:2,chain:1.5,rope:40,chainMass:.6,EA:1.5e4,pull:280,maxDepth:16,windlass:'hands'},
  line:[1.2e4,130],
  mark:35,
  course:{expectedUpwindVMG:2.7,gateWidth:24, roundingRadius:7, reach:1.2}
 },
 longship:{
  // Modellen flydende i ro; Skuldelev 2 har 0,95 m med kølen (vikingeskibsmuseet.dk).
  draft:.58,
  // The longship's oars take the engine's place: the same keys and the same lever.
  gear:['anchor','engine','berth'],
  // A forged iron anchor on a walrus-hide rope, hauled in by many hands.
  anchor:{mass:20,chain:3,rope:60,chainMass:1,EA:3e4,pull:2400,maxDepth:24,windlass:'hands'},
  line:[6e4,900],
  mark:250
 },
 hobie16:{
  // Modellen flydende i ro; et skrog, uden sværd.
  draft:.26,
  startSheet:.30,
  // No daggerboard and no kicker: the sheet, a small anchor and the two on the wire.
  gear:['anchor','release','berth','balance'],
  anchor:{mass:2.5,chain:2,rope:40,chainMass:.7,EA:2e4,pull:300,maxDepth:16,windlass:'hands'},
  line:[2e4,180],
  mark:35,
  skin:{name:'laminate',mu:.9,e:1.2},
  course:{expectedUpwindVMG:3.2,gateWidth:26, roundingRadius:8, reach:1.2},
  near:14.5,
  hull:{hard:1.05,lap:.48,flow:[.3,2.8,.34],fast:[3,9,.44],rate:1.10,long:2.3,slap:'shell',splash:1},
  rig:{rig:.55,halyard:0,pitch:1.05,flap:1,strain:.3,pawl:3000},
  // She sails with a hull in the air, so she is further over than a dinghy before it counts.
  upright:18
 }
};
// The water a boat leaves and stirs, worked out from her own numbers alone
// (owner, 30 Dec: water lives in shared code, a boat only has her numbers).
// Power laws fitted to the figures the boats had when each was set by hand, so
// that they look as before. L is the waterline, B the beam of all hulls in the
// water, T the hull's draught and m the mass. Above the size of the largest
// displacement hull fitted to, the long wake is the hulls' water's own
// (boat-water.js), so the figures grow no further.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const waterline=m=>m.referenceWaterline??m.length*.91;
const draftOf=m=>m.draft??CARDS[m.id]?.draft??m.hullDepth*.55;
// What kind of hull and drive she is.
const form=m=>{
 const motor=m.kind==='motor'&&!m.sailboard,foil=m.kind==='foiler';
 return {motor,foil,planing:!!(m.vee||m.planing),cat:!!m.hullOffsets,
  // A round, full motor hull with screws under her: she shoves a ship's waves
  // and leaves slow eddies.
  shipHull:m.kind==='motor'&&!m.vee,
  // A short open boat with an outboard: too narrow for the shared water grid.
  tender:motor&&!m.jet&&m.length<4};
};
function water(m){
 const f=form(m),L=f.foil?waterline(m):Math.min(12.5,waterline(m)),B=Math.min(5,(m.hullBeam??m.beam)*(m.hullOffsets?.length||1));
 const T=clamp(draftOf(m),.05,.83),mass=Math.min(22500,m.mass);
 return {
  // Width of the track, in beams.
  wake:.316*L**.242*(f.motor?1.262:1)*(f.motor&&f.planing?1.184:1)*(f.foil?.68:1),
  // The least height a hard blow of the bow or a side raises, m.
  wave:.0566*L**.232*B**.233*(f.motor?1.273:1)*(f.foil?.856:1),
  // Between the samples of her track, m.
  spacing:Math.min(.67,.387*B**.391*T**.152*(f.cat?1.221:1)),
  // How long the track lasts, s.
  life:12.4*L**.369*(f.motor?1.078:1)*(f.foil?.566:1),
  // How fast the foam answers, s: a heavy, deep hull is slower.
  response:.0278*mass**.222*T**-.143*(f.motor?1.167:1)*(f.planing?.915:1)
 };
}
// What a boat that is loaded to throw a big wave does to it, from numbers she
// may carry (read from her state first, so that they can change under way):
// wakeBallast, the water in her tanks now (kg, part of her mass already);
// sternTrim, how far the wedge or tabs hold her stern down (0 to 1);
// surfSide, the side the surf gate throws the wave (-1 port, 1 starboard, 0 none).
// rise times the stern wave's height, steep divides its length, side moves it
// that way. Null for a boat with none of them.
function surf(m,s){
 const ballast=s?.wakeBallast??m.wakeBallast??0,trim=clamp(s?.sternTrim??m.sternTrim??0,0,1),side=Math.sign(s?.surfSide??m.surfSide??0);
 if(!(ballast>0||trim||side))return null;
 const share=clamp(ballast/m.mass,0,.6);
  // The surf wave stands as high as her size and her water make it: fully
 // ballasted with the stern held down, about .8 of the cube root of the water
 // she displaces, in metres. Each of the three works by itself: with empty
 // tanks the gate or the wedge alone still shapes a small wave from her own
 // hull, about a third of the full one, as on a real wake boat.
 const height=.93*Math.cbrt(m.mass/1025)*(.35+.65*clamp(share/.4,0,1))*(.65+.35*trim);
 return {rise:1+1.5*share+.5*trim,steep:1+.5*share+.25*trim,side,height};
}
// The size of the cells of the water round her (boat-water.js): a ship's long
// waves need larger ones, the larger the more tonnes she has for each metre of
// waterline. 0 for the usual cells, 1 for a small ship, 2 for a big one.
const sizeClass=m=>!form(m).shipHull?0:m.mass/waterline(m)>6000?2:1;
// One thing of every card that has it, by boat id: the tables the files held.
const table=key=>Object.fromEntries(Object.entries(CARDS).filter(([,c])=>key in c).map(([id,c])=>[id,c[key]]));
root.SailingBoatCards={CARDS,table,water,form,draftOf,surf,sizeClass};
});
