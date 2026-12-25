/* What the sound bank holds and where it comes from. docs/LYDKILDER.md tells how
 * each piece was cut. Only CC0, public domain and CC BY are used. */
(function(B){
'use strict';
const CC0='CC0 1.0',BY4='CC BY 4.0',FS=(user,id)=>'https://freesound.org/people/'+user+'/sounds/'+id+'/';
B.cite({
 35499:{by:'Bansemer',title:'Diesel motor on Fishing Boat',licence:CC0,link:FS('bansemer',35499)},
 432508:{by:'holderall',title:'Open header V8 cars idling and revving',licence:CC0,link:FS('holderall',432508)},
 637744:{by:'kyles',title:'outboard motor boat onboard high speed',licence:CC0,link:FS('kyles',637744)},
 831842:{by:'kevp888 or Kevin Luce',title:'250801_194635_PH_Ferry_boat_engine_and_exhaust_system',licence:BY4,link:FS('kevp888',831842)},
 450541:{by:'kyles',title:'ferry large old interior diesel engine',licence:CC0,link:FS('kyles',450541)},
 baudouin:{by:'Carlo Patrao',title:'Rockaway, Queens, NY, USA - Baudouin 6M26.3 engine, NYC Ferry',licence:'CC BY 3.0',link:'https://archive.org/details/aporee_46313_52612'},
 212441:{by:'wjauch',title:'jetski',licence:CC0,link:FS('wjauch',212441)},
 434978:{by:'felix.blume',title:'Water splash',licence:CC0,link:FS('felix.blume',434978)},
 bobler:{by:'stephan',title:'Water bubbles chortling',licence:'Public domain',link:'https://commons.wikimedia.org/wiki/File:Water_bubbles_chortling.ogg'},
 propel:{by:'SSE Library (Sunset Editorial)',title:'BOATUndwtr_Submarine prop churning; surf or rushing',licence:CC0,link:'https://archive.org/details/SSE_Library_BOATS'},
 rover:{by:'Collard',title:'Rover-v8-rr79',licence:'Public domain',link:'https://commons.wikimedia.org/wiki/File:Rover-v8-rr79.ogg'}
});
// Engines: a loop of whole working cycles at `rpm`.
const engine=(kind,rows)=>B.add(Object.fromEntries(rows.map(([rpm,cycles,...from])=>[kind+'-'+rpm,{file:kind+'-'+rpm+'.mp3',rpm,loop:cycles*120/rpm,from}])));
engine('v8',[[740,20,'35499'],[1080,28,'432508'],[1580,40,'35499'],[2320,60,'rover'],[3400,84,'rover'],[5000,124,'637744']]);
engine('rib',[[740,20,'35499'],[1080,28,'35499'],[1580,40,'35499'],[2320,60,'rover'],[3400,84,'rover'],[5200,132,'637744']]);
engine('six',[[690,16,'831842'],[1030,24,'baudouin'],[1540,40,'450541'],[2150,52,'450541']]);
engine('jet',[[1700,44],[2500,64,'212441'],[3700,92,'212441'],[5400,136,'212441'],[7400,184]]);
// Water. Loops go round unheard; the single sounds are played at the strength they are needed.
const loops=rows=>B.add(Object.fromEntries(rows.map(([name,loop,...from])=>[name,{file:name+'.mp3',loop,from}]))),shots=(from,...names)=>B.add(Object.fromEntries(names.map(name=>[name,{file:name+'.mp3',from:[from]}])));
loops([['bobler',4.4,'bobler'],['skruevand',6.5,'propel']]);
shots('434978','plask-1','plask-2','plask-3','plask-4');
})(globalThis.TackSoundBank);
