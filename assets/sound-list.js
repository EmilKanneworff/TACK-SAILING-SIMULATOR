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
 rover:{by:'Collard',title:'Rover-v8-rr79',licence:'Public domain',link:'https://commons.wikimedia.org/wiki/File:Rover-v8-rr79.ogg'}
});
// Engines: a loop of whole working cycles at `rpm`.
const engine=(kind,rows)=>B.add(Object.fromEntries(rows.map(([rpm,cycles,...from])=>[kind+'-'+rpm,{file:kind+'-'+rpm+'.mp3',rpm,loop:cycles*120/rpm,from}])));
engine('v8',[[740,20,'35499'],[1080,28,'432508'],[1580,40,'35499'],[2320,60,'rover'],[3400,84,'rover'],[5000,124,'637744']]);
engine('rib',[[740,20,'35499'],[1080,28,'35499'],[1580,40,'35499'],[2320,60,'rover'],[3400,84,'rover'],[5200,132,'637744']]);
engine('six',[[690,16,'831842'],[1030,24,'baudouin'],[1540,40,'450541'],[2150,52,'450541']]);
})(globalThis.TackSoundBank);
