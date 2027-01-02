/* The Laser's sail as real cloth.
 *
 * The sail is a net of small masses. Threads run along the chord and up the
 * sail, and the diagonals carry shear. Every panel feels the pressure of the air
 * that passes it. The luff sits on a mast that bends, the clew on a boom that
 * the sheet and the kicker hold. The boat feels only what comes through them.
 *
 * Units are SI. Positions are in the boat's own frame: x forward, y up, z to
 * starboard. The net steps on the physics clock and never on the frame clock.
 *
 * Sources
 *  Small steps and compliant threads: Macklin et al., "Small Steps in Physics
 *   Simulation" and "XPBD" (2016 and 2019).
 *  Load along the chord: thin-aerofoil theory with Fourier terms from the local
 *   angle of each panel (Katz & Plotkin, "Low-Speed Aerodynamics", chapter 5).
 *  Time for lift to build: half at once and the rest over some chords of travel,
 *   as in Wagner's step response.
 *  Mast: two tubes, E 60 GPa, I .261 and .0941e-6 m4 (Chalmers 2017, table 2).
 *  Sail: luff, foot, leech and area from the class's drawings.
 *  Drag of the loose sail is a result, not a setting: .04 of its area at 5 m/s,
 *   .08-.13 at 8 and .12-.15 at 12. Measured flags lie from there up to .55
 *   (arXiv 2602.06237); they are free at the corner that the boom holds here.
 *  Values marked "estimate" have no measured source.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,DEG=PI/180,G=9.81;
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));

// ---- Net ------------------------------------------------------------------
const ROWS=12,COLS=8,WIDE=COLS+1,HEAD=ROWS*WIDE,NODES=HEAD+1,CLEW=COLS,RATE=480;
// The push of the air is found anew every so many small steps. It changes slowly
// beside the pull in the threads. The Racer's heavier cloth can wait longer: her sails
// lie within .2 cm of where they lay with every second step. Asked only every fourth, a
// mainsail that is let go in 15 m/s would flog a third harder; with every third it does not.
const HOLD=2;
// The Racer has two nets, so hers are reckoned with as few small steps as they bear:
// seven in a sixtieth of a second. With four her cloth trembles and gives so much more
// that she loses a tenth of her drive close-hauled. Threads on the bias and folds are
// soft beside the rest, and are solved in four of the seven, 7/4 as hard. The bias needs
// a little more, for the stiff threads undo some of it in between. So both sails lie
// within 3 cm of where eight whole steps laid them, with the same drive within 1 in 100.
const LEAN=420,EACH={every:1,bias:1,fold:1},OTHER={every:2,bias:2.1,fold:1.75};
const SETUP={
 cloth:.20,          // kg/m2 with seams, battens and window (estimate; 3.8 oz Dacron alone is .16)
 air:.50,            // share of density x chord that has to move with the cloth (a stiff plate drags pi/4, short folds less)
 stretch:60e3,       // N/m along the threads (estimate: polyester sailcloth has 175e3, seams and crimp give more)
 shear:8e3,          // N/m on the bias (estimate)
 narrow:0,           // m: where the sail is narrower than this the threads on the bias, which then lie along the leech, are softer
 slack:120,          // N/m left when a thread is pushed together (estimate)
 bend:.04,           // N m of bending stiffness across the folds (estimate)
 batten:.45,         // N m where the battens lie (estimate)
 crease:.05,         // N s/m that a moving fold loses in the cloth (estimate)
 carry:0,            // 1: air that swings with the cloth is carried on along it, see blow()
 depth:.075,         // depth of the cut, as a share of the chord (estimate, tuned on the polar)
 cutTwist:6*DEG,     // twist that is sewn in (estimate)
 rake:3.6*DEG,       // the mast leans aft in its step: 3.83 m from the top of the lower mast to the aft deck (Rooster's tuning guide, 3.80-3.86 on five boats)
 cutBend:.35,        // m of mast bend the luff curve is cut for (estimate)
 preBend:0,          // m that the mast stands bent before there is any wind
 outhaul:.992,       // boom length to the clew over the length of the foot (estimate)
 mastTip:167,        // N/m at the tip, from the two tubes
 mastMass:1.01,      // kg that move with the tip in the first bending shape, from the two tubes
 mastDamping:4,      // N s/m (estimate)
 boomSpring:2800,    // N/m up at the clew with the kicker at .6 m, from the bending of the boom tube
 kicker:[-.4,-.15,.3], // m that the boom end can rise above level: hard, usual and slack kicker (estimate)
 sheetTop:[-.08,.3],  // m the sheet lets the end rise when hauled home, and more per radian it is eased (estimate, tuned on heel and polar)
 sheetDrop:0,        // m from the boom down to the traveller, or 0: the sheet holds the end down only within 2 degrees of its length
 traveller:0,        // m that its car goes out from the middle
 sheetTurn:120,      // 1/s2, how firmly the sheet stops the boom, over the boom's inertia (as in the shared sheet)
 sheetEnd:48000,     // N m, once the slack in it is out: rope and boom give a degree for 840 N m (estimate)
 sheetSpring:9000,   // N/m when the sheet itself holds the boom end down (estimate)
 grip:.68,           // lift of a sail on a mast over that of thin-aerofoil theory (tuned on the polar)
 suction:.90,        // share of the pull at the leading edge that a mast and cloth keep (tuned on the polar)
 stallEdge:.24,      // load at the leading edge, in radians, where half the flow has let go (tuned on the polar)
 stallLoad:.34,      // the same for the whole section, as lift over 2 pi (tuned on the polar)
 stallTravel:2.2,    // chords of travel before the flow has let go or joined again (estimate)
 most:0              // m/s: faster air counts as this. A tall rig that is flung over would else tear the net; 0 is no limit
};
// Bent shape of the ILCA 7 mast for a load at its tip.
const BENT=[0,.011,.042,.090,.155,.239,.354,.494,.653,.823,1];
const bent=v=>{const t=clamp(v,0,1)*10,i=Math.min(9,Math.floor(t));return BENT[i]+(BENT[i+1]-BENT[i])*(t-i);};
const HEIGHT=new Float64Array(ROWS+1),PSI=new Float64Array(ROWS+1);
for(let j=0;j<=ROWS;j++){HEIGHT[j]=j/ROWS;PSI[j]=bent(j/ROWS);}
const depthAt=u=>u*(1-u)*(1.6-u)/.288;
const SHAPE=new Float64Array(WIDE);
for(let i=0;i<WIDE;i++)SHAPE[i]=depthAt(i/COLS);
const widthOf=(c,v)=>c.sailFoot*(1-v)+(c.sailRoach??0)*Math.sin(PI*v);

// ---- Cuts -----------------------------------------------------------------
// The Racer's two sails, where they are not as the Laser's. She carries laminate
// on a stayed mast, so everything is stiffer. All are estimates unless told.
const RACER_MAIN={...SETUP,carry:1,most:35,
 cloth:.36,          // laminate with seams, four full battens and head board
 stretch:300e3,shear:20e3,slack:400,bend:.15,batten:200,crease:.3,
 depth:.095,
 cutTwist:5*DEG,rake:0,cutBend:.16,preBend:.12,
 mastTip:5500,       // N/m at the masthead, for a bend that grows with the height squared: .35 m in a fresh breeze
 mastMass:12,mastDamping:60,
 boomSpring:120e3,kicker:[-.30,-.05,.45],sheetTop:[-.36,1],sheetDrop:1.2,traveller:.9,sheetEnd:600e3,sheetSpring:250e3,
 grip:.9,stallEdge:.30,stallLoad:.31}; // as the two above, tuned on polar, heel and helm
const RACER_JIB={...SETUP,carry:1,most:35,
 cloth:.32,stretch:300e3,shear:20e3,narrow:2,slack:400,bend:.15,batten:12,crease:.3,
 depth:.11,cutTwist:6*DEG,cutBend:.10,
 mastTip:6100,       // N/m: a stay of 12.2 m with a pull of 14 kN, sagging in a curve
 mastMass:5,mastDamping:40,
 contact:4e3,clewMass:.8,        // kg, ring and blocks
 clewRise:.55,       // m from the tack up to the clew
 sheetSpring:100e3,  // N/m of the sheet
 lead:{aft:.3,y:.74,near:.35,far:1.5,fore:3.6,hard:.15}, // m, where the sheet meets the deck. The crew moves the car
                     // out and forward below the clew as they ease, `aft` of it, as far as the rail lets them,
                     // and pulls the leech down by `hard`.
 open:9,after:.6,    // the clew stands this many degrees out with the boom amidships, for the mainsail bends its air,
                     // and goes out by this share of what the boom does (tuned on the polar)
 haul:3.5,           // m/s that a slack sheet is taken in with
 // The end of a jib lies in the fast air round the mainsail, so its flow holds on
 // longer (Gentry, "The Aerodynamics of Sail Interaction", 1971). How much is tuned on the polar.
 grip:.95,stallEdge:.34,stallLoad:.42};
// Turbåd 43: a cruising mainsail with a small head and a jib with a straight leech,
// on a stayed mast. Like the skiff's, her nets are only for the eye: the physics
// sails her by the table. What differs from the Racer's is scaled to her larger rig
// (estimates, tuned on how the sails stand).
const YACHT_MAIN={...RACER_MAIN,
 // Her nets take turns, mainsail and jib, 15 times a second each. They are drawn only, so
 // they are solved half as often as the sails that drive a boat, with softer threads and
 // folds in every step, the mainsail heavier than hers is and with the air told to her in
 // every step: lighter or stiffer, she shakes by herself at this rate.
 turns:true,rate:210,hold:1,soft:EACH,
 cloth:.60,stretch:120e3,shear:10e3,slack:200,cutBend:.12,preBend:.10,cutTwist:2.3*DEG,rake:0,mastTip:10000,mastMass:20,mastDamping:90,
 tip:.212,            // head over foot, along the chord. A wider head hung caught after a tack in light
                     // air; some narrower ones flog in the net at 6 m/s.
 sheetTurn:430,      // 1/s2: with the shared 120 her large sail stretched the mainsheet 5 degrees
 boomSpring:200e3,kicker:[-.6,-.4,.4],sheetTop:[-1,.3],sheetDrop:.9,traveller:.9,sheetEnd:2e6,sheetSpring:400e3,
 fuller:1.048,       // cut a little over her area: hanging slack, the net gathers 2-4 % of it
 depth:.13,batten:45,grip:1.25,stallEdge:.30,stallLoad:.45}; // with stiffer battens she flogs on broad reaches and runs
const YACHT_JIB={...RACER_JIB,
 cloth:.38,rate:210,soft:EACH,stretch:220e3,shear:14e3,slack:300,mastTip:15000,mastMass:8,mastDamping:60,clewMass:1.4,
 round:.23,          // roach on the leech: hanging slack, the net gathers about 8 % of her area
 foot:.30,           // m that she is set above her tack, clear of the raised bow
 clear:.30,          // m further aft than on the Racer before the mast stands in her way. Her whole leech is
                     // behind the front of the mast, and caught there its head stayed aback after a tack.
 // The crew keeps the lead out at the rail and holds the leech down far out: led
 // as for close-hauled, the upper half of her blew off in a ribbon on a reach.
 lead:{aft:0,y:1.18,near:.55,far:2.1,fore:3.6,hard:1,fade:[60,110]},sheetSpring:140e3,
 open:13,grip:1.15,stallEdge:.40,stallLoad:.49,
 narrowest:.45};      // share of her chord that the net keeps when she is rolled further: narrower, it folds up
// Skiff 49: a square-topped mainsail of film with full battens and a self-tacking jib
// on a carbon mast. Her nets are only for the eye: the physics sails her by the table
// and never hears from them. So they are moved as little as still looks right, once in
// two pictures. There are no measurements of her cloth or her fittings: every number
// is an estimate.
const SKIFF_MAIN={...RACER_MAIN,
 rate:150,            // small steps a second, against the Racer's 420
 cloth:.22,           // kg/m2 of laminate film with seams and battens, lighter than the Racer's
 stretch:220e3,shear:14e3,slack:300,bend:.10,crease:.2, // film is a little softer and smoother than the Racer's heavier cloth
 batten:60,           // full battens, which carry the roach and the square head
 depth:.095,cutTwist:5*DEG,rake:0,cutBend:.14,preBend:.08, // a flat cut with its mast upright, curved for a mast that bends
 mastTip:3200,mastMass:4,mastDamping:35, // a slim carbon mast
 boomSpring:40e3,kicker:[-.20,.02,.45], // a light boom, and the three settings of the kicker
 sheetTop:[-.40,1.6], // m that the sheet holds the clew down: hard when sheeted in, freer as it is let out
 sheetDrop:.8,sheetEnd:200e3,sheetSpring:80e3, // a short, stiff sheet of low-stretch line
 traveller:0,         // m: her sheet leads from the middle of the boat
 lowest:0,            // m under the gooseneck that the boom end can come: her strut holds the boom level
 grip:.9,stallEdge:.33,stallLoad:.34}; // how long the flow holds on: less than on the Racer's softer cloth
const SKIFF_JIB={...RACER_JIB,
 rate:150,
 cloth:.20,stretch:220e3,shear:14e3,slack:300,crease:.2, // the same film
 batten:8,depth:.11,cutTwist:6*DEG,cutBend:.07, // short leech battens, cut fuller than her main
 mastTip:4000,mastMass:3,mastDamping:25, // the stay's end moves with the same carbon mast
 contact:3e3,clewMass:.3,clewRise:.35,sheetSpring:40e3,haul:3, // a small, light sail with a light clew block
 // Her sheet runs to a curved track before the mast and crosses by itself. So the
 // jib is cut short along the foot with a round leech, to the same 6.2 m2.
 footLength:1.60,round:.5,clear:.2, // m of foot, the roundness of the leech, and m kept clear before the mast
 lead:{aft:0,y:.47,near:.2,far:.5,fore:.86,hard:.1}, // where her sheet meets the track before the mast
 open:6,after:.3,     // the clew stands this far out with the boom amidships, and follows it out by this share
 grip:.95,stallEdge:.37,stallLoad:.45}; // the slot past the mainsail holds her flow on (Gentry 1971)
// The Folkboat's mainsail and jib are the cruiser's kind of cloth on a wooden mast
// that gives more. All are estimates.
const FOLK_MAIN={...YACHT_MAIN,cloth:.45,mastTip:5000,mastMass:14,mastDamping:60,boomSpring:90e3,sheetEnd:8e5,sheetSpring:200e3,tip:.10};
const FOLK_JIB={...YACHT_JIB,cloth:.32,mastTip:7000,mastMass:5,mastDamping:40,clewMass:.9,round:.14,foot:.08,clear:.1,
 lead:{aft:0,y:.86,near:.4,far:1.3,fore:2.4,hard:.7,fade:[60,110]}};
// The 29er's are the same film on a smaller rig: the jib and its track scaled with it.
const SMALL_JIB={...SKIFF_JIB,footLength:1.22,lead:{aft:0,y:.42,near:.16,far:.40,fore:.68,hard:.08}};
const CUTS={folkboat:{main:FOLK_MAIN,jib:FOLK_JIB},dinghy:{main:RACER_MAIN,jib:RACER_JIB},yacht:{main:YACHT_MAIN,jib:YACHT_JIB},skiff:{main:SKIFF_MAIN,jib:SKIFF_JIB},'29er':{main:SKIFF_MAIN,jib:SMALL_JIB}};
// What one sail is made of and what it hangs from: `x` and `y` are the lower end of
// its luff, `psi` the shape the mast or the stay bends in, `drop` how much of
// that the head follows, and `tall` the height of cloth round each row.
const cuts=new WeakMap();
function cutOf(c,name='main'){
 let all=cuts.get(c);if(!all)cuts.set(c,all={});
 return all[name]||(all[name]=c.sprit?spritCut(c):c.id==='laser'?laserCut(c):name==='jib'?jibCut(c,{...CUTS[c.cut??c.id].jib,...c.jibCloth}):mainCut(c,CUTS[c.cut??c.id].main));
}
const laserCut=c=>({name:'main',S:SETUP,x:c.mastX,y:c.boomY,luff:c.sailLuff,rate:RATE,hold:HOLD,soft:EACH,heights:HEIGHT,psi:bent,drop:1,width:v=>widthOf(c,v),tall:j=>(j?1:.5)*(c.sailLuff/ROWS),
 boom:true,battens:[3,6,9],strut:false,push:1.96,turn:7.9,induced:c.sailInducedCD});
const spaced=heights=>j=>.5*(heights[j+1]-heights[Math.max(0,j-1)]);
// The Optimist's sprit sail has four corners. Its luff is laced to the mast from
// the tack to the throat, and its head runs up and aft from there to the peak,
// which a sprit from low on the mast holds out. So her rows run from the mast to
// the leech and climb as they go: the lowest is the foot and the highest ends at
// the peak. The head node is the throat, and above the top row the cloth is a fan
// from it to the throat. Her mast is short and stiff, her cloth light and full.
// All are estimates unless told.
const SPRIT={...SETUP,
 cloth:.17,depth:.10,cutTwist:8*DEG,rake:2*DEG,cutBend:.04,
 mastTip:1500,       // N/m at the throat: a 50 mm tube of 1.9 m, stiffer than the Laser's 5 m one
 mastMass:.45,mastDamping:3,
 boomSpring:3500,kicker:[-.30,-.10,.25],
 spritMass:.60,      // kg: an aluminium sprit of 2.3 m
 spritGive:2e-6};    // m/N that the sprit and its snotter give
function spritCut(c){
 const {peak,snotter}=c.sprit,foot=c.sailFoot,luff=c.sailLuff,heights=Float64Array.from({length:ROWS+1},(_,j)=>j/ROWS);
 // The end of a row on the leech, from its front on the mast: the leech runs straight from the clew to the peak.
 const end=v=>{const s=Math.min(1,v*ROWS/(ROWS-1));return [foot+(peak.x-foot)*s,peak.y*s-luff*v];};
 const width=v=>Math.hypot(...end(v)),slant=v=>{const [x,y]=end(v);return Math.atan2(y,x);};
 // Cloth round each row: what lies between the lines half way to the rows on either side, over the row's
 // length. The top row has the whole fan up to the throat.
 const at=j=>j>=ROWS?[0,luff,0,luff]:[0,luff*heights[j],...((e,v)=>[e[0],e[1]+luff*v])(end(heights[j]),heights[j])];
 const half=(a,b)=>a.map((q,k)=>.5*(q+b[k]));
 const area=(...p)=>{let a=0;for(let k=0;k<p.length;k+=2){const l=(k+2)%p.length;a+=p[k]*p[l+1]-p[l]*p[k+1];}return .5*Math.abs(a);};
 const tall=Float64Array.from({length:ROWS},(_,j)=>{
  const lo=j?half(at(j-1),at(j)):at(0),hi=j<ROWS-1?half(at(j),at(j+1)):null;
  return (hi?area(lo[0],lo[1],lo[2],lo[3],hi[2],hi[3],hi[0],hi[1]):area(lo[0],lo[1],lo[2],lo[3],peak.x,peak.y,0,luff))/width(heights[j]);
 });
 return {name:'main',S:SPRIT,x:c.mastX,y:c.boomY,luff,rate:RATE,hold:HOLD,soft:EACH,heights,psi:bent,drop:1,width,slant,tall:j=>tall[j],
  boom:true,battens:[],strut:false,push:.9,turn:1.1,induced:c.sailInducedCD,
  sprit:{peak:ROWS*WIDE-1,low:snotter}};
}
const SWEEP=.60;      // m that the Racer's spreaders point aft, straight above her chainplates, so the leech of a jib goes clear of them (estimate)
// The skiff's shrouds are those that skiff-model.js draws.
const SHROUDS={skiff:{spreader:.47,aft:[.62,.20],out:[.845,.42]},'29er':{spreader:.47,aft:[.55,.18],out:[.80,.36]}};
const SPREADER={yacht:.18}; // m, the cruiser's as they are drawn
const shroudOf=c=>{
 const own=SHROUDS[c.id],deck=c.deckY,spreader=(own?.spreader??.53)*c.mastTop,top=c.jibHeadY,bends=y=>((y-c.boomY)/c.sailLuff)**2;
 return {x:c.mastX,deck,spreader,top,aft:own?.aft??[.60,SPREADER[c.id]??SWEEP],out:own?.out??[.43*c.beam,.36*c.beam],follow:[bends(spreader),bends(top)],
  firm:20e3,most:.03}; // N/m where a row of cloth lies on it, and m that it can be pressed in at once (estimates)
};
// A square head: the top row is a batten that slants from the mast out to the
// corner of the leech, and the last thread hangs it from the halyard.
function mainCut(c,S){
 const own=!!c.wings,corner=.95,tip=own?c.headWidth:S.tip??.32,area=c.mainArea*(S.fuller??1)/(c.sailFoot*c.sailLuff),round=(1-tip)/(1-(area-.5*tip*(1-corner))/corner)-1;
 const heights=Float64Array.from({length:ROWS+1},(_,j)=>j===ROWS?1:corner*j/(ROWS-1)),gap=spaced(heights);
 return {name:'main',S,x:c.mastX,y:c.boomY,luff:c.sailLuff,rate:S.rate??LEAN,hold:S.hold??3,soft:S.soft??OTHER,heights,psi:v=>v*v,drop:1,
  width:v=>c.sailFoot*(v<corner?1-(1-tip)*(v/corner)**round:tip*(1-v)/(1-corner)),tall:j=>gap(j)*c.sailLuff,
  // 4.9 kg of mast for every metre of the Racer's and 1.2 of the skiff's carbon one (estimates),
  // times the bent shape, and shape and height.
  boom:true,lowers:true,shroud:shroudOf(c),battens:own?[2,3,5,7,8,10,ROWS-1]:[3,5,7,9,ROWS-1],strut:true,push:(own?1.2:4.9)*c.sailLuff/3,turn:(own?1.2:4.9)*c.sailLuff**2/4,induced:c.sailInducedCD*c.mainArea/c.sailArea,span:SPAN(c)};
}
function jibCut(c,cloth){
 const luff=c.jibHeadY-c.jibTackY,gap=spaced(HEIGHT),S={...cloth,rake:Math.atan((c.jibTackX-c.jibHeadX)/luff)};
 // ORC's class certificate for the Melges 32 (176M32, 2019) measures the jib from the
 // luff to the leech: 3.53 m at the clew, 2.77, 1.94 and 1.04 m at the quarters. A
 // straight leech would give 2.65, 1.77 and .88 m, and a jib 5 % too small.
 const round=S.round??.18,foot=S.footLength??c.jibFoot;
 return {name:'jib',S,x:c.jibTackX,y:c.jibTackY+(S.foot??0),luff,rate:S.rate??LEAN,hold:S.hold??4,soft:S.soft??OTHER,heights:HEIGHT,psi:v=>4*v*(1-v),drop:0,width:v=>foot*(1-v)*(1+round*v),tall:j=>gap(j)*luff,
  boom:false,battens:[3,6,9],strut:false,push:0,turn:0,induced:c.sailInducedCD*c.jibArea/c.sailArea,span:SPAN(c)};
}
// The height that her sails spread their wake over, from the induced drag of the whole rig.
const SPAN=c=>Math.sqrt(c.sailArea/(PI*c.sailInducedCD));

// ---- Thin aerofoil --------------------------------------------------------
// The angle of the air to each panel gives the Fourier terms of the load, and
// the load of each term is integrated exactly over every panel.
const MODES=6,EDGE=new Float64Array(COLS),LEAD=new Float64Array(COLS),CURVE=new Float64Array(COLS),MATRIX=new Float64Array(COLS*COLS);
{
 const angle=i=>Math.acos(1-2*i/COLS);
 const part=(n,t)=>n===1?t/2-Math.sin(2*t)/4:Math.sin((n-1)*t)/(2*(n-1))-Math.sin((n+1)*t)/(2*(n+1));
 for(let i=0;i<COLS;i++){
  const a=angle(i),b=angle(i+1);
  EDGE[i]=(b-a)/PI;
  LEAD[i]=2*COLS*(b+Math.sin(b)-a-Math.sin(a));
  CURVE[i]=-(2/PI)*(Math.sin(b)-Math.sin(a));
  for(let k=0;k<COLS;k++){
   const c=angle(k),d=angle(k+1);let sum=0;
   for(let n=1;n<=MODES;n++)sum+=-(2/PI)*(Math.sin(n*d)-Math.sin(n*c))/n*(part(n,b)-part(n,a));
   MATRIX[i*COLS+k]=2*COLS*sum;
  }
 }
}

// ---- Rest lengths ---------------------------------------------------------
// Straight chord of a row whose cloth is `girth` long and `depth` deep.
const chordOf=(girth,depth)=>girth*(1-8/3*depth*depth);
// Fill x, y and z with an ideal sail: boom, twist and depth given per height.
function shapeInto(x,y,z,cut,chi,tall,boom,shape){
 const {S,heights,psi,drop}=cut,side=shape.side,luff=cut.luff*tall,slope=Math.tan(S.rake),lean=slope*luff,rise=(shape.rise||0)+slope*cut.width(0)*chi*(1-Math.cos(boom))+(S.clewRise??0)*chi;
 for(let j=0;j<ROWS;j++){
  const v=heights[j],bend=psi(v*tall),depth=shape.depth(v),chord=chordOf(cut.width(v)*chi,depth),angle=boom+shape.twist(v),co=Math.cos(angle),si=Math.sin(angle);
  const lx=cut.x-lean*v-shape.bendAft*bend,lz=shape.bendSide*bend,h=cut.y+luff*v,climb=cut.slant?cut.slant(v):0,flat=Math.cos(climb),up=Math.sin(climb);
  for(let i=0;i<WIDE;i++){
   const n=j*WIDE+i,along=chord*i/COLS,off=side*depth*chord*SHAPE[i];
   // A reef shortens the sail by its height, so a row that climbs to the leech climbs that much less.
   if(climb){x[n]=lx-along*flat*co+off*si;y[n]=h+along*up*tall/chi+rise*(1-v)*(1-v)*i/COLS;z[n]=lz+along*flat*si+off*co;continue;}
   x[n]=lx-along*co+off*si;y[n]=h+rise*(1-v)*(1-v)*i/COLS;z[n]=lz+along*si+off*co;
  }
 }
 const top=drop*(tall===1?1:psi(tall));x[HEAD]=cut.x-lean-shape.bendAft*top;y[HEAD]=cut.y+luff;z[HEAD]=shape.bendSide*top;
}
// `small` is the length of a small step: it decides how much a thread may give in one.
function restLengths(net,c,chi,small=net.small??1/net.cut.rate,tall=net.tall??1){
 const x=new Float64Array(NODES),y=new Float64Array(NODES),z=new Float64Array(NODES),{cut}=net,{S,heights}=cut,luff=cut.luff*tall;
 shapeInto(x,y,z,cut,chi,tall,0,{side:1,depth:()=>S.depth,twist:v=>S.cutTwist*v*v,bendAft:S.cutBend,bendSide:0});
 const far=(a,b)=>Math.hypot(x[a]-x[b],y[a]-y[b],z[a]-z[b]),h2=small*small;
 net.chi=chi;net.tall=tall;net.small=small;net.timed=0;net.clewReach=Math.max(.04,cut.width(0)*chi*S.outhaul);
 net.mass.fill(0);net.cloth.fill(0);
 net.slope=Math.tan(S.rake);for(let j=0;j<=ROWS;j++){net.lean[j]=net.slope*luff*heights[j];net.psi[j]=(j<ROWS?1:cut.drop)*cut.psi(heights[j]*tall);}
 net.slackGive=1/(h2*S.slack);
 for(let j=0;j<ROWS;j++){
  const girth=cut.width(heights[j])*chi,high=cut.tall(j)*tall;
  let round=0;for(let i=0;i<COLS;i++)round+=far(j*WIDE+i,j*WIDE+i+1);
  for(let i=0;i<COLS;i++){
   const n=j*WIDE+i,area=girth/COLS*high;
   net.row[n]=far(n,n+1)*girth/round;net.rowGive[n]=1/(h2*S.stretch*high/net.row[n]);
   // A batten that holds a round leech out takes a push as well as a pull.
   net.rowSlack[n]=cut.strut&&cut.battens.includes(j)?net.rowGive[n]:net.slackGive;
   for(const k of [n,n+1]){net.cloth[k]+=.5*area*S.cloth;net.mass[k]+=.5*area*(S.cloth+S.air*c.airDensity*girth);}
  }
  for(let i=0;i<WIDE;i++){
   const n=j*WIDE+i,up=j===ROWS-1?HEAD:n+WIDE,wide=girth/COLS*(i&&i<COLS?1:.5);
   net.column[n]=far(n,up);net.columnGive[n]=1/(h2*S.stretch*Math.max(.02,wide)/net.column[n]);
   if(j<ROWS-1&&i<COLS){const a=far(n,n+WIDE+1),b=far(n+1,n+WIDE);net.rise[n]=1/(a*a);net.fall[n]=1/(b*b);}
  }
  // Three battens hold the leech out. They lie in the aft third of the sail.
  net.stiff[j]=(S.bend+S.batten*(cut.battens.includes(j)?1:0))*high/Math.max(.02,girth/COLS)**3;
 }
 // The boom end carries the boom; the luff rides on the mast, or a jib's on its stay.
 net.boomMass=cut.boom?c.boomInertia/(net.clewReach*net.clewReach):S.clewMass;
 net.mass[CLEW]+=net.boomMass;
 // A sprit turns about its heel on the mast: a third of it moves with the peak, and half its weight hangs there.
 if(cut.sprit){
  const {peak,low}=cut.sprit,v=low/cut.luff,q=net.spritAt={psi:cut.psi(v*tall),lean:net.slope*low*tall,y:cut.y+low*tall};
  net.mass[peak]+=S.spritMass/3;net.cloth[peak]+=S.spritMass/2;
  net.spritLength=Math.hypot(x[peak]-(cut.x-q.lean-S.cutBend*q.psi),y[peak]-q.y,z[peak]);
 }
 let mast=S.mastMass;for(let j=0;j<ROWS;j++)mast+=net.mass[j*WIDE]*net.psi[j]*net.psi[j];
 net.mast=mast+net.mass[HEAD]*net.psi[ROWS]*net.psi[ROWS];
 for(let n=0;n<NODES;n++)net.free[n]=net.mass[n]>0?1/net.mass[n]:0;
 for(let j=0;j<ROWS;j++)net.free[j*WIDE]=0;net.free[HEAD]=0;
 const {free}=net;
 for(let j=0;j<ROWS-1;j++)for(let i=0;i<COLS;i++){
  const wide=S.narrow?Math.min(1,cut.width(heights[j+1])*chi/S.narrow):1,tight=1/(cut.soft.bias*h2*S.shear*.5*wide*wide),n=j*WIDE+i,a=free[n]+free[n+WIDE+1],b=free[n+1]+free[n+WIDE];
  net.riseTight[n]=1/(a+tight);net.riseSlack[n]=1/(a+net.slackGive);net.fallTight[n]=1/(b+tight);net.fallSlack[n]=1/(b+net.slackGive);
 }
 return net;
}
function makeNet(c,chi=1,cut=cutOf(c)){
 const f=()=>new Float64Array(NODES);
 return restLengths({cut,psi:new Float64Array(ROWS+1),out:new Float64Array(ROWS+1),row:f(),rowGive:f(),rowSlack:f(),column:f(),columnGive:f(),rise:f(),fall:f(),riseTight:f(),riseSlack:f(),fallTight:f(),fallSlack:f(),mass:f(),cloth:f(),free:f(),push:f(),weight:f(),fold:f(),foldGive:f(),timed:0,stiff:new Float64Array(ROWS),lean:new Float64Array(ROWS+1)},c,chi);
}

// ---- State ----------------------------------------------------------------
// One line of numbers per row: force, moment, and what the flow does there.
const FX=0,FY=1,FZ=2,MX=3,MY=4,MZ=5,NORMAL=6,LIFT=7,LEADING=8,FLOW=9,SPEED=10,ANGLE=11,FIELDS=12;
// Pulls in the fastenings: luff and head on the mast (x, y, z), gooseneck (x, y, z),
// sheet (x, z), sheet down, kicker, and the lee shroud where the cloth lies on it (x, z).
// The mast that the leech of a jib lies on counts with the gooseneck.
const PINS=12;
function make(c,chi=1,name='main'){
 const f=()=>new Float64Array(NODES),r=()=>new Float64Array(ROWS),cut=cutOf(c,name),p=()=>new Float64Array(ROWS*COLS);
 return {config:c,cut,net:makeNet(c,chi,cut),
  // A boat with two sails keeps the other here. `wash` is the air the one sends
  // across the other, and `bound` what turns round each panel, which sends it.
  jib:name==='main'&&c.jibArea?make(c,1,'jib'):null,wash:cut.span?p():null,bound:cut.span?p():null,
  // The sheet of a jib: which side it is made fast on, how much is out, and its pull.
  fast:0,line:0,tug:0,car:0,wide:0,side:cut.boom?null:new Int8Array(NODES),x:f(),y:f(),z:f(),u:f(),v:f(),w:f(),px:f(),py:f(),pz:f(),fx:f(),fy:f(),fz:f(),
  // Last step's raw speed and its change, for the filter in advance().
  past:new Float64Array(6*NODES),
  // Where every node was a step ago, so a picture between two steps can be drawn.
  was:new Float64Array(3*NODES),
  // Mast: tip bend aft and its speed, then the same to starboard.
  bend:new Float64Array(4),flow:r().fill(1),wake:r(),
  pressure:new Float64Array(ROWS*COLS),row:new Float64Array(ROWS*FIELDS),area:r(),pins:new Float64Array(PINS),
  // Pull on the boat: force x, y, z and moment about its axes.
  load:new Float64Array(6),
  // What can be heard: how fast the push on the cloth and the pull in the sheet change.
  heard:new Float64Array(ROWS*COLS),beat:0,strain:0,
  furl:1,roll:0,heap:0,boom:0,boomRate:0,sheet:0,sheetUp:0,kicker:0,snap:0,leech:0,account:null};
}
const COPIED=['x','y','z','u','v','w','past','was','bend','flow','wake','pressure','row','area','pins','load','heard'],NUMBERS=['furl','roll','heap','beat','strain','boom','boomRate','sheet','sheetUp','kicker','snap','leech','fast','line','car','wide'];
function copy(from,to=make(from.config,from.net.chi,from.cut.name)){
 if(to.net.chi!==from.net.chi||to.net.tall!==from.net.tall)restLengths(to.net,to.config,from.net.chi,to.net.small,from.net.tall);
 for(const key of COPIED)to[key].set(from[key]);
 for(const key of NUMBERS)to[key]=from[key];
 for(const key of ['wash','bound','side'])if(from[key])to[key].set(from[key]);
 to.net.lean.set(from.net.lean);to.net.out.set(from.net.out);
 if(from.jib)copy(from.jib,to.jib);
 return to;
}
function place(t,boom,boomRate,shape){
 const {cut}=t;shapeInto(t.x,t.y,t.z,cut,t.net.chi,t.net.tall,boom,shape);
 const reach=t.net.clewReach;if(cut.boom){t.x[CLEW]=cut.x-reach*Math.cos(boom);t.y[CLEW]=cut.y+(shape.rise||0)+level(t.net,reach*Math.cos(boom));t.z[CLEW]=reach*Math.sin(boom);}
 else for(let n=0;n<NODES;n++)t.side[n]=t.z[n]<0?-1:1;
 for(let n=0;n<NODES;n++){t.u[n]=boomRate*t.z[n];t.v[n]=0;t.w[n]=boomRate*(cut.x-t.x[n]);}
 for(let j=0;j<=ROWS;j++){const n=j*WIDE;t.u[n]=t.w[n]=0;}
 t.bend[0]=shape.bendAft;t.bend[1]=0;t.bend[2]=shape.bendSide;t.bend[3]=0;
 t.boom=boom;t.boomRate=boomRate;settleSpeed(t);return t;
}
function settleSpeed(t){
 t.past.fill(0);t.past.set(t.u,0);t.past.set(t.v,NODES);t.past.set(t.w,2*NODES);
 remember(t);
}
function remember(t){t.was.set(t.x,0);t.was.set(t.y,NODES);t.was.set(t.z,2*NODES);}
// Something outside the cloth moved the boom: take the whole sail with it.
function turn(t,boom,boomRate){
 const d=boom-t.boom,co=Math.cos(d),si=Math.sin(d);
 for(let j=0;j<ROWS;j++)for(let i=1;i<WIDE;i++){
  const n=j*WIDE+i,l=j*WIDE,ax=t.x[l]-t.x[n],az=t.z[n]-t.z[l],u=-t.u[n],w=t.w[n];
  t.x[n]=t.x[l]-(ax*co-az*si);t.z[n]=t.z[l]+az*co+ax*si;
  t.u[n]=-(u*co-w*si);t.w[n]=w*co+u*si;
 }
 t.boom=boom;t.boomRate=boomRate;settleSpeed(t);
}

// ---- Air on the cloth -----------------------------------------------------
const angles=new Float64Array(COLS),areaX=new Float64Array(COLS),areaY=new Float64Array(COLS),areaZ=new Float64Array(COLS),size=new Float64Array(COLS),moves=new Float64Array(COLS),swings=new Float64Array(COLS);
// Pressure on every panel from the air that passes it. `air` holds the wind
// relative to the boat at each row, and the share of the row that is out of the
// water. With h=0 the flow is taken as settled and the cloth as still. `part` is how
// much this push counts in the sum over a step, beside the others.
function blow(t,air,h,part=1){
 const {x,y,z,u,v,w,fx,fy,fz,flow,wake,pressure,row,area,wash,bound,config:c,cut}=t,{S}=cut,still=h===0,rho=c.airDensity,plate=c.sailPlateCD;
 const roll=t.roll,grip=S.grip*(1-.2*roll),{most}=S,down=cut.induced*grip,turned=1/(1+2*PI*down),keep=2*PI*S.suction*(1-roll),half=(c.sailProfileCD+.05*roll)*.5/COLS;
 fx.fill(0);fy.fill(0);fz.fill(0);if(still)moves.fill(0);
 for(let j=0;j<ROWS;j++){
  const a=j*WIDE,low=j?a-WIDE:a,top=j===ROWS-1,high=a+WIDE,r=j*FIELDS,first=j*COLS;
  let mu=0,mv=0,mw=0,sx0=0,sy0=0,sz0=0,total=0,spanX=0,spanY=0,spanZ=0;
  if(!still){for(let n=a;n<high;n++){mu+=u[n];mv+=v[n];mw+=w[n];}mu/=WIDE;mv/=WIDE;mw/=WIDE;}
  // Every loop here carries the last node along, in place of reading it again.
  let x0=0,y0=0,z0=0;
  for(let i=0;i<WIDE;i++){
   const n=a+i,b=top?HEAD:high+i,d=low+i,sx=.5*(x[b]-x[d]),sy=.5*(y[b]-y[d]),sz=.5*(z[b]-z[d]),x1=x[n],y1=y[n],z1=z[n];
   if(i){
    const ex=x1-x0,ey=y1-y0,ez=z1-z0,hx=.5*(sx+sx0),hy=.5*(sy+sy0),hz=.5*(sz+sz0),k=i-1;
    const nx=ey*hz-ez*hy,ny=ez*hx-ex*hz,nz=ex*hy-ey*hx,s=Math.sqrt(nx*nx+ny*ny+nz*nz)+1e-12;
    areaX[k]=nx;areaY[k]=ny;areaZ[k]=nz;size[k]=s;total+=s;
   }
   else{spanX=sx;spanY=sy;spanZ=sz;}
   sx0=sx;sy0=sy;sz0=sz;x0=x1;y0=y1;z0=z1;
  }
  // Only the wind that crosses the mast counts, so a heeled sail meets a smaller
  // angle. Day (Ocean Engineering 2017) reckons a Laser's sail in the heeled plane too.
  const wet=air.scale[j],rx=air.x[j]-mu,ry=air.y[j]-mv,rz=air.z[j]-mw;
  const run=(rx*spanX+ry*spanY+rz*spanZ)/(spanX*spanX+spanY*spanY+spanZ*spanZ+1e-12);
  const ax=rx-run*spanX,ay=ry-run*spanY,az=rz-run*spanZ,calm=ax*ax+ay*ay+az*az;
  area[j]=total;
  // A fold that swings feels its own wind, also in still air.
  let swing=0;
  if(!still){
   let u0=u[a],v0=v[a],w0=w[a];
   for(let k=0;k<COLS;k++){
    const n=a+k,u1=u[n+1],v1=v[n+1],w1=w[n+1],m=((mu-.5*(u0+u1))*areaX[k]+(mv-.5*(v0+v1))*areaY[k]+(mw-.5*(w0+w1))*areaZ[k])/size[k];
    moves[k]=m;swing+=m*m;u0=u1;v0=v1;w0=w1;
   }
   swing/=COLS;
  }
  // The other sail turns the air that this one meets.
  if(wash)for(let k=0;k<COLS;k++){swings[k]=still?0:clamp(moves[k],-most,most);moves[k]=swings[k]+wash[first+k];}
  const speed2=calm+swing,speed=Math.sqrt(speed2);
  row[r+SPEED]+=part*Math.sqrt(calm);
  if(speed<.02||wet<=0){for(let k=0;k<COLS;k++)pressure[first+k]=0;if(bound)for(let k=0;k<COLS;k++)bound[first+k]=0;row[r+FLOW]+=part;continue;}
  const cx=x[a+COLS]-x[a],cy=y[a+COLS]-y[a],cz=z[a+COLS]-z[a],chord=Math.sqrt(cx*cx+cy*cy+cz*cz)+1e-9,back=ax*cx+ay*cy+az*cz<0;
  let lead=0,curve=0,cross=0;
  for(let k=0;k<COLS;k++){
   const s=back?COLS-1-k:k;
   let g=((ax*areaX[k]+ay*areaY[k]+az*areaZ[k])/size[k]+moves[k])/speed;if(g>1)g=1;else if(g<-1)g=-1;
   angles[s]=g;lead+=g*EDGE[s];curve+=g*CURVE[s];cross+=g*size[k];
  }
  // A sail of finite height turns the air that meets it (lifting line).
  const flat=(lead-down*PI*curve)*turned,swirl=flat+.5*curve;
  if(still)wake[j]=swirl;
  const edge=flat-.5*(swirl-wake[j]),lift=edge+.5*curve;
  const e=edge/S.stallEdge,l=lift/S.stallLoad,e2=e*e,l2=l*l,e4=e2*e2,l4=l2*l2,joined=1/(1+e4*e4+l4*l4);
  if(still)flow[j]=joined;
  else{
   const travel=h*speed/chord;
   wake[j]+=(swirl-wake[j])*Math.min(1,.4*travel);
   flow[j]+=(joined-flow[j])*Math.min(1,travel/S.stallTravel);
  }
  const held=flow[j]*(1-t.heap),loose=1-held,q=.5*rho*(wash&&speed2>most*most?most*most:speed2)*wet;
  // The air that swings with the cloth drifts on along it and brings its swing to
  // the next panel. Without this half of the turning force (the term 2 U w_xt of a
  // flag, Shelley & Zhang 2011) a sail that is let go flogs far too hard. No step
  // takes it further than half a panel, or the narrow head would shake itself apart.
  const pass=still||!S.carry?0:COLS*(ax*cx+ay*cy+az*cz)/(chord*chord),drift=S.air*rho*wet*chord*clamp(pass,-.5/h,.5/h);
  let tx=0,ty=0,tz=0,qx=0,qy=0,qz=0,push=0;
  // Skin friction and the mast in its sleeve pull along the air.
  const rub=q*half*total/speed,bx=rub*ax,by=rub*ay,bz=rub*az;
  const a0=angles[0],a1=angles[1],a2=angles[2],a3=angles[3],a4=angles[4],a5=angles[5],a6=angles[6],a7=angles[7];
  let fx0=0,fy0=0,fz0=0;x0=x[a];y0=y[a];z0=z[a];
  for(let k=0;k<COLS;k++){
   const s=back?COLS-1-k:k,o=s*COLS;let cp=0;
   if(held>.001)cp=grip*(LEAD[s]*edge+MATRIX[o]*a0+MATRIX[o+1]*a1+MATRIX[o+2]*a2+MATRIX[o+3]*a3+MATRIX[o+4]*a4+MATRIX[o+5]*a5+MATRIX[o+6]*a6+MATRIX[o+7]*a7);
   const g=angles[s],apart=g*(plate+.72*(1-(g<0?-g:g)))*(1.15-.3*(s+.5)/COLS),p=q*(held*cp+loose*apart)+(drift?drift*(swings[k<COLS-1?k+1:k]-swings[k?k-1:0])/(k&&k<COLS-1?2:1):0);
   pressure[first+k]=p;push+=p*size[k];
   if(bound)bound[first+k]=q*held*cp*(areaZ[k]*ax-areaX[k]*az<0?-1:1)*size[k];
   const gx=p*areaX[k]+bx,gy=p*areaY[k]+by,gz=p*areaZ[k]+bz,n=a+k,x1=x[n+1],y1=y[n+1],z1=z[n+1],hx=.5*gx,hy=.5*gy,hz=.5*gz;
   fx[n]=fx0+hx;fy[n]=fy0+hy;fz[n]=fz0+hz;fx0=hx;fy0=hy;fz0=hz;
   tx+=gx;ty+=gy;tz+=gz;
   const mx=.5*(x0+x1),my=.5*(y0+y1),mz=.5*(z0+z1);
   qx+=my*gz-mz*gy;qy+=mz*gx-mx*gz;qz+=mx*gy-my*gx;x0=x1;y0=y1;z0=z1;
  }
  fx[a+COLS]=fx0;fy[a+COLS]=fy0;fz[a+COLS]=fz0;
  // The pull at a rounded leading edge. A sharp leech keeps none of it.
  let ox=COLS*bx,oy=COLS*by,oz=COLS*bz;
  if(!back){
   const ex=x[a]-x[a+1],ey=y[a]-y[a+1],ez=z[a]-z[a+1],pull=q*total*keep*edge*edge*held/(Math.sqrt(ex*ex+ey*ey+ez*ez)+1e-9);
   ox+=pull*ex;oy+=pull*ey;oz+=pull*ez;
  }
  fx[a]+=ox;fy[a]+=oy;fz[a]+=oz;tx+=ox;ty+=oy;tz+=oz;
  qx+=y[a]*oz-z[a]*oy;qy+=z[a]*ox-x[a]*oz;qz+=x[a]*oy-y[a]*ox;
  row[r]+=part*tx;row[r+1]+=part*ty;row[r+2]+=part*tz;row[r+3]+=part*qx;row[r+4]+=part*qy;row[r+5]+=part*qz;
  // From force to what goes round: over density, speed and the height of the row.
  if(bound){const g=1/(rho*speed*Math.sqrt(spanX*spanX+spanY*spanY+spanZ*spanZ)+1e-9);for(let k=0;k<COLS;k++)bound[first+k]*=g;}
  row[r+NORMAL]+=part*(push/total);row[r+LIFT]+=part*(push/(q*total));row[r+LEADING]+=part*edge;row[r+FLOW]+=part*held;row[r+ANGLE]+=part*(cross/total);
 }
}

// ---- Threads --------------------------------------------------------------
// Each line of threads is solved as one, so a pull at the leech reaches the
// mast in the same small step however many threads lie between.
// The loops carry what they have just read or moved on to the next thread, and keep
// the order of every sum, so they give the same digits as when written out plainly.
const TX=new Float64Array(ROWS+1),TY=new Float64Array(ROWS+1),TZ=new Float64Array(ROWS+1),GAP=new Float64Array(ROWS+1),CUP=new Float64Array(ROWS+1);
// Tip of the mast while a step is solved: aft and starboard.
const tip=new Float64Array(2);
function chordThreads(t,mast,luffX){
 const {px,py,pz,net:n,pins}=t,{free,row,rowGive,rowSlack,lean,out}=n,last=COLS-1;
 for(let j=ROWS-1;j>=0;j--){
  const a=j*WIDE,psi=n.psi[j],luff=luffX-lean[j],over=out[j];
  let x=px[a]=luff-tip[0]*psi,y=py[a],z=pz[a]=tip[1]*psi+over,tx=0,ty=0,tz=0,gap=0,inv=0;
  for(let i=0;i<COLS;i++){
   const m=a+i,nx=px[m+1],ny=py[m+1],nz=pz[m+1],dx=nx-x,dy=ny-y,dz=nz-z,l=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9,o=1/l,ex=dx*o,ey=dy*o,ez=dz*o;
   let g=l-row[m],diag=(i?free[m]:mast*psi*psi*(1-ey*ey))+free[m+1]+(g<0?rowSlack[m]:rowGive[m]);
   // What a node shares between its two threads counts the same in both of them.
   if(i){const off=-free[m]*(ex*tx+ey*ty+ez*tz),cup=off*inv;CUP[i-1]=cup;diag-=off*cup;g-=off*gap;}
   inv=1/diag;gap=g*inv;x=nx;y=ny;z=nz;tx=ex;ty=ey;tz=ez;TX[i]=ex;TY[i]=ey;TZ[i]=ez;GAP[i]=gap;
  }
  // `gap` now tells how hard each thread pulls its two ends together, from the leech in.
  const m=a+COLS,p=free[m]*gap;px[m]-=p*tx;py[m]-=p*ty;pz[m]-=p*tz;
  let qx=gap*tx,qy=gap*ty,qz=gap*tz;
  for(let i=last;i>0;i--){
   const m=a+i,f=free[m];gap=GAP[i-1]-CUP[i-1]*gap;
   const ex=gap*TX[i-1],ey=gap*TY[i-1],ez=gap*TZ[i-1];
   px[m]+=f*(qx-ex);py[m]+=f*(qy-ey);pz[m]+=f*(qz-ez);qx=ex;qy=ey;qz=ez;
  }
  pins[0]+=qx;pins[1]+=qy;pins[2]+=qz;
  if(j){tip[0]-=mast*psi*qx;tip[1]+=mast*psi*qz;px[a]=luff-tip[0]*psi;pz[a]=tip[1]*psi+over;}
 }
}
function risingThreads(t,mast,luffX){
 const {px,py,pz,net:n,pins}=t,{free,column,columnGive,slackGive}=n,last=ROWS-1,follow=n.psi[ROWS],top=mast*follow*follow;
 for(let i=1;i<WIDE;i++){
  px[HEAD]=luffX-n.lean[ROWS]-tip[0]*follow;pz[HEAD]=tip[1]*follow+n.out[ROWS];
  let x=px[i],y=py[i],z=pz[i],tx=0,ty=0,tz=0,gap=0,inv=0;
  for(let j=0;j<ROWS;j++){
   const m=j*WIDE+i,b=j===last?HEAD:m+WIDE,nx=px[b],ny=py[b],nz=pz[b],dx=nx-x,dy=ny-y,dz=nz-z,l=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9,o=1/l,ex=dx*o,ey=dy*o,ez=dz*o,w=free[m];
   let g=l-column[m],diag=w+(j===last?top*(1-ey*ey):free[b])+(g<0?slackGive:columnGive[m]);
   if(j){const off=-w*(ex*tx+ey*ty+ez*tz),cup=off*inv;CUP[j-1]=cup;diag-=off*cup;g-=off*gap;}
   inv=1/diag;gap=g*inv;x=nx;y=ny;z=nz;tx=ex;ty=ey;tz=ez;TX[j]=ex;TY[j]=ey;TZ[j]=ez;GAP[j]=gap;
  }
  let qx=gap*tx,qy=gap*ty,qz=gap*tz;
  // The head hangs from the top of the mast, or a jib's from a fixed place on it.
  tip[0]+=mast*follow*qx;tip[1]-=mast*follow*qz;pins[0]-=qx;pins[1]-=qy;pins[2]-=qz;
  for(let j=last;j>0;j--){
   const m=j*WIDE+i,f=free[m];GAP[j-1]=gap=GAP[j-1]-CUP[j-1]*gap;
   const ex=gap*TX[j-1],ey=gap*TY[j-1],ez=gap*TZ[j-1];
   px[m]+=f*(qx-ex);py[m]+=f*(qy-ey);pz[m]+=f*(qz-ez);qx=ex;qy=ey;qz=ez;
  }
  const f=free[i];px[i]+=f*qx;py[i]+=f*qy;pz[i]+=f*qz;
  if(i===COLS)t.leech+=GAP[4];
 }
}
function biasThreads(t,mast){
 const {px,py,pz,net:n,pins}=t,{free,rise,fall,riseTight,riseSlack,fallTight,fallSlack,psi}=n;
 let da=0,dq=0;
 // Four corners of a cell: a and b below, c and d above, a and c nearest the luff.
 for(let j=0;j<ROWS-1;j++){
  const low=j*WIDE,up=low+WIDE;
  let ax=px[low],ay=py[low],az=pz[low],wa=free[low],cx=px[up],cy=py[up],cz=pz[up],wc=free[up];
  for(let i=0;i<COLS;i++){
   const a=low+i,b=a+1,c=up+i,d=c+1,wb=free[b],wd=free[d];let bx=px[b],by=py[b],bz=pz[b],dx=px[d],dy=py[d],dz=pz[d];
   // 1 - rest/length from the squared length: a series, close while a bias
   // thread is within a fifth of its length. Past that it would turn the wrong
   // way, so a thread that is jerked longer pulls no harder than at a quarter more.
   let ex=dx-ax,ey=dy-ay,ez=dz-az,r=(ex*ex+ey*ey+ez*ez)*rise[a]-1;if(r>.6)r=.6;
   let s=r*(.5-r*(.375-r*(.3125-.2734375*r)))*(r<0?riseSlack[a]:riseTight[a]),qx=s*ex,qy=s*ey,qz=s*ez;
   ax+=wa*qx;ay+=wa*qy;az+=wa*qz;dx-=wd*qx;dy-=wd*qy;dz-=wd*qz;
   if(!i){const f=psi[j];da-=f*qx;dq+=f*qz;pins[0]+=qx;pins[1]+=qy;pins[2]+=qz;}
   ex=cx-bx;ey=cy-by;ez=cz-bz;r=(ex*ex+ey*ey+ez*ez)*fall[a]-1;if(r>.6)r=.6;
   s=r*(.5-r*(.375-r*(.3125-.2734375*r)))*(r<0?fallSlack[a]:fallTight[a]);qx=s*ex;qy=s*ey;qz=s*ez;
   bx+=wb*qx;by+=wb*qy;bz+=wb*qz;cx-=wc*qx;cy-=wc*qy;cz-=wc*qz;
   if(!i){const f=psi[j+1];da+=f*qx;dq-=f*qz;pins[0]-=qx;pins[1]-=qy;pins[2]-=qz;}
   px[a]=ax;py[a]=ay;pz[a]=az;px[c]=cx;py[c]=cy;pz[c]=cz;
   ax=bx;ay=by;az=bz;wa=wb;cx=dx;cy=dy;cz=dz;wc=wd;
  }
  const b=low+COLS,d=up+COLS;px[b]=ax;py[b]=ay;pz[b]=az;px[d]=cx;py[d]=cy;pz[d]=cz;
 }
 tip[0]+=mast*da;tip[1]+=mast*dq;
}
// What weighs the same in every small step of `h` seconds: a push on a node as a
// distance, the weight of its cloth, and how much a fold there gives.
function timed(n,h){
 const h2=h*h,{S,strut,soft:{fold}}=n.cut,soft=strut?1:S.bend/(S.bend+S.batten),d=4*fold*S.crease*h;n.timed=h;
 for(let k=0;k<NODES;k++){n.push[k]=n.free[k]*h2;n.weight[k]=n.cloth[k]*n.push[k];}
 for(let j=0;j<ROWS;j++)for(let i=1;i<COLS;i++){
  const m=j*WIDE+i,k=4*fold*n.stiff[j]*h*h*(i>=COLS-3?1:soft);
  n.fold[m]=k;n.foldGive[m]=1/(1+(k+d)*(n.free[m]+.25*(n.free[m-1]+n.free[m+1])));
 }
}
// Folds: a node resists leaving the middle of its neighbours along the chord,
// and a moving fold loses energy in the cloth. Solved like a compliant thread.
function folds(t,mast,h){
 const {x,y,z,px,py,pz,net:n,pins}=t,{free,fold,foldGive,psi}=n,d=4*t.cut.soft.fold*t.cut.S.crease*h;
 let da=0,dz=0;
 for(let j=0;j<ROWS;j++){
  // Left, middle and right, now and before the small step.
  const a=j*WIDE;let lx=px[a],ly=py[a],lz=pz[a],mx=px[a+1],my=py[a+1],mz=pz[a+1],wl=free[a],wm=free[a+1],ox=x[a],oy=y[a],oz=z[a],nx=x[a+1],ny=y[a+1],nz=z[a+1];
  for(let i=1;i<COLS;i++){
   const m=a+i,rx=px[m+1],ry=py[m+1],rz=pz[m+1],wr=free[m+1],sx=x[m+1],sy=y[m+1],sz=z[m+1],k=fold[m],s=foldGive[m];
   const cx=.5*(lx+rx)-mx,cy=.5*(ly+ry)-my,cz=.5*(lz+rz)-mz;
   const bx=s*(k*cx+d*(cx-(.5*(ox+sx)-nx))),by=s*(k*cy+d*(cy-(.5*(oy+sy)-ny))),bz=s*(k*cz+d*(cz-(.5*(oz+sz)-nz))),hl=.5*wl,hr=.5*wr;
   px[m-1]=lx-hl*bx;py[m-1]=ly-hl*by;pz[m-1]=lz-hl*bz;
   lx=mx+wm*bx;ly=my+wm*by;lz=mz+wm*bz;mx=rx-hr*bx;my=ry-hr*by;mz=rz-hr*bz;
   wl=wm;wm=wr;ox=nx;oy=ny;oz=nz;nx=sx;ny=sy;nz=sz;
   if(i===1){const f=.5*psi[j];da+=f*bx;dz-=f*bz;pins[0]-=.5*bx;pins[1]-=.5*by;pins[2]-=.5*bz;}
  }
  const m=a+COLS;px[m-1]=lx;py[m-1]=ly;pz[m-1]=lz;px[m]=mx;py[m]=my;pz[m]=mz;
 }
 tip[0]+=mast*da;tip[1]+=mast*dz;
}
// How much higher the boom end lies than when it is amidships, square to the mast.
const level=(n,ax)=>n.slope*(n.clewReach-ax);
// The car of the traveller slides along under the boom, as far out as it goes. There
// the sheet pulls straight down. Eased further it leads in to the car, and grows slack
// as the boom swings in: then the end can rise, and what holds it pulls it inboard too.
const seesaw={rise:0,turn:0};
function sheetSlack({limit,car,drop,reach},beta){
 const off=Math.max(0,reach*Math.sin(beta)-car),all=Math.max(0,reach*Math.sin(Math.min(PI/2,limit))-car),inside=beta<limit;
 seesaw.rise=inside?(all*all-off*off)/(2*drop):0;seesaw.turn=inside?off*reach*Math.cos(beta)/drop:0;return seesaw;
}
// The boom end: a stiff boom on its gooseneck, the kicker, and the sheet.
function boomEnd(t,line,h,luffX){
 const {px,py,pz,net:n,pins,cut}=t,{S}=cut,f=n.free[CLEW],h2=h*h,m=1/f,az=pz[CLEW];
 let ax=luffX-px[CLEW],ay=py[CLEW]-cut.y;
 // The kicker holds the boom square to the mast, which leans aft. So the end
 // rises as the boom swings out, and the kicker pulls a little forward too.
 const over=ay-level(n,ax)-line.top;
 if(over>0){const pull=over/(f*(1+n.slope*n.slope)+1/(S.boomSpring*h2));ay-=f*pull;ax-=f*pull*n.slope;pins[9]-=pull;}
 let beta=Math.atan2(az,ax);const side=beta<0?-1:1,reach=beta;
 if(line.drop){
  const {rise,turn}=sheetSlack(line,side*beta),far=ay-line.sheetTop-rise;
  if(far>0){
   const lean=line.swing===undefined?turn:0,give=lean*f/(n.clewReach*n.clewReach),pull=far/(f+lean*give+1/(S.sheetSpring*h2));
   ay-=f*pull;beta-=side*give*pull;pins[8]-=pull;t.sheet+=lean*pull;
  }
 }else if(line.taut&&ay>line.sheetTop){const pull=(ay-line.sheetTop)/(f+1/(S.sheetSpring*h2));ay-=f*pull;pins[8]-=pull;}
 const low=py[CLEW];
 const least=S.lowest??-.55;if(ay<least){pins[4]+=(least-ay)*m;ay=least;}
 const flat=Math.sqrt(Math.max(1e-6,n.clewReach*n.clewReach-ay*ay));
 // The angle from amidships follows the boom past the beam.
 const lever=flat*flat*m,stretch=side*beta-line.limit;
 if(line.swing!==undefined)beta=t.boom+line.swing*h;
 else if(stretch>0){
  const moving=side*wrap(beta-t.boom),d=moving>0?line.damping*smooth(0,DEG,stretch)*h:0,k=line.spring*h2;
  let pull=(k*stretch+d*moving)/(1+(k+d)/lever);
  const past=stretch-pull/lever-line.margin;
  if(past>0){const hard=past/(1/lever+1/(line.stop*h2));pull+=hard;if(hard>t.snap)t.snap=hard;}
  beta-=side*pull/lever;t.sheet+=pull;
 }
 const cx=luffX-flat*Math.cos(beta),cz=flat*Math.sin(beta),sx=luffX-flat*Math.cos(reach),sz=flat*Math.sin(reach);
 pins[3]+=(sx-px[CLEW])*m;pins[5]+=(sz-pz[CLEW])*m;pins[6]+=(cx-sx)*m;pins[7]+=(cz-sz)*m;
 px[CLEW]=cx;py[CLEW]=cut.y+ay;pz[CLEW]=cz;
 t.boomRate=wrap(beta-t.boom)/h;t.boom=beta;
}
// The sprit is a strut from its heel low on the mast to the peak. It pushes and
// pulls the peak to its own length, and the mast takes the other end.
function spritEnd(t,mast,h,luffX){
 const {px,py,pz,net:n,pins,cut:{S,sprit:{peak}}}=t,q=n.spritAt,f=n.free[peak];
 const qx=luffX-q.lean-tip[0]*q.psi,qz=tip[1]*q.psi,dx=px[peak]-qx,dy=py[peak]-q.y,dz=pz[peak]-qz,l=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9;
 const pull=(l-n.spritLength)/(f+mast*q.psi*q.psi+S.spritGive/(h*h)),k=pull/l;
 px[peak]-=f*k*dx;py[peak]-=f*k*dy;pz[peak]-=f*k*dz;
 // What it pushes the peak with, it pushes the mast with the other way.
 const fx=k*dx,fy=k*dy,fz=k*dz;pins[0]+=fx;pins[1]+=fy;pins[2]+=fz;tip[0]-=mast*q.psi*fx;tip[1]+=mast*q.psi*fz;
}
// A jib has no boom. Its sheet runs from the clew to the deck on the side it is made
// fast, and round the front of the mast while the clew is still on the other side.
function jibSheet(t,line,h){
 const {side}=line;t.tug=0;if(!side)return;
 const {px,py,pz,net:n,pins,cut:{S}}=t,f=n.free[CLEW],lx=line.car,ly=S.lead.y,lz=side*line.wide,cx=px[CLEW],cy=py[CLEW],cz=pz[CLEW];
 let tx=lx,ty=ly,tz=lz,rest=0;
 if(side*cz<0&&cx+(lx-cx)*cz/(cz-lz)<line.front){tx=line.front;ty=cy;tz=0;rest=Math.sqrt((tx-lx)**2+(ty-ly)**2+lz*lz);}
 const dx=tx-cx,dy=ty-cy,dz=tz-cz,l=Math.sqrt(dx*dx+dy*dy+dz*dz)+1e-9,stretch=l+rest-line.length;
 if(stretch<=0)return;
 const pull=stretch/(f+1/(S.sheetSpring*h*h)),k=pull/l;
 px[CLEW]+=f*k*dx;py[CLEW]+=f*k*dy;pz[CLEW]+=f*k*dz;
 pins[6]+=k*dx;pins[8]+=k*dy;pins[7]+=k*dz;t.sheet+=pull;t.tug=pull/(h*h);
}
// The leech of a jib reaches in behind the mast. There the mast and the mainsail
// stand in its way, so cloth can only cross to the other side in front of them.
function roundMast(t,line,h){
 const {x,px,pz,side,pins,net:{free}}=t,{thick,behind}=line,front=line.front-(t.cut.S.clear??0),soft=1/(t.cut.S.contact*h*h);
 for(let j=0;j<ROWS;j++)for(let i=2;i<WIDE;i++){
  const k=j*WIDE+i,aft=front-px[k];if(aft<=0)continue;
  if(x[k]>=front)side[k]=pz[k]<0?-1:1;
  const s=side[k],bar=(aft<thick?aft:thick)+(aft>thick?Math.max(0,s*behind[j])*(aft-thick):0),d=bar-s*pz[k];
  if(d>0){const push=d/(free[k]+soft);pz[k]+=s*free[k]*push;pins[5]+=s*push;}
 }
}
// Sheeted hard in light air, a jib lays its leech on the lee spreader. The spreader
// is a bar from the mast out to its tip, at one height, and the cloth that crosses
// that height between two rows is kept in front of it. Cloth further than REACH
// behind the bar has come round some other way, and is let be.
const PAD=.03,REACH=.35; // m: half the spreader with its boot, and how far behind it cloth is still taken to be on it (estimates)
function onSpreader(t,line,h){
 const {bar}=line;if(!bar)return;
 const {px,py,pz,pins,net:{free}}=t,soft=1/(t.cut.S.contact*h*h),{y,mx,mz,side,most}=bar,ex=bar.tx-mx,ez=bar.tz-mz,L2=ex*ex+ez*ez,L=Math.sqrt(L2),nx=side*ez/L,nz=-side*ex/L;
 for(let j=0;j<ROWS-1;j++)for(let i=1;i<WIDE;i++){
  const a=j*WIDE+i,b=a+WIDE,ya=py[a],yb=py[b];if(ya===yb||(ya-y)*(yb-y)>0)continue;
  const f=(y-ya)/(yb-ya),g=1-f,qx=px[a]*g+px[b]*f-mx,qz=pz[a]*g+pz[b]*f-mz;
  if(side*(qz+mz)<=0)continue;
  const u=(qx*ex+qz*ez)/L2;if(u<0||u>1)continue;
  let deep=PAD-qx*nx-qz*nz;if(deep<=0||deep>REACH)continue;if(deep>most)deep=most;
  const push=deep/(g*g*free[a]+f*f*free[b]+soft),pa=g*free[a]*push,pb=f*free[b]*push;
  px[a]+=pa*nx;pz[a]+=pa*nz;px[b]+=pb*nx;pz[b]+=pb*nz;pins[10]+=push*nx;pins[11]+=push*nz;
 }
}
// Eased off the wind the mainsail lies against the lee shroud and the end of its
// spreader, which point aft. `against` finds once a step where each row meets them.
// The boom itself is let past the shroud on a run, so then the cloth must be too.
// The jib is too narrow to reach them from its stay.
// `pad` is how far off their middle the cloth is kept: most by the spreader, which
// has a boot on its end and stands in the way all along (estimate).
const lee={side:0,soft:0,pad:new Float64Array(ROWS),x:new Float64Array(ROWS),z:new Float64Array(ROWS),at:new Int8Array(ROWS)};
function against(t,h){
 const {x,y,z,bend,cut}=t,rig=cut.shroud,side=t.boom<0?-1:1,out=side*t.boom,fast=out<15*DEG?0:1-smooth(50*DEG,62*DEG,out);
 lee.side=0;if(!fast)return;
 lee.side=side;lee.soft=1/(rig.firm*fast*h*h);
 const [mid,head]=rig.follow; // the mast bends, and takes the shrouds with it
 for(let j=0;j<ROWS;j++){
  const a=j*WIDE,high=y[a+3]>rig.spreader,f=high?(rig.top-y[a+3])/(rig.top-rig.spreader):(rig.spreader-y[a+3])/(rig.spreader-rig.deck);
  const aft=high?f*rig.aft[1]:rig.aft[1]*(1-f)+rig.aft[0]*f,wide=high?f*rig.out[1]:rig.out[1]*(1-f)+rig.out[0]*f,follow=high?head+(mid-head)*f:mid*(1-f);
  lee.x[j]=rig.x-bend[0]*follow-aft;lee.z[j]=side*wide+bend[2]*follow;lee.pad[j]=.07-.05*f;
  const far=(lee.x[j]-x[a])**2+(lee.z[j]-z[a])**2;
  let k=1;while(k<COLS-1&&(x[a+k+1]-x[a])**2+(z[a+k+1]-z[a])**2<far)k++;
  lee.at[j]=f>0&&(x[a+COLS]-x[a])**2+(z[a+COLS]-z[a])**2>far?k:0;
 }
}
function onShroud(t){
 const {px,pz,pins,net:{free},cut:{shroud:{most}}}=t,{side,soft,pad,x,z,at}=lee;
 for(let j=0;j<ROWS;j++)if(at[j]){
  const a=j*WIDE+at[j],b=a+1,ex=px[b]-px[a],ez=pz[b]-pz[a],long=ex*ex+ez*ez+1e-9,o=side/Math.sqrt(long),nx=ez*o,nz=-ex*o,qx=x[j]-px[a],qz=z[j]-pz[a];
  let deep=pad[j]-qx*nx-qz*nz;if(deep<=0)continue;if(deep>most)deep=most;
  const u=clamp((qx*ex+qz*ez)/long,0,1),v=1-u,push=deep/(v*v*free[a]+u*u*free[b]+soft),pa=v*free[a]*push,pb=u*free[b]*push;
  px[a]-=pa*nx;pz[a]-=pa*nz;px[b]-=pb*nx;pz[b]-=pb*nz;pins[10]-=push*nx;pins[11]-=push*nz;
 }
}
// Move the net on by h seconds. `line` is what holds the boom. The air is asked
// for the push it gives over the next `ask` seconds; without it the last push stands.
// `soft` tells whether this small step solves folds and bias too.
function advance(t,air,line,h,ask=h,soft=true,part=1){
 const n=t.net,{x,y,z,u,v,w,px,py,pz,fx,fy,fz,bend,config:c,cut}=t,{S}=cut,{free,push,weight,psi}=n,rate=1/h,h2=h*h;
 const {gx,gy,gz}=line,luffX=cut.x,mast=1/n.mast;
 if(n.timed!==h)timed(n,h);
 if(ask)blow(t,air,ask,part);
 // The mast: what the air gives the luff, its own stiffness and its own mass.
 let luffFx=fx[HEAD]*psi[ROWS],luffFz=fz[HEAD]*psi[ROWS];
 for(let j=0;j<ROWS;j++){luffFx+=fx[j*WIDE]*psi[j];luffFz+=fz[j*WIDE]*psi[j];}
 const give=1/(1+mast*(S.mastTip*h2+S.mastDamping*h));
 tip[0]=bend[0]+(h*bend[1]+mast*h2*(-luffFx-S.mastTip*(bend[0]-S.preBend)))*give;
 tip[1]=bend[2]+(h*bend[3]+mast*h2*(luffFz-S.mastTip*bend[2]))*give;
 // Free flight of every mass, before the threads pull. Water holds wet cloth.
 const held=line.water?Math.exp(-line.water*h):1;
 for(let j=0,k=0;j<ROWS;j++){
  const wet=h*(held===1?1:1-(1-held)*(1-air.scale[j]));
  px[k]=x[k];py[k]=y[k];pz[k]=z[k];k++;
  for(let i=1;i<WIDE;i++,k++){
   const f=push[k],s=weight[k];
   px[k]=x[k]+wet*u[k]+f*fx[k]+s*gx;py[k]=y[k]+wet*v[k]+f*fy[k]+s*gy;pz[k]=z[k]+wet*w[k]+f*fz[k]+s*gz;
  }
 }
 py[HEAD]=y[HEAD];
 // The boom has its own weight and friction, and hands that push it.
 if(cut.boom){
  const f=free[CLEW]*h2,b=n.boomMass*f*.5,ax=luffX-x[CLEW],az=z[CLEW],torque=line.torque/(ax*ax+az*az+1e-9),damp=c.boomDamping/(n.clewReach*n.clewReach);
  px[CLEW]+=b*gx+f*(torque*az-damp*u[CLEW]);py[CLEW]+=b*gy;pz[CLEW]+=b*gz+f*(torque*ax-damp*w[CLEW]);
 }
 if(soft){folds(t,mast,h);biasThreads(t,mast);}
 risingThreads(t,mast,luffX);
 chordThreads(t,mast,luffX);
 if(lee.side)onShroud(t);
 if(cut.boom)boomEnd(t,line,h,luffX);else{jibSheet(t,line,h);roundMast(t,line,h);onSpreader(t,line,h);}
 if(cut.sprit)spritEnd(t,mast,h,luffX);
 const aft=tip[0],out=tip[1];
 for(let j=0;j<ROWS;j++){const k=j*WIDE;px[k]=luffX-n.lean[j]-aft*psi[j];pz[k]=out*psi[j]+n.out[j];}
 px[HEAD]=luffX-n.lean[ROWS]-aft*psi[ROWS];pz[HEAD]=out*psi[ROWS]+n.out[ROWS];
 if(t.account)keepBook(t,air,line,h);
 bend[1]=(aft-bend[0])*rate;bend[3]=(out-bend[2])*rate;bend[0]=aft;bend[2]=out;
 // Threads that pull against each other can pass a small error to and fro every
 // step. A 1-2-1 filter in time takes that out and leaves the momentum alone.
 const {past}=t;
 for(let k=0,b=NODES,d=2*NODES,e=3*NODES,f=4*NODES,g=5*NODES;k<NODES;k++,b++,d++,e++,f++,g++){
  const nu=(px[k]-x[k])*rate,nv=(py[k]-y[k])*rate,nw=(pz[k]-z[k])*rate,du=nu-past[k],dv=nv-past[b],dw=nw-past[d];
  u[k]=nu-.25*(du-past[e]);v[k]=nv-.25*(dv-past[f]);w[k]=nw-.25*(dw-past[g]);
  past[k]=nu;past[b]=nv;past[d]=nw;past[e]=du;past[f]=dv;past[g]=dw;
  x[k]=px[k];y[k]=py[k];z[k]=pz[k];
 }
}

// ---- Two sails ------------------------------------------------------------
// Each sail turns the air that the other meets. What goes round every panel is
// known from its load, and a line of air that turns so sends the air past the
// other sail to the side (Katz & Plotkin, chapter 11: main and jib as rows of
// vortices). A jib lets the mainsail point higher off the wind and takes some of
// its lift, and gets a better slant itself. Hauled too far in, it backwinds the
// luff of the mainsail. The eddies behind the sails sink the air for both.
const CORE=.3;       // m, where the turn of a line of air is spread out (half a panel)
const CALM=30;       // 1/s, how fast the air between the sails follows (estimate)
const lane={x:new Float64Array(COLS),z:new Float64Array(COLS),g:new Float64Array(COLS)};
function crossAir(t,o,air,share){
 const {x,y,z,wash}=t,{x:X,y:Y,z:Z,bound}=o,far=2/(o.cut.luff*o.cut.luff),core=CORE*CORE,sunk=2/(PI*o.cut.span);
 for(let j=0,r=0;j<ROWS;j++){
  const first=j*COLS,a=j*WIDE,h=y[a+4];
  while(r<ROWS-2&&Y[(r+1)*WIDE+4]<h)r++;
  const low=r*WIDE,up=low+WIDE,gap=Y[up+4]-Y[low+4],f=(h-Y[low+4])/(gap>.01?gap:.01),q=f<0?0:f>1?1:f,near=1-smooth(0,2,f<0?-f:f-1);
  let all=0;
  if(near>0)for(let i=0;i<COLS;i++){
   lane.x[i]=(X[low+i]*.75+X[low+i+1]*.25)*(1-q)+(X[up+i]*.75+X[up+i+1]*.25)*q;lane.z[i]=(Z[low+i]*.75+Z[low+i+1]*.25)*(1-q)+(Z[up+i]*.75+Z[up+i+1]*.25)*q;
   const g=near*(bound[r*COLS+i]*(1-q)+bound[(r+1)*COLS+i]*q);all+=g;lane.g[i]=g/(2*PI);
  }
  const speed=Math.sqrt(air.x[j]*air.x[j]+air.z[j]*air.z[j])+1e-6,sink=-all*sunk/speed,su=-air.z[j]*sink,sw=air.x[j]*sink;
  for(let k=0;k<COLS;k++){
   const n=a+k,ex=x[n+1]-x[n],ez=z[n+1]-z[n],px=x[n]+.75*ex,pz=z[n]+.75*ez;let u=su,w=sw;
   if(near>0)for(let i=0;i<COLS;i++){const dx=px-lane.x[i],dz=pz-lane.z[i],d=dx*dx+dz*dz,g=lane.g[i]/((d+core)*(1+far*d));u+=g*dz;w-=g*dx;}
   wash[first+k]+=((w*ex-u*ez)/(Math.sqrt(ex*ex+ez*ez)+1e-9)-wash[first+k])*share;
  }
 }
}

// Momentum of cloth, boom and the air that follows them, about the boat's origin.
function momentum(t,out,fixed=true){
 const {x,y,z,u,v,w,bend,cut,net:{mass}}=t;
 let a=0,b=0,d=0,e=0,f=0,g=0;
 for(let k=0;k<NODES;k++){
  if(!fixed&&k%WIDE===0)continue;
  const m=mass[k],mu=m*u[k],mv=m*v[k],mw=m*w[k];
  a+=mu;b+=mv;d+=mw;e+=y[k]*mw-z[k]*mv;f+=z[k]*mu-x[k]*mw;g+=x[k]*mv-y[k]*mu;
 }
 if(fixed){
  // The mast's own mass follows the bent shape from the step up.
  const au=-bend[1]*cut.push,aw=bend[3]*cut.push,tu=-bend[1]*cut.turn,tw=bend[3]*cut.turn;
  a+=au;d+=aw;e+=tw+cut.y*aw;f-=cut.x*aw;g-=tu+cut.y*au;
 }
 out[0]=a;out[1]=b;out[2]=d;out[3]=e;out[4]=f;out[5]=g;return out;
}
const before=new Float64Array(6),after=new Float64Array(6);
// One physics step. The pull on the boat is the air's push on the sail less
// what went into moving cloth, boom and mast.
function step(t,air,line,dt){
 const {hold,soft:{every}}=t.cut,parts=Math.max(1,Math.ceil(dt*t.cut.rate-1e-6)),h=dt/parts,load=t.load,row=t.row,pins=t.pins,pulled=t.sheet;
 if(Math.abs(h-t.net.small)>1e-6*h)restLengths(t.net,t.config,t.net.chi,h);
 t.heard.set(t.pressure);
 momentum(t,before);remember(t);
 lee.side=0;if(t.cut.shroud)against(t,h);
 t.sheet=t.leech=t.snap=0;row.fill(0);pins.fill(0);load.fill(0);
 const asks=Math.ceil(parts/hold),share=1/asks,force=1/(dt*h);
 for(let k=0;k<parts;k++){const n=k%hold?0:Math.min(hold,parts-k);advance(t,air,line,h,n*h,k%every===0,n*asks/parts);}
 for(let k=0;k<row.length;k++)row[k]*=share;
 for(let j=0;j<ROWS;j++)for(let k=0;k<6;k++)load[k]+=row[j*FIELDS+k];
 momentum(t,after);
 for(let k=0;k<6;k++)load[k]-=(after[k]-before[k])/dt;
 for(let k=0;k<PINS;k++)pins[k]*=force;
 t.sheet*=force;t.leech*=force;t.snap/=h*h;t.sheetUp=-pins[8];t.kicker=-pins[9];
 let beat=0;for(let k=0;k<ROWS*COLS;k++)beat+=Math.abs(t.pressure[k]-t.heard[k])*t.area[(k/COLS)|0];
 t.beat=beat/(COLS*dt);t.strain=Math.abs(t.sheet-pulled)/((t.cut.boom?t.net.clewReach:1)*dt);
 return t;
}

// ---- Energy ---------------------------------------------------------------
// Work since the account was opened, in joules. `given` is what the passing air
// spends on the sail, `cloth` the part that moves it, and the rest stays in the
// eddies. `lost` is what threads, folds, boom and water have taken. The little
// that lies in stretched threads is counted there too, so it can swing about nought.
function openAccount(t,line){
 const stored=energy(t,line);
 return t.account={given:0,cloth:0,weight:0,hands:0,start:stored.total,stored:stored.total,lost:0,eddies:0,time:0};
}
// What lies in the kicker and the sheet, which hold the boom end down.
function strain(t,line){
 if(!line)return 0;
 const {net:n,cut,cut:{S}}=t;
 if(!cut.boom)return .5*t.tug*t.tug/S.sheetSpring;
 const up=t.py[CLEW]-cut.y,kicker=Math.max(0,up-level(n,cut.x-t.px[CLEW])-line.top),sheet=line.drop?Math.max(0,up-line.sheetTop-sheetSlack(line,Math.abs(t.boom)).rise):line.taut?Math.max(0,up-line.sheetTop):0;
 return .5*(S.boomSpring*kicker*kicker+S.sheetSpring*sheet*sheet);
}
function energy(t,line){
 const {u,v,w,bend,cut:{S},net:{mass}}=t;let moving=0;
 for(let k=0;k<NODES;k++)moving+=.5*mass[k]*(u[k]*u[k]+v[k]*v[k]+w[k]*w[k]);
 moving+=.5*S.mastMass*(bend[1]*bend[1]+bend[3]*bend[3]);
 const mast=.5*S.mastTip*((bend[0]-S.preBend)**2+bend[2]*bend[2]),ropes=strain(t,line);
 return {moving,mast,ropes,total:moving+mast+ropes};
}
function keepBook(t,air,line,h){
 const {x,y,z,px,py,pz,fx,fy,fz,bend,net:{cloth,mass,boomMass}}=t,b=t.account,{gx,gy,gz}=line,{S,boom}=t.cut;
 let work=0,weight=0,given=0,moving=0;
 for(let k=0;k<NODES;k++){
  const j=Math.min(ROWS-1,(k/WIDE)|0),dx=px[k]-x[k],dy=py[k]-y[k],dz=pz[k]-z[k],m=k===CLEW&&boom?cloth[k]+.5*boomMass:k===HEAD||k%WIDE===0?0:cloth[k];
  work+=fx[k]*dx+fy[k]*dy+fz[k]*dz;weight+=m*(gx*dx+gy*dy+gz*dz);
  given+=h*(fx[k]*air.x[j]+fy[k]*air.y[j]+fz[k]*air.z[j]);
  moving+=.5*mass[k]*(dx*dx+dy*dy+dz*dz)/(h*h);
 }
 const da=tip[0]-bend[0],ds=tip[1]-bend[2],ax=t.cut.x-x[CLEW],az=z[CLEW],torque=(line.torque||0)/(ax*ax+az*az+1e-9);
 moving+=.5*S.mastMass*(da*da+ds*ds)/(h*h);
 b.time+=h;b.given+=given;b.cloth+=work;b.weight+=weight;b.eddies+=given-work;
 b.hands+=torque*(az*(px[CLEW]-x[CLEW])+ax*(pz[CLEW]-z[CLEW]));
 b.stored=moving+.5*S.mastTip*((tip[0]-S.preBend)**2+tip[1]*tip[1])+strain(t,line);
 b.lost=b.cloth+b.weight+b.hands-(b.stored-b.start);
}

// ---- On the boat ----------------------------------------------------------
// The net lives beside the boat's state and never in it, so nothing new is
// saved or sent. A state that has none gets one built from its boom and rig.
const sails=new WeakMap(),physics=()=>root.SailPhysics;
const has=s=>!!root.SailingBoats.get(s.boatId).cloth;
const VANG=.55;
// How high the kicker lets the boom end go.
const kickerTop=(S,v)=>{const [hard,usual,slack]=S.kicker;return v==null?usual:v>VANG?usual+(hard-usual)*(v-VANG)/(1-VANG):slack+(usual-slack)*v/VANG;};
// How much of the sail is set, along the chord and up the luff. The Laser rolls
// hers round the mast, and a jib round its stay. The Racer's mainsail is shortened
// at the foot and comes down on the boom; her small jib is lower and narrower.
function setOf(t,s,c){
 const B=root.SailingBoats,r=s.cruiserRig,spread=B.sailSpread(c,t.cut.name,s);
 if(!t.cut.boom){const small=B.headsailScale(r?.headsail);return {chi:small*spread*(1-(s.gear?.furl??0)),tall:small};}
 const reefed=B.softSailReefScale(c,r?.reef)*spread;
 return c.id==='laser'?{chi:reefed,tall:1}:{chi:1,tall:reefed};
}
// A sail that is struck ends as a roll on the mast or a heap on the boom. Below a
// quarter of its size the net stays there, and carries the smaller part as less air on it.
const NARROW=.25;
function fit(t,s,c){
 const {chi,tall}=setOf(t,s,c),wide=Math.max(chi,(!t.cut.boom&&t.cut.S.narrowest)||NARROW),high=Math.max(tall,NARROW),{net}=t;t.furl=chi/wide*(tall/high);
 // The thick, uneven roll on the stay costs lift, and the pull at the leading edge.
 if(!t.cut.boom)t.roll=root.SailingGear.furledBag(s.gear?.furl??0);
 // Cloth that lies in a heap on the boom stands in the wind, but lifts no more.
 if(t.cut.lowers)t.heap=1-t.furl;
 if(Math.abs(net.chi-wide)>1e-6||Math.abs(net.tall-high)>1e-6){
  const grow=high/net.tall,{y}=t.cut;restLengths(net,c,wide,net.small,high);
  if(grow!==1)for(let k=0;k<NODES;k++)t.y[k]=y+(t.y[k]-y)*grow;
 }
 return t;
}
// The sail as the shared rig numbers describe it.
function drawnShape(t,s,c){
 const r=s.rig,{S}=t.cut;
 if(!t.cut.boom){
  const deep=clamp(Math.abs(r?.jibDraft??S.depth),.01,.2),side=r?.jibDraft?Math.sign(r.jibDraft):Math.sign(t.boom)||1,sag=.25*clamp(s.sail?.jib?.load??0,0,1);
  return {side,depth:()=>deep,twist:v=>side*S.cutTwist*1.6*v,bendAft:.5*sag,bendSide:side*sag};
 }
 const side=Math.sign(s.boom)||r?.side||-1,angle=(r?.twist??c.baseTwist)*(r?.sideBlend??side);
 const depth=v=>{const d=r?physics().mainDraftAt(r,v):undefined;return Math.abs(d??r?.camber??S.depth);};
 // The cloth turns evenly up the mast. The shared number is told as if it grew
 // with the height squared, and .6 of it is the same turn at half and three quarters.
 const laser=c.id==='laser';
 return {side:r?.mainDraft?Math.sign(r.mainDraft):side,depth:v=>clamp(depth(v),.01,.2),twist:v=>.6*angle*v,
  bendAft:laser?.37:S.cutBend,bendSide:(laser?.4:.2)*clamp(s.sail?.load??0,0,1)*side,rise:laser?-.1:0};
}
// ---- Jib sheets
// The furthest out the clew can go, from the middle of the boat, and on which side
// the sheet is made fast. A sheet that nobody has touched goes with the mainsheet,
// and is let run with it. Aft of the beam a mainsail that is all the way out still draws,
// and nothing has been let go: there they keep the jib's sheet in hand too, or it would whip
// round the stay. Hove to, the clew is held out to windward.
function jibTrim(s,c,{awa=0,aws=0}){
 const P=physics(),own=s.cruiserRig?.jibSheet,{open,after}=cutOf(c,'jib').S,loose=own==null?(1-smooth(.02,.22,s.sheet))*(1-smooth(80*DEG,110*DEG,Math.abs(awa))):0,limit=own==null?P.boomLimit(s.sheet,c)*(after+(1.1-after)*loose)+open*DEG:(76-69*own)*DEG;
 const hove=s.gear?.hove;
 if(hove&&hove.back>.5)return {side:hove.tack,limit:Math.abs(root.SailingGear.jibAngle(s,0)),out:true};
 // Aback it stays fast on the old side. Else it is trimmed to leeward, and a boat
 // that lies head to wind, or in no wind, keeps the sheet she has.
 return {side:s.jibBack?s.jibLee:Math.abs(awa)>3*DEG&&aws>.5?-Math.sign(awa):0,limit};
}
// How far out the car stands, and the rope from it to the clew, when the foot lies
// `beta` from the middle.
function carAt(t,beta,out){
 const {cut:{x,S:{lead}},net:{clewReach:reach}}=t;
 if(out)return {car:x-reach*Math.cos(beta),wide:reach*Math.sin(beta)};
 return {car:Math.min(lead.fore,x-reach*Math.cos(beta)-lead.aft),wide:clamp(reach*Math.sin(beta),lead.near,lead.far)};
}
function sheetOut(t,beta,out){
 const {cut:{x,y,S},net:{clewReach:reach,chi}}=t,{car,wide}=carAt(t,beta,out);
 return Math.hypot(x-reach*Math.cos(beta)-car,y+S.clewRise*chi-S.lead.y-S.lead.hard*(S.lead.fade?1-smooth(S.lead.fade[0]*DEG,S.lead.fade[1]*DEG,Math.abs(beta)):1),reach*Math.sin(beta)-wide);
}
// In a tack the crew of a drawn jib with winches lets the old sheet run and takes
// the new one in only when the jib has come through. FREE: how much more rope the
// clew has meanwhile, by the reach of the foot (by eye). The phases are read from
// the boat and change nothing in how she sails.
const FREE=.2;
const tackOf=(t,s,c)=>{const P=root.TackPhase||globalThis.TackPhase;return c.drawnCloth&&c.winchX&&P?P.read(t.tack||={},s):null;};
function jibRopes(t,s,c,wind,h,main){
 const {side:wanted,limit,out}=jibTrim(s,c,wind),side=wanted||t.fast||s.jibLee||Math.sign(s.boom)||1,goal=sheetOut(t,limit,out),{car,wide}=carAt(t,limit,out),{cut:{S}}=t,front=c.mastX+.16;
 if(t.fast!==side||!h){
  // The new sheet is picked up as it lies: from the clew, round the mast, to the deck.
  t.line=!h||!t.fast?goal:Math.max(goal,ropeNow(t,side,front,car,wide));t.fast=side;
 }
 // What the crew lets out goes at once. A slack sheet comes in hand over hand, and
 // one that pulls harder than a man can hold is wound in on the winch.
 const tack=tackOf(t,s,c),hand=S.haul*(t.sheet<600?1:.2);
 if(tack?.phase==='slip'&&h)t.line=Math.max(t.line,goal+FREE*t.net.clewReach);
 else{
  // Brought home evenly while the man at the winch works, not snatched.
  const left=tack?.phase==='hal'?(root.TackPhase||globalThis.TackPhase).HAUL-.3-(s.time-tack.slipped):0;
  t.line=goal>t.line?goal:Math.max(goal,t.line-(left>0?Math.min(hand,(t.line-goal)/left):hand)*h);
 }
 t.car=car;t.wide=wide;
 const cp=Math.cos(s.pitch||0);
 for(let j=0;j<ROWS;j++)behind[j]=main?besideMast(main,t.y[j*WIDE+4],c):0;
 const rig=main?.cut.shroud;
 if(rig){const mid=rig.follow[0];bar.y=rig.spreader;bar.mx=rig.x-main.bend[0]*mid;bar.mz=main.bend[2]*mid;bar.tx=bar.mx-rig.aft[1];bar.tz=side*rig.out[1]+bar.mz;bar.side=side;bar.most=rig.most;}
 return {side,car,wide,length:t.line,front,thick:.12,behind,bar:rig?bar:null,limit,gx:-G*Math.sin(s.pitch||0),gy:-G*cp*Math.cos(s.heel||0),gz:G*cp*Math.sin(s.heel||0),torque:0,water:9};
}
const behind=new Float64Array(ROWS),bar={y:0,mx:0,mz:0,tx:0,tz:0,side:1,most:0};
function ropeNow(t,side,front,lx,wide){
 const ly=t.cut.S.lead.y,cx=t.x[CLEW],cy=t.y[CLEW],cz=t.z[CLEW];
 return side*cz<0&&cx<front?Math.hypot(front-cx,cz)+Math.hypot(front-lx,cy-ly,wide):Math.hypot(cx-lx,cy-ly,cz-side*wide);
}
// How far the mainsail stands to starboard for each metre behind the mast.
function besideMast(t,y,c){
 let r=0;while(r<ROWS-2&&t.y[(r+1)*WIDE]<y)r++;
 const a=r*WIDE,b=a+WIDE,f=clamp((y-t.y[a])/Math.max(.01,t.y[b]-t.y[a]),0,1);
 return (t.z[a+1]*(1-f)+t.z[b+1]*f)/Math.max(.1,c.mastX-t.x[a+1]*(1-f)-t.x[b+1]*f);
}
// The stay is made fast on the mast, and its upper end goes where the mast bends.
function followMast(t,main){
 const {net:n,cut}=t,v=clamp((cut.y+cut.luff-main.cut.y)/main.cut.luff,0,1),k=main.cut.psi(v),aft=main.bend[0]*k,out=main.bend[2]*k,luff=cut.luff*n.tall;
 for(let j=0;j<=ROWS;j++){const f=cut.heights[j]*n.tall;n.lean[j]=n.slope*luff*cut.heights[j]+aft*f;n.out[j]=out*f;}
}
function prepare(s,c,env){
 let t=sails.get(s);const fresh=!t;
 if(fresh)sails.set(s,t=make(c));
 fit(t,s,c);
 // A boat that has just been righted gets her boom on the other side at once.
 // The sail cannot be swung there in one step, so it is hung there anew.
 if(fresh||env&&Math.abs(wrap(s.boom-t.boom))>1.2){place(t,s.boom,s.boomRate||0,drawnShape(t,s,c));if(t.jib)hangJib(t,s,c,env);if(env)settle(t,s,c,env);}
 if(t.boom!==s.boom)turn(t,s.boom,s.boomRate||0);
 return t;
}
function hangJib(t,s,c,env){
 const {jib}=t,wind=physics().windForState(s,env||{}),{side,limit}=jibTrim(s,c,wind);
 fit(jib,s,c);followMast(jib,t);jib.boom=(side||s.jibLee||Math.sign(s.boom)||1)*Math.min(limit,Math.max(4*DEG,Math.abs(wind.awa??0)));jib.fast=0;jib.wash.fill(0);t.wash.fill(0);
 place(jib,jib.boom,0,drawnShape(jib,s,c));
}
// A new sail, or one whose cloth was lost on the way here, finds its shape with
// the boom held and the cloth slowed, before it pulls on the boat.
function settle(t,s,c,env){
 const line=ropes(s,c,env),air=meet(t,s,c,env);line.swing=0;
 for(let i=0;i<40;i++){
  step(t,air,line,1/60);still(t);
  if(t.jib)moveJib(t,s,c,env,1/60,true);
 }
}
function still(t){
 for(let k=0;k<NODES;k++){t.u[k]*=.8;t.v[k]*=.8;t.w[k]*=.8;}
 t.bend[1]*=.8;t.bend[3]*=.8;t.past.fill(0);t.past.set(t.u,0);t.past.set(t.v,NODES);t.past.set(t.w,2*NODES);
}
// Cloth that is only for the eye must show a sail that draws as full to leeward. Her
// coarse nets twist off at the head further than the wind and are backwinded by the
// other sail, and then belly to windward. So every row of a sail whose foot is filled
// meets the wind at DRAW at least: the mainsails of the cruiser and the Folkboat, and
// every drawn jib. The skiffs' mainsails, turned like this, went through the mast.
// A foot that is let out to the wind still flaps.
// The row is taken to stand no more than SPILL outside the foot, or the wind that is
// turned after it would let it twist off without end.
// More wind than HARDEST stretched the soft nets into a balloon; a crew flattens her sails instead.
const DRAW=12*DEG,SPILL=30*DEG,FILLED=-5*DEG,HARDEST=6;
function fill(t,air){
 const side=Math.sign(t.boom),from=j=>Math.atan2(air.z[j],-air.x[j]);
 if(!(side*wrap(from(1)-t.boom)>FILLED))return;
 for(let j=0;j<ROWS;j++){
  const v=Math.min(HARDEST,Math.hypot(air.x[j],air.z[j])),k=v/(Math.hypot(air.x[j],air.z[j])+1e-9);air.x[j]*=k;air.z[j]*=k;
  const stands=Math.min(side*rowShape(t,j).angle,side*t.boom+SPILL),short=DRAW-(side*from(j)-stands);
  if(short<=0)continue;
  const to=from(j)+side*short;air.x[j]=-v*Math.cos(to);air.z[j]=v*Math.sin(to);
 }
}
// A headsail that is rolled away is not moved at all.
const jibUp=(s,c)=>root.SailingBoats.sailSpread(c,'jib',s)*(1-(s.gear?.furl??0))>.02;
// One step of the jib, after the mainsail's. Then the air between the two follows.
function moveJib(t,s,c,env,h,calm,wind=physics().windForState(s,env)){
 const {jib}=t;
 if(!jibUp(s,c)){if(!jib.away){jib.away=true;jib.row.fill(0);jib.load.fill(0);jib.pins.fill(0);jib.bound.fill(0);jib.pressure.fill(0);jib.sheet=jib.beat=jib.strain=0;t.wash.fill(0);}return null;}
 if(jib.away){jib.away=false;hangJib(t,s,c,env);}
 fit(jib,s,c);followMast(jib,t);
 const line=jibRopes(jib,s,c,wind,h,t),air=meet(jib,s,c,env,undefined,jibAir);
 if(c.drawnCloth)fill(jib,air);
 step(jib,air,line,h);if(calm)still(jib);
 {const before=jib.boom;jib.boom=Math.atan2(jib.z[CLEW],jib.cut.x-jib.x[CLEW]);jib.boomRate=wrap(jib.boom-before)/h;}
 // Nets for the eye send no air across each other: the cruiser's mainsail stood inside out.
 if(c.drawnCloth)return air;
 const share=Math.min(1,CALM*h);crossAir(jib,t,air,share);crossAir(t,jib,air,share);
 return air;
}
const SPOTS=[1,5,10],SPREAD=SPOTS.map((a,i)=>Float64Array.from({length:ROWS},(_,j)=>SPOTS.reduce((p,b,k)=>k===i?p:p*(j-b)/(a-b),1)));
const airs=()=>({sea:0,x:new Float64Array(ROWS),y:new Float64Array(ROWS),z:new Float64Array(ROWS),scale:new Float64Array(ROWS),dry:new Float64Array(ROWS),speed:0,power:1});
const flowing=airs(),jibAir=airs();
// The air each row meets: the wind at its place and height, less the way the
// boat, its roll and its pitch move that place. Three heights carry the rest.
// The jib asks after the mainsail, and takes the height of the water from her.
function meet(t,s,c,env,override,air=flowing){
 const P=physics(),a=P.axes(s.theta),fx=P.bodyOffset(s,{x:1,y:0,z:0}),fy=P.bodyOffset(s,{x:0,y:1,z:0}),fz=P.bodyOffset(s,{x:0,y:0,z:1});
 air.x.fill(0);air.y.fill(0);air.z.fill(0);air.speed=0;
 let point=null;
 for(let i=0;i<3;i++){
  const n=SPOTS[i]*WIDE+4,p={x:t.x[n],y:t.y[n],z:t.z[n]},q=P.sailAirAt(s,env,p,override),f=q.x*a.fx+q.y*a.fy,r=q.x*a.rx+q.y*a.ry,k=SPREAD[i];
  const x=fx.f*f+fx.r*r+fx.up*q.z,y=fy.f*f+fy.r*r+fy.up*q.z,z=fz.f*f+fz.r*r+fz.up*q.z;
  for(let j=0;j<ROWS;j++){air.x[j]+=k[j]*x;air.y[j]+=k[j]*y;air.z[j]+=k[j]*z;}
  air.speed+=q.trueSpeed/3;if(i===1)point=q.point;
 }
 const {most}=t.cut.S;if(most)for(let j=0;j<ROWS;j++){const v=Math.hypot(air.x[j],air.y[j],air.z[j]);if(v>most){const k=most/v;air.x[j]*=k;air.y[j]*=k;air.z[j]*=k;}}
 // Cloth under water has no wind on it. Upright the foot is clear of the waves.
 const low=Math.abs(P.wrap(s.heel))>.45||Math.abs(P.wrap(s.pitch||0))>.45,sea=air.sea=!low?0:air===jibAir?flowing.sea:P.waveHeightAt(point.x,point.y,s.time,env);
 air.power=clamp(s.recoveryAeroScale??1,0,1)*t.furl*(t.cut.boom?1:P.behindExtra(s));
 for(let j=0;j<ROWS;j++){
  const n=j*WIDE+4;
  const dry=low?smooth(-.05,.22,(s.heave||0)+fx.up*t.x[n]+fy.up*t.y[n]+fz.up*t.z[n]-sea):1;
  air.dry[j]=dry;air.scale[j]=dry*air.power;
 }
 return air;
}
// Sheet, kicker and hands on the boom, and which way is down.
function ropes(s,c,env,hands=0){
 const P=physics(),gear=root.SailingGear,g=s.gear,{S}=cutOf(c),limit=g?gear.boomLimit(s,c,P.boomLimit(s.sheet,c)):P.boomLimit(s.sheet,c),stop=Math.min(g?gear.boomStop(s,c):c.boomMax,limit+5*DEG);
 const cp=Math.cos(s.pitch||0),side=Math.sign(s.boom)||1;
 return {limit,stopAt:stop,margin:Math.max(0,stop-limit),stop:S.sheetEnd,spring:S.sheetTurn*c.boomInertia,damping:15*c.boomInertia,
  taut:side*s.boom>=limit-2*DEG,top:kickerTop(S,g?.vang),sheetTop:S.sheetTop[0]+S.sheetTop[1]*Math.max(0,limit-c.boomMin),
  drop:S.sheetDrop,reach:c.sailFoot,car:S.traveller,
  gx:-G*Math.sin(s.pitch||0),gy:-G*cp*Math.cos(s.heel||0),gz:G*cp*Math.sin(s.heel||0),
  torque:hands+(g?gear.boomTorque(s,c):0),water:9};
}
const smoothLuff=cn=>1-smooth(.14,.63,Math.abs(cn));
// The boat's axes seen from the world: turns a pull in her frame to forward, starboard and up.
function frameOf(s){const P=physics();return {fx:P.bodyOffset(s,{x:1,y:0,z:0}),fy:P.bodyOffset(s,{x:0,y:1,z:0}),fz:P.bodyOffset(s,{x:0,y:0,z:1})};}
const turned=({fx,fy,fz},x,y,z)=>({f:fx.f*x+fy.f*y+fz.f*z,r:fx.r*x+fy.r*y+fz.r*z,up:fx.up*x+fy.up*y+fz.up*z});
// What the wind does to one sail, in three parts from foot to head and in all.
function measure(t,air,frame,c){
 const {row,cut:{heights}}=t,sections=[],sum=new Float64Array(6);
 let cl=0,cd=0,alpha=0,luff=0,stall=0,drag=0,qArea=0,area=0,exposure=0,push=0,weight=0,cx=0,cy=0,cz=0;
 for(let part=0;part<3;part++){
  let sx=0,sy=0,sz=0,sa=0,sn=0,sl=0,sf=0,sg=0,sv=0,sq=0,ux=0,uz=0,px=0,py=0,pz=0;
  for(let j=part*4;j<part*4+4;j++){
   const r=j*FIELDS,A=t.area[j],q=.5*c.airDensity*row[r+SPEED]**2*air.scale[j]*A,x=row[r],y=row[r+1],z=row[r+2],n=j*WIDE+3;
   for(let k=0;k<6;k++)sum[k]+=row[r+k];
   sx+=x;sy+=y;sz+=z;sa+=A;sn+=row[r+NORMAL]*A;sl+=row[r+LIFT]*A;sf+=row[r+FLOW]*A;sg+=row[r+ANGLE]*A;sv+=row[r+SPEED]*A;sq+=q;
   const v=Math.hypot(air.x[j],air.y[j],air.z[j])+1e-9;ux+=air.x[j]*A;uz+=air.z[j]*A;
   drag+=(x*air.x[j]+y*air.y[j]+z*air.z[j])/v;
   px+=t.x[n]*A;py+=t.y[n]*A;pz+=t.z[n]*A;exposure+=air.dry[j]*A;
   const w=Math.abs(row[r+NORMAL])*A;weight+=w;cx+=w*t.x[n];cy+=w*t.y[n];cz+=w*t.z[n];
  }
  const force=turned(frame,sx,sy,sz),cn=sl/sa,u=Math.hypot(ux,uz)+1e-9,flow=turned(frame,ux/u,0,uz/u),point={x:px/sa,y:py/sa,z:pz/sa},speed=sv/sa;
  const section={height:heights===HEIGHT?[7/45,13/27,7/9][part]:heights[part*4+2],pressurePa:-sn/sa,point,drive:force.f,sideForce:force.r,vertical:force.up,alpha:Math.asin(clamp(sg/sa,-1,1)),luff:speed<.05?1:smoothLuff(cn),stall:1-sf/sa,
   airForward:flow.f,airRight:flow.r,localAirSpeed:speed,apparentSpeed:speed,trueSpeed:air.speed,load:Math.hypot(sx,sy,sz)};
  sections.push(section);
  area+=sa;qArea+=sq;push+=sn;cl+=cn*sa;alpha+=section.alpha*sa;luff+=section.luff*sa;stall+=section.stall*sa;
 }
 cl/=area;alpha/=area;luff/=area;stall/=area;exposure/=area;cd=qArea>1e-9?drag/qArea:0;
 return {sections,sum,cl,cd,alpha,luff,stall,lift:cl*qArea,drag,qArea,area,exposure,push,weight,centre:weight>1e-9?{x:cx/weight,y:cy/weight,z:cz/weight}:null};
}
// Forces and turning moments on the boat from a pull in her own frame.
function pullOf(s,frame,use){
 const total=turned(frame,use[0],use[1],use[2]),turn=turned(frame,use[3],use[4],use[5]);
 return {total,rollMoment:Math.cos(s.pitch||0)*turn.f+Math.sin(s.pitch||0)*turn.up,pitchMoment:turn.r,yawMoment:turn.up};
}
// The same report as the tabulated sails give, from the pressure on the cloth. With
// `moving` the loads are the pull on the boat, else the pressure alone.
function report(s,c,env,t,air,wind,moving,jibAir){
 const P=physics(),frame=frameOf(s),a=P.axes(s.theta),{net}=t,m=measure(t,air,frame,c),chi=net.chi*t.furl,side=s.rig?.side??(Math.sign(s.boom)||-1),shown=190*(c.id==='laser'?1:c.sailArea/7.06);
 let {total,rollMoment,pitchMoment,yawMoment}=pullOf(s,frame,moving?t.load:m.sum),{cl,cd,alpha,luff,stall,lift,drag,qArea,exposure}=m;
 const twist=s.rig?.twist??c.baseTwist,camber=s.rig?.camber??c.camber,fill=s.rig?.fill??1,aws=wind.aws,laser=c.id==='laser',tall=laser?1:net.tall*t.furl,wide=laser?chi:1;
 const centre=m.centre||{x:c.mastX-c.sailCPChord*chi*Math.cos(s.boom),y:c.sailCPHeight,z:c.sailCPChord*chi*Math.sin(s.boom)};
 const main={area:(c.mainArea||c.sailArea)*(laser?chi:tall),pressurePa:-m.push/m.area,luffScale:tall,chordScale:wide,trim:s.sheet,centre,angle:s.boom,drive:total.f,sideForce:total.r,vertical:total.up,rollMoment,alpha,luff,stall,
  load:clamp(Math.hypot(total.f,total.r,total.up)/shown,0,1),side,twist,camber,fill,sections:m.sections,...(laser?{boomTorque:m.sum[4]+c.mastX*m.sum[2]}:{})};
 let jib=null;
 if(t.jib){
  jib=jibReport(s,c,t.jib,jibAir,frame,moving);const {pull:p,m:o}=jib,share=jib.sail.area/(jib.sail.area+main.area);jib=jib.sail;
  if(p){
   total={f:total.f+p.total.f,r:total.r+p.total.r,up:total.up+p.total.up};rollMoment+=p.rollMoment;pitchMoment+=p.pitchMoment;yawMoment+=p.yawMoment;
   const both=(x,y)=>x*(1-share)+y*share;
   cl=both(cl,o.cl);cd=both(cd,o.cd);alpha=both(alpha,o.alpha);luff=both(luff,o.luff);stall=both(stall,o.stall);exposure=both(exposure,o.exposure);lift+=o.lift;drag+=o.drag;qArea+=o.qArea;
  }
 }
 const pull=Math.hypot(total.f,total.r),running=wind.awa!=null&&Math.abs(wind.awa)>125*DEG&&total.f>0&&cd>.55*Math.abs(cl),flow=aws<.15||luff>.48?'luff':running?'running':stall>.55?'stalled':'attached';
 return {wind,main,jib,spinnaker:null,alpha,cl,cd,lift,drag,qArea,fx:total.f*a.fx+total.r*a.rx,fy:total.f*a.fy+total.r*a.ry,fz:total.up,drive:total.f,sideForce:total.r,side,load:clamp(pull/190,0,1),luff,stall,flow,twist,camber,fill,
  cpX:centre.x,cpR:centre.z,rollMoment,pitchMoment,yawMoment,exposure};
}
function jibReport(s,c,t,air,frame,moving){
 const small=root.SailingBoats.headsailScale(s.cruiserRig?.headsail),up=air&&!t.away,wide=up?t.net.chi*t.furl:0,m=up?measure(t,air,frame,c):null,pull=up?pullOf(s,frame,moving?t.load:m.sum):null;
 const total=pull?.total||{f:0,r:0,up:0},area=c.jibArea*small*wide,mid=up?rowShape(t,4):null,[lower,middle]=m?.sections||[],flow=middle||{airForward:-1,airRight:0,localAirSpeed:0};
 const sail={area,pressurePa:m?-m.push/m.area:0,luffScale:small,chordScale:wide,nominalArea:c.jibArea,trim:s.cruiserRig?.jibSheet??s.sheet,angle:up?rowShape(t,1).angle:0,alpha:m?.alpha??0,cl:m?.cl??0,cd:m?.cd??0,lift:m?.lift??0,drag:m?.drag??0,
  drive:total.f,sideForce:total.r,vertical:total.up,rollMoment:pull?.rollMoment??0,localAirSpeed:flow.localAirSpeed,localAwa:Math.atan2(-flow.airRight,-flow.airForward),luff:m?.luff??1,stall:m?.stall??0,
  load:clamp(Math.hypot(total.f,total.r)/(190*c.jibArea/7.06),0,1),point:m?.centre||{x:c.jibCPX,y:c.jibCPHeight,z:0},camber:mid?Math.abs(mid.depth):0,fill:area>0?s.rig?.jibFill??0:0,side:Math.sign(t.boom)||1,sections:m?.sections};
 return {sail,m,pull};
}
// The pull a sail would settle at, without moving any cloth. It answers for any
// state, also a copy that only asks "what if": the shape comes from the boom,
// the twist and the depth in the state.
const ghosts=new WeakMap();
function steady(s,c,env,override){
 const P=physics(),wind=P.windForState(s,env,override);let t=ghosts.get(c);
 if(!t)ghosts.set(c,t=make(c));
 fit(t,s,c);place(t,s.boom,0,drawnShape(t,s,c));
 const air=meet(t,s,c,env,override),{jib}=t,both=jib&&jibUp(s,c);let front=null;
 if(s.boomRate)for(let j=0;j<ROWS;j++){const n=j*WIDE+4;air.x[j]-=s.boomRate*t.z[n];air.z[j]-=s.boomRate*(c.mastX-t.x[n]);}
 if(jib)jib.away=!both;
 if(both){
  const {side,limit}=jibTrim(s,c,wind),reach=Math.abs(wind.awa??0),aback=s.jibBack||s.gear?.hove?.back>.5;
  jib.boom=(side||s.jibLee||Math.sign(s.boom)||1)*(aback?limit:Math.min(limit,Math.max(4*DEG,reach)));
  fit(jib,s,c);place(jib,jib.boom,0,drawnShape(jib,s,c));front=meet(jib,s,c,env,override,jibAir);
  jib.wash.fill(0);t.wash.fill(0);blow(t,air,0);
  // The two sails turn each other's air. Going round twice comes within a few in a hundred.
  for(let i=0;i<2;i++){crossAir(jib,t,front,1);jib.row.fill(0);blow(jib,front,0);crossAir(t,jib,air,1);t.row.fill(0);blow(t,air,0);}
  slacken(jib);
 }else{if(t.wash)t.wash.fill(0);t.row.fill(0);blow(t,air,0);}
 slacken(t);
 return report(s,c,env,t,air,wind,false,front);
}
// A sail that is let out past the wind does not keep its depth: it flaps. The
// moving cloth finds this for itself, so the still one is told from the load at
// the leading edge. The limits follow runs of the net itself.
function slacken(t){
 const {row}=t;
 for(let j=0;j<ROWS;j++){
  const r=j*FIELDS,sign=Math.sign(row[r+LIFT])||1,lost=smooth(.02,-.10,sign*row[r+LEADING]);
  if(!lost)continue;
  for(const k of [FX,FY,FZ,MX,MY,MZ,NORMAL,LIFT])row[r+k]*=1-.9*lost;
 }
}
// One step of the boat's own sails. Returns what pulls on the boat.
function sail(s,c,env,h,hands,wind){
 const t=prepare(s,c,env),line=ropes(s,c,env,hands),air=meet(t,s,c,env);
 step(t,air,line,h);
 s.boom=t.boom;s.boomRate=t.boomRate;
 const front=t.jib?moveJib(t,s,c,env,h,false,wind):null;
 shareRig(s,c,t);
 const moment=t.sheet;
 s.sheetLoad={limit:line.limit,stop:line.stopAt,taut:moment>1e-6,momentNm:moment,mechanicalStop:line.stopAt===c.boomMax&&Math.abs(s.boom)>c.boomMax};
 return {sail:report(s,c,env,t,air,wind,true,front),limit:line.limit,moment,snap:t.snap};
}
// ---- To be looked at ------------------------------------------------------
// A picture is drawn between two steps, from a copy of the boat's state. `show`
// tells which net the copy belongs to and how far it is towards the last step.
const shown=new WeakMap();
function show(copy,state,part=1){const net=sails.get(state);if(net)shown.set(copy,{net,part});}
const seen=s=>shown.get(s)||(sails.has(s)?{net:sails.get(s),part:1}:null);
// A friend's boat sends its boom, its sheet and its motion, but no cloth. The
// cloth on this screen is moved here, by the same air, round the boom that came.
// It pulls on nothing. `still` only gives it the shape the rig numbers tell of.
function follow(t,s,env,dt,still=false){
 const c=root.SailingBoats.get(s.boatId),steps=still?0:Math.min(12,Math.round(dt*60));
 const fresh=!t||t.config!==c;if(fresh)t=make(c);
 fit(t,s,c);
 if(fresh||still||Math.abs(wrap(s.boom-t.boom))>1.2){place(t,s.boom,0,drawnShape(t,s,c));if(t.jib)hangJib(t,s,c,env);}
 if(!steps)return t;
 const line=ropes(s,c,env),air=meet(t,s,c,env);line.swing=wrap(s.boom-t.boom)*60/steps;
 for(let i=0;i<steps;i++){step(t,air,line,1/60);if(t.jib)moveJib(t,s,c,env,1/60);}
 return t;
}
// Cloth that is only for the eye. It is moved by the same air and held by the same
// sheet and boom as the boat's state tells of, in one step for two pictures, and
// nothing of it goes back. `stamp` counts the steps, so a picture knows when to redraw.
const SKETCH=1/30; // s
// Nothing is pulled out of this cloth, so nothing needs it to fold the wrong way. A soft
// net let out to the wind, or one in the jib's downwash, turns its belly to windward while
// the boat's state says the sail still draws. So a sail that draws keeps at least this
// depth to leeward of its chords, and only one that truly flaps is left to do as it likes.
const BELLY=.06;       // share of the chord
const APART=.1;        // m, the least there is between one drawn sail and the next
function lies(t,s,sail){
 const awa=s.wind?.awa??0,lee=-Math.sign(awa);
 if(!lee||s.capsized||s.recovering||Math.sign(t.z[CLEW])!==lee)return;
 const share=BELLY*(1-smooth(.75,.95,sail?.luff??0))*smooth(12*DEG,22*DEG,Math.abs(awa));
 if(!share)return;
 for(let j=1;j<ROWS;j++){
  const a=j*WIDE,dx=t.x[a+COLS]-t.x[a],dz=t.z[a+COLS]-t.z[a],l=Math.sqrt(dx*dx+dz*dz);
  if(l<.05)continue;
  const nx=lee*dz/l,nz=-lee*dx/l;
  for(let i=1;i<COLS;i++){
   const n=a+i,push=share*l*Math.sin(PI*i/COLS)-(t.x[n]-t.x[a])*nx-(t.z[n]-t.z[a])*nz;
   if(push>0)shift(t,n,nx,nz,push);
  }
 }
}
function shift(t,n,nx,nz,push){
 t.x[n]+=push*nx;t.z[n]+=push*nz;
 const back=t.u[n]*nx+t.w[n]*nz;if(back<0){t.u[n]-=back*nx;t.w[n]-=back*nz;}
}
// How far, and which way, a place of another sail must move to stand to leeward of this
// mainsail, whose nodes are `main`. Null where the two do not overlap or it already does.
const rowAt=new Float64Array(2*WIDE);
function beside(main,px,py,pz,lee,gap=APART){
 const {x,y,z}=main;
 let j=0;while(j<ROWS-1&&y[(j+1)*WIDE]<py)j++;
 const a=j*WIDE,b=a+WIDE<NODES-1?a+WIDE:a,low=y[a],high=b>a?y[b]:y[HEAD];
 if(py<low-.3||py>y[HEAD])return null;
 const f=clamp((py-low)/(high-low||1),0,1),to=b>a?b:-1;
 for(let i=0;i<WIDE;i++){
  const n=a+i,m=to<0?HEAD:to+i;
  rowAt[2*i]=x[n]+(x[m]-x[n])*f;rowAt[2*i+1]=z[n]+(z[m]-z[n])*f;
 }
 const ax=rowAt[0],az=rowAt[1],dx=rowAt[2*COLS]-ax,dz=rowAt[2*COLS+1]-az,l=Math.sqrt(dx*dx+dz*dz);
 if(l<.05)return null;
 const u=((px-ax)*dx+(pz-az)*dz)/(l*l);
 if(u<0||u>1.08)return null;
 const nx=lee*dz/l,nz=-lee*dx/l;
 // How far the mainsail stands off its own chord just here.
 let i=1,before=0,was=0,depth=0;
 for(;i<=COLS;i++){
  const ex=rowAt[2*i]-ax,ez=rowAt[2*i+1]-az,at=(ex*dx+ez*dz)/(l*l),off=ex*nx+ez*nz;
  if(at>=u||i===COLS){depth=before+(off-before)*clamp((u-was)/(at-was||1),0,1);break;}
  was=at;before=off;
 }
 const push=depth+gap-(px-ax)*nx-(pz-az)*nz;
 // Far to windward is another matter, as with a sail set on the other side.
 return push>0&&push<3?{x:nx*push,z:nz*push}:null;
}
function jibLies(t,s){
 const {jib}=t,aback=s.jibBack||s.gear?.hove?.back>.5;
 if(!jib||jib.away||aback)return;
 lies(jib,s,s.sail?.jib);
 const lee=-Math.sign(s.wind?.awa??0);
 if(!lee||s.capsized||s.recovering||Math.sign(t.z[CLEW])!==lee||Math.sign(jib.z[CLEW])!==lee)return;
 for(let j=0;j<ROWS;j++)for(let i=1,a=j*WIDE;i<WIDE;i++){
  const n=a+i,move=beside(t,jib.x[n],jib.y[n],jib.z[n],lee);
  if(move){const push=Math.hypot(move.x,move.z);shift(jib,n,move.x/push,move.z/push,push);}
 }
}
// A sail that takes turns is stepped every fourth picture of sixty. In between, it is
// drawn on the way from where it stood before its last step to where that step took it.
function between(t){
 if(t.cut.S.turns&&t.jib)for(const q of [t,t.jib])q.part=q.span?Math.min(1,q.age/q.span):1;
 return t;
}
function sketch(t,s,env,dt){
 const c=root.SailingBoats.get(s.boatId),fresh=!t||t.config!==c;if(fresh){t=make(c);t.stamp=0;t.owed=SKETCH;}
 fit(t,s,c);
 if(t.cut.S.turns&&t.jib){t.age=(t.age||0)+Math.max(0,dt||0);t.jib.age=(t.jib.age||0)+Math.max(0,dt||0);}
 if(fresh||Math.abs(wrap(s.boom-t.boom))>1.2){place(t,s.boom,0,drawnShape(t,s,c));if(t.jib){hangJib(t,s,c,env);if(t.cut.S.turns)t.jib.stamp=(t.jib.stamp||0)+1;}t.stamp++;}
 t.owed+=Math.max(0,dt||0);if(t.owed<SKETCH-1e-3)return between(t);
 // Sails that take turns are moved one at a time, each by all the time since its own last
 // turn. Whole thirtieths of a second keep their small steps alike.
 if(t.cut.S.turns&&t.jib){
  const tick=Math.max(1,Math.min(3,Math.round(t.owed/SKETCH)))*SKETCH;t.owed=clamp(t.owed-tick,0,SKETCH);
  t.lag=Math.min(4*SKETCH,(t.lag||0)+tick);t.jib.lag=Math.min(4*SKETCH,(t.jib.lag||0)+tick);t.turn=!t.turn;
  if(t.turn){const line=ropes(s,c,env),air=meet(t,s,c,env);if(t.cut.S.turns)fill(t,air);line.swing=wrap(s.boom-t.boom)/t.lag;step(t,air,line,t.lag);lies(t,s,s.sail?.main);t.span=t.lag;t.age=t.lag=0;t.stamp++;}
  else{moveJib(t,s,c,env,t.jib.lag);jibLies(t,s);t.jib.span=t.jib.lag;t.jib.age=t.jib.lag=0;t.jib.stamp=(t.jib.stamp||0)+1;}
  return between(t);
 }
 // A slow machine takes a longer step rather than more of them.
 const h=Math.min(t.owed,.05);t.owed=0;
 const line=ropes(s,c,env),air=meet(t,s,c,env);if(t.cut.S.turns)fill(t,air);line.swing=wrap(s.boom-t.boom)/h;
 step(t,air,line,h);lies(t,s,s.sail?.main);if(t.jib){moveJib(t,s,c,env,h);jibLies(t,s);}
 t.stamp++;return t;
}
// ---- Lee ------------------------------------------------------------------
// What the air gave the sail it is missing behind her. The loss spreads as it
// drifts off, so that the air's lost momentum always equals the pull on the sail:
//   force = density x wind x loss x area of the wake.
// The wake lies along the apparent wind, since the boat moves on while the air
// drifts. It wanders from side to side as eddies let go of the edges in turn.
const LEE={wide:.45,tall:1.5,   // m, half width and height just behind the Laser's sail (from its size). A larger rig's grow with it
 spread:.09,rise:.05,           // growth per metre (estimate, as for wakes in open wind)
 reach:60,                      // m, where it is forgotten
 most:.6,                       // largest loss, as a share of the wind (estimate)
 sway:.5,shedding:.2};          // share of the half width it wanders, and Strouhal's number
function leeOf(s){
 if(!has(s)||s.capsized||s.recovering||!s.sail||!s.wind||!(s.wind.aws>.5))return null;
 const {avx,avy,aws}=s.wind,m=s.sail.main?.centre,p=physics().bodyPoint(s,m&&Number.isFinite(m.x)?m:{x:0,y:2.7,z:0});
 return {x:p.x,y:p.y,z:Math.max(.5,p.z),vx:s.vx,vy:s.vy,time:s.time,size:Math.sqrt(root.SailingBoats.get(s.boatId).sailArea/7.06),ux:avx/aws,uy:avy/aws,speed:aws,fx:s.sail.fx||0,fy:s.sail.fy||0};
}
// The lees that others feel, one for each boat that has one.
const lees=states=>states.map(leeOf).filter(Boolean);
function inLee(wind,sources,x,y,z,time){
 let vx=0,vy=0;
 for(const s of sources){
  const age=time-s.time,dx=x-s.x-s.vx*age,dy=y-s.y-s.vy*age,along=dx*s.ux+dy*s.uy;
  if(!(along>0&&along<LEE.reach))continue;
  const size=s.size??1,wide=LEE.wide*size+LEE.spread*along,tall=LEE.tall*size+LEE.rise*along,turn=2*PI*LEE.shedding*s.speed/(2*LEE.wide*size+1);
  const across=(dy*s.ux-dx*s.uy)/wide-LEE.sway*Math.sin(turn*(time-along/s.speed));
  if(across>3.5||across<-3.5)continue;
  const up=(z-s.z)/tall,down=(z+s.z)/tall,share=(Math.exp(-.5*up*up)+Math.exp(-.5*down*down))*Math.exp(-.5*across*across)*smooth(0,1.5,along)*smooth(LEE.reach,LEE.reach*.7,along);
  const loss=share/(1.225*s.speed*2*PI*wide*tall),lx=-s.fx*loss,ly=-s.fy*loss,most=LEE.most*s.speed,soft=1/Math.sqrt(1+(lx*lx+ly*ly)/(most*most));
  vx+=lx*soft;vy+=ly*soft;
 }
 if(!vx&&!vy)return wind;
 vx+=wind.vx;vy+=wind.vy;
 return {...wind,vx,vy,speed:Math.hypot(vx,vy)};
}
// Depth and turn of one row, read off the net.
function rowShape(t,j){
 const a=j*WIDE,ax=t.x[a]-t.x[a+COLS],az=t.z[a+COLS]-t.z[a],l=Math.sqrt(ax*ax+az*az)+1e-9;let d=0;
 for(let i=1;i<COLS;i++){const q=((t.z[a+i]-t.z[a])*ax-(t.x[a]-t.x[a+i])*az)/l;if(Math.abs(q)>Math.abs(d))d=q;}
 return {angle:Math.atan2(az,ax),depth:d/l};
}
// How fast the cloth moves by itself, beyond the swing of its foot.
function shaking(t){
 let shake=0;for(let j=2;j<ROWS;j++)for(let i=2;i<WIDE;i+=2){const n=j*WIDE+i,du=t.u[n]-t.boomRate*t.z[n],dw=t.w[n]-t.boomRate*(t.cut.x-t.x[n]);shake+=du*du+dw*dw;}
 return Math.sqrt(shake/((ROWS-2)*4));
}
// The numbers that are shared with the others keep their old names and meaning.
function shareRig(s,c,t){
 const r=s.rig,low=rowShape(t,2),mid=rowShape(t,6),high=rowShape(t,9);
 r.mainDraft=low.depth;r.midDraft=mid.depth;r.headDraft=high.depth;
 r.camber=(Math.abs(low.depth)*5+Math.abs(mid.depth)*3+Math.abs(high.depth))/9;
 const twist=.5*wrap(high.angle-t.boom)/.5625+.5*wrap(mid.angle-t.boom)/.25;
 r.side=t.boom>.035?1:t.boom<-.035?-1:r.side;r.twist=twist*r.side;
 // Metres per second of cloth against the old share of the chord.
 const size=c.sailFoot/2.7;
 r.flutter=c.id==='laser'?Math.min(.14,.03*shaking(t)):Math.min(.14,.03*shaking(t)/size);
 if(t.jib){r.jibDraft=t.jib.away?0:rowShape(t.jib,5).depth;r.jibFlutter=t.jib.away?0:Math.min(.14,.03*shaking(t.jib)/size);}
}

root.SailingCloth={SWEEP,cutOf,ROWS,COLS,WIDE,HEAD,NODES,CLEW,RATE,FIELDS,SETUP,HEIGHT,PSI,FIELD:{FX,FY,FZ,MX,MY,MZ,NORMAL,LIFT,LEADING,FLOW,SPEED,ANGLE},make,copy,place,turn,step,advance,blow,momentum,restLengths,widthOf,chordOf,bent,openAccount,energy,
 has,prepare,sail,steady,meet,ropes,rowShape,show,seen,follow,sketch,beside,LEE,leeOf,lees,inLee,of:s=>sails.get(s),give:(s,t)=>{if(t)sails.set(s,t);else sails.delete(s);}};
});
