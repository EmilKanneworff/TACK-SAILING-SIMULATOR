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
 * draft: how deep the hull itself goes at rest, without keel or drive (m).
 * hove: hove to, the main sheet and how far the jib is hauled to windward (°).
 * mark: the blow her side takes before it marks (J).
 * skin: what her side is made of against a quay (contact.js's MATTER).
 * course: the practice course laid for her (course.js).
 *
 * A card may also bring what is heard and seen of her, in the form those files
 * use: near (sea-audio.js), hull (hull-audio.js), rig (sail-audio.js), wake
 * (hull-water.js) and upright, in degrees (helm-view.js). The boats that came
 * before the card still keep theirs in those files.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const CARDS={
 laser:{
  gear:['board','rudder','anchor','release','vang','berth'],
  anchor:{mass:2.5,chain:2,rope:48,chainMass:.7,EA:2e4,pull:260,maxDepth:18,windlass:'hands'},
  line:[1.5e4,120],
  mark:40,
  course:{expectedUpwindVMG:1.8,gateWidth:16, roundingRadius:5, reach:1}
 },
 optimist:{
  // The Optimist's rudder is a fixed blade; her daggerboard is pulled up by hand.
  gear:['board','anchor','release','vang','berth'],
  anchor:{mass:1.5,chain:1,rope:20,chainMass:.4,EA:9e3,pull:150,maxDepth:10,windlass:'hands'},
  line:[9e3,80],
  mark:30
 },
 dinghy:{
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
  // No engine: a classic racer is towed in. A big anchor, hauled by the crew.
  gear:['anchor','release','heaveTo','vang','traveller','berth','fenders'],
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
  wake:{wake:.66,wave:.17,spacing:.72,life:34,response:.30},
  upright:28
 },
 yacht:{
  gear:['anchor','release','heaveTo','vang','traveller','preventer','pilot','mooring','engine','furl','berth','fenders'],
  anchor:{mass:20,chain:60,rope:70,chainMass:2.3,EA:1.5e5,pull:5000,maxDepth:32,windlass:'big'},
  line:[1.2e5,900],
  fender:{across:.25,length:.76,at:[-.32,-.13,.05,.21]},
  hove:{sheet:.42,jib:62},
  mark:90,
  course:{expectedUpwindVMG:3.8,gateWidth:48, roundingRadius:14,reach:1.2}
 },
 ac75:{
  gear:['anchor','release','berth'],
  anchor:{mass:35,chain:20,rope:100,chainMass:2.3,EA:1.8e5,pull:4000,maxDepth:30,windlass:'big'},
  line:[1.6e5,1800],
  mark:60,
  course:{expectedUpwindVMG:7.6,gateWidth:88, roundingRadius:27,reach:1.3}
 },
 ac72:{
  gear:['anchor','release','berth'],
  anchor:{mass:45,chain:20,rope:100,chainMass:2.3,EA:1.8e5,pull:4000,maxDepth:30,windlass:'big'},
  line:[1.6e5,1800],
  mark:60,
  course:{expectedUpwindVMG:8.8,gateWidth:104,roundingRadius:32,reach:1.4}
 },
 ferry:{
  gear:['anchor','pilot','berth','fenders'],
  anchor:{mass:70,chain:110,rope:0,chainMass:4,EA:1e7,pull:11000,maxDepth:30,windlass:'big'},
  line:[2.4e5,1600],
  fender:{across:.35,length:1,at:[-.36,-.14,.08,.27]},
  mark:1500,
  skin:{name:'steel',mu:.9,e:.9,give:.05,press:2.4e6,damp:.5}
 },
 faaborg3:{
  gear:['anchor','pilot','berth','fenders'],
  anchor:{mass:900,chain:200,rope:0,chainMass:25,EA:1.5e8,pull:90000,maxDepth:35,windlass:'big'},
  line:[3e6,16000],
  fender:{across:.6,length:1.8,at:[-.34,-.12,.12,.28]},
  mark:3500,
  skin:{name:'steel',mu:.9,e:.9,give:.08,press:6e7,damp:.6}
 },
 rib:{
  gear:['anchor','berth','tube'],
  // A small electric windlass under the bow hatch.
  anchor:{mass:12,chain:6,rope:60,chainMass:1.6,EA:7e4,pull:1200,maxDepth:22,windlass:'small'},
  line:[5e4,500],
  skin:{name:'tube',mu:1.2,e:1,give:.16,press:7e4,damp:.22}
 },
 jetski:{
  gear:['anchor','berth','tube'],
  // A small folding anchor from the locker in the bow, hauled by hand.
  anchor:{mass:1.6,chain:1,rope:24,chainMass:.4,EA:9e3,pull:200,maxDepth:10,windlass:'hands'},
  line:[9e3,180],
  mark:45,
  skin:{name:'plastic',mu:.8,e:1.3}
 },
 mahogni:{
  gear:['anchor','berth','fenders','tube'],
  // A bright anchor on the fore deck, with a small windlass under the hatch.
  anchor:{mass:14,chain:8,rope:60,chainMass:1.6,EA:7e4,pull:1400,maxDepth:24,windlass:'small'},
  line:[6e4,600],
  fender:{across:.20,length:.56,at:[-.30,-.07,.14]},
  mark:60,
  skin:{name:'wood',mu:1,e:1}
 },
 gummi:{
  gear:['anchor','berth'],
  // A small folding anchor and a line in a bag, hauled by hand.
  anchor:{mass:2.5,chain:1,rope:24,chainMass:.5,EA:9e3,pull:220,maxDepth:12,windlass:'hands'},
  line:[9e3,180],
  mark:40,
  skin:{name:'tube',mu:1.2,e:1,give:.30,press:3.5e3,damp:.5}
 },
 minijet:{
  gear:['anchor','berth'],
  anchor:{mass:1.6,chain:1,rope:20,chainMass:.4,EA:9e3,pull:200,maxDepth:10,windlass:'hands'},
  line:[9e3,160],
  mark:35,
  skin:{name:'plastic',mu:.8,e:1.3}
 },
 speedboat:{
  gear:['anchor','berth','tube'],
  // A small folding one and a line in the locker under the bow.
  anchor:{mass:8,chain:4,rope:40,chainMass:1.2,EA:5e4,pull:800,maxDepth:18,windlass:'hands'},
  line:[4e4,420],
  mark:55,
  skin:{name:'laminate',mu:.9,e:1.2}
 },
 racerkat:{
  gear:['anchor','berth','fenders'],
  // A folding one and a line in a sponson locker.
  anchor:{mass:14,chain:8,rope:50,chainMass:1.6,EA:7e4,pull:1400,maxDepth:22,windlass:'hands'},
  line:[6e4,600],
  fender:{across:.20,length:.56,at:[-.30,-.08,.12]},
  mark:80,
  skin:{name:'laminate',mu:.9,e:1.2},
  near:18,
  hull:{lap:.55,flow:[.4,4,.30],fast:[5,30,.40],rate:.90,long:3.0,slap:'shell',splash:1},
  wake:{wake:.80,wave:.15,spacing:.56,life:30,response:.2,beside:.5}
 },
 sportsfisker:{
  gear:['anchor','berth','fenders'],
  // A big anchor on the bow pulpit with an electric windlass.
  anchor:{mass:60,chain:80,rope:40,chainMass:3.5,EA:2.5e5,pull:8000,maxDepth:35,windlass:'big'},
  line:[2.5e5,2500],
  fender:{across:.32,length:.90,at:[-.34,-.14,.06,.24]},
  mark:400,
  skin:{name:'laminate',mu:.9,e:1},
  near:24,
  hull:{lap:.60,flow:[.4,4,.34],fast:[5,20,.34],rate:.80,long:3.4,slap:'shell',splash:1},
  wake:{wake:.82,wave:.17,spacing:.62,life:34,response:.28,beside:.4}
 },
 wakeboard:{
  // Her own simulation at rest with empty tanks: the keel .36 m under.
  draft:.36,
  gear:['anchor','berth','fenders','tube','ballast','surf','wedge'],
  anchor:{mass:10,chain:5,rope:45,chainMass:1.4,EA:6e4,pull:1000,maxDepth:20,windlass:'hands'},
  line:[5e4,450],
  fender:{across:.20,length:.56,at:[-.30,-.07,.14]},
  mark:60,
  skin:{name:'laminate',mu:.9,e:1.2},
  near:14.6,
  hull:{lap:.55,flow:[.4,4,.30],fast:[5,20,.30],rate:.94,long:3.0,slap:'shell',splash:1},
  wake:{wake:.76,wave:.15,spacing:.52,life:28,response:.2,beside:.55}
 },
 windsurfer:{
  gear:[],
  mark:25,
  skin:{name:'plastic',mu:.8,e:1.2}
 },
 skiff:{
  gear:['board','anchor','release','vang','berth','balance'],
  // As for the Laser: a small folding one, taken along for a stop.
  anchor:{mass:2.5,chain:2,rope:48,chainMass:.7,EA:2e4,pull:300,maxDepth:18,windlass:'hands'},
  line:[1.5e4,150],
  mark:40,
  course:{expectedUpwindVMG:2.9,gateWidth:26, roundingRadius:8, reach:1.2}
 },
 '29er':{
  gear:['board','anchor','release','vang','berth','balance'],
  anchor:{mass:2,chain:1.5,rope:40,chainMass:.6,EA:1.5e4,pull:280,maxDepth:16,windlass:'hands'},
  line:[1.2e4,130],
  mark:35,
  course:{expectedUpwindVMG:2.7,gateWidth:24, roundingRadius:7, reach:1.2}
 },
 longship:{
  // The longship's oars take the engine's place: the same keys and the same lever.
  gear:['anchor','engine','berth'],
  // A forged iron anchor on a walrus-hide rope, hauled in by many hands.
  anchor:{mass:20,chain:3,rope:60,chainMass:1,EA:3e4,pull:2400,maxDepth:24,windlass:'hands'},
  mark:250
 },
 hobie16:{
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
  wake:{wake:.45,wave:.075,spacing:.34,life:20,response:.11},
  // She sails with a hull in the air, so she is further over than a dinghy before it counts.
  upright:18
 }
};
// One thing of every card that has it, by boat id: the tables the files held.
const table=key=>Object.fromEntries(Object.entries(CARDS).filter(([,c])=>key in c).map(([id,c])=>[id,c[key]]));
root.SailingBoatCards={CARDS,table};
});
