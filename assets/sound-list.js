/* What the sound bank holds and where it comes from. docs/LYDKILDER.md tells how
 * each piece was cut. Only CC0, public domain and CC BY are used. */
(function(B){
'use strict';
const CC0='CC0 1.0',BY4='CC BY 4.0',PD='Public domain',SSE='SSE Library (Sunset Editorial)',FS=(user,id)=>'https://freesound.org/people/'+user+'/sounds/'+id+'/';
B.cite({
 425862:{by:'Soundholder',title:'Diesel car engine start, idle and stop',licence:'CC BY 3.0',link:FS('Soundholder',425862)},
 827860:{by:'Mihacappy',title:'Diesel engine rev and hold',licence:CC0,link:FS('Mihacappy',827860)},
 35499:{by:'Bansemer',title:'Diesel motor on Fishing Boat',licence:CC0,link:FS('Bansemer',35499)},
 240671:{by:'lonemonk',title:'V8 start and idle (exhaust)',licence:BY4,link:FS('lonemonk',240671)},
 123685:{by:'lonemonk',title:'V8 rev and idle',licence:BY4,link:FS('lonemonk',123685)},
 432508:{by:'holderall',title:'Open header V8 cars idling and revving',licence:CC0,link:FS('holderall',432508)},
 637744:{by:'kyles',title:'outboard motor boat onboard high speed',licence:CC0,link:FS('kyles',637744)},
 831842:{by:'kevp888 (Kevin Luce)',title:'250801_194635_PH_Ferry_boat_engine_and_exhaust_system',licence:BY4,link:FS('kevp888',831842)},
 450541:{by:'kyles',title:'boat Amazon ferry 2-deck diesel barge onboard loud3 engine',licence:CC0,link:FS('kyles',450541)},
 baudouin:{by:'Carlo Patrao',title:'Rockaway, Queens, NY, USA - Baudouin 6M26.3 engine, NYC Ferry',licence:'CC BY 3.0',link:'https://archive.org/details/aporee_46313_52612'},
 212441:{by:'wjauch',title:'Jetski',licence:CC0,link:FS('wjauch',212441)},
 434978:{by:'felix.blume',title:'Water Splash',licence:CC0,link:FS('felix.blume',434978)},
 434079:{by:'felix.blume',title:'Flag flapping in the wind, cable knocking on the mast (close recording)',licence:CC0,link:FS('felix.blume',434079)},
 637945:{by:'kyles',title:'water lake waves light gentle lap at boats on beach',licence:CC0,link:FS('kyles',637945)},
 371169:{by:'borralbi',title:'Sailboat, mic at the side of the boat',licence:CC0,link:FS('borralbi',371169)},
 645974:{by:'iainmccurdy',title:'Sailing Ambience - Low Wind',licence:BY4,link:FS('iainmccurdy',645974)},
 658387:{by:'kevp888 (Kevin Luce)',title:'221101_2229v2_FR_WindyMarina',licence:BY4,link:FS('kevp888',658387)},
 360633:{by:'Pfannkuchn',title:'Stronger wind at a marina, rattling at masts and rigging of the yachts',licence:CC0,link:FS('Pfannkuchn',360633)},
 384360:{by:'Ali_6868',title:'Waves Crashing Against Wall/Break Water 2',licence:CC0,link:FS('Ali_6868',384360)},
 199282:{by:'qubodup',title:'Big Metal Chain',licence:CC0,link:FS('qubodup',199282)},
 509322:{by:'AugustSandberg',title:'Kayaking in rough weather',licence:CC0,link:FS('AugustSandberg',509322)},
 764157:{by:'ShangusBurger',title:'CRWDBatl_Crowd Grunting, Exerting, Metered, Rowing',licence:CC0,link:FS('ShangusBurger',764157)},
 103996:{by:'RutgerMuller',title:'Jumping on Wooden Plate in Hall',licence:CC0,link:FS('RutgerMuller',103996)},
 157284:{by:'inchadney',title:'ships horn',licence:BY4,link:FS('inchadney',157284)},
 138014:{by:'Kyster',title:'On the ferry 2011-12-03',licence:BY4,link:FS('Kyster',138014)},
 bobler:{by:'stephan',title:'Water bubbles chortling',licence:PD,link:'https://commons.wikimedia.org/wiki/File:Water_bubbles_chortling.ogg'},
 rover:{by:'Collard',title:'Rover-v8-rr79',licence:PD,link:'https://commons.wikimedia.org/wiki/File:Rover-v8-rr79.ogg'},
 dug:{by:'maciej janasik',title:'Akti Miaouli, Chania - flaping in the wind',licence:PD,link:'https://archive.org/details/aporee_38243_43735'},
 maager:{by:'mbrein',title:'Hack Kampmanns Pl. 1, 8000 Aarhus, Denmark - Feeding seagulls',licence:PD,link:'https://archive.org/details/aporee_44066_50133'},
 propel:{by:SSE,title:'BOATUndwtr_Submarine prop churning; surf or rushing',licence:CC0,link:'https://archive.org/details/SSE_Library_BOATS'},
 bovbrus:{by:SSE,title:'BOATWash_Excursion boat with water surges on bow',licence:CC0,link:'https://archive.org/details/SSE_Library_BOATS'},
 knirk:{by:SSE,title:'BOATMisc-CREAKS_Boat creaking; moving against dock',licence:CC0,link:'https://archive.org/details/SSE_Library_BOATS'},
 vind:{by:SSE,title:'WIND_Gusty desert wind',licence:CC0,link:'https://archive.org/details/SSE_Library_WIND'},
 krank:{by:SSE,title:'VEHCar_Large car engine tries to start; never does',licence:CC0,link:'https://archive.org/details/SSE_Library_VEHICLES'}
});
// Engines: a loop of whole working cycles at `rpm`.
const engine=(kind,rows)=>B.add(Object.fromEntries(rows.map(([rpm,cycles,...from])=>[kind+'-'+rpm,{file:kind+'-'+rpm+'.mp3',rpm,loop:cycles*120/rpm,from}])));
engine('v8',[[740,60,'240671'],[1080,56,'123685'],[1580,80,'432508'],[2320,60,'240671'],[3400,84,'123685'],[5000,124,'rover']]);
engine('rib',[[740,20,'35499'],[1080,28,'35499'],[1580,40,'35499'],[2320,60,'rover'],[3400,84,'rover'],[5200,132,'637744']]);
// The wooden boat's V8 above idle, built from the pulses of her idle recording.
engine('mahogni',[[1300,32,'432508'],[1900,48,'432508'],[2700,68,'432508'],[3600,90,'432508'],[4800,120,'432508']]);
// The pickup's four-cylinder turbodiesel.
engine('pickup',[[760,40,'425862'],[1250,32,'827860'],[1750,28,'827860'],[2600,48,'827860']]);
engine('six',[[690,16,'831842'],[1030,24,'baudouin'],[1540,40,'450541'],[2150,52,'450541']]);
engine('jet',[[1700,44],[2500,64,'212441'],[3700,92,'212441'],[5400,136,'212441'],[7400,184]]);
// Loops go round unheard; the single sounds are played at the strength they are needed.
const loops=rows=>B.add(Object.fromEntries(rows.map(([name,loop,...from])=>[name,{file:name+'.mp3',loop,from}]))),shots=(from,...names)=>B.add(Object.fromEntries(names.map(name=>[name,{file:name+'.mp3',from}])));
// The gear change: the run-up is the lever at the helm, then creak, push, thud
// and bang. The klonk is the gears sitting down in the box.
B.cite({
 bsb0795:{by:'Joseph Sardin (BigSoundBank)',title:'Large ratchet',licence:CC0,link:'https://bigsoundbank.com/large-ratchet-s0795.html'},
 bsb1512:{by:'Joseph Sardin (BigSoundBank)',title:'Car trunk 1',licence:CC0,link:'https://bigsoundbank.com/car-trunk-1-s1512.html'},
 bsb1539:{by:'Joseph Sardin (BigSoundBank)',title:'Barn lock, unlocking',licence:CC0,link:'https://bigsoundbank.com/barn-lock-unlocking-s1539.html'},
 bsb1540:{by:'Joseph Sardin (BigSoundBank)',title:'Barn lock, locking',licence:CC0,link:'https://bigsoundbank.com/barn-lock-locking-s1540.html'}
});
shots(['bsb0795','bsb1512','bsb1539','bsb1540'],'gearklonk');
// The iron klonk when the box takes hold.
shots(['bsb1512','bsb1539','bsb1540'],'gearbid');
// The wooden boat's idle, under her worked out engines: a real open-header V8.
// It is a car's engine, not a boat's.
loops([['mahogni-tomgang',8,'432508']]);
// Water round propellers and along the hull.
loops([['bobler',4.4,'bobler'],['skruevand',6.5,'propel'],['klukken',13,'637945'],['skrog',8,'371169'],['skrog-fart',7,'bovbrus']]);
// Wind, rig and cloth. Each flap is the body of one recording with the crispness of another.
loops([['vind',14,'vind'],['rig',9,'658387'],['dug',6.5,'dug']]);
shots(['434079','dug'],'dug-1','dug-2','dug-3','dug-4','dug-5','smaeld-1','smaeld-2');
// Wood that works.
shots(['knirk'],'knirk-1','knirk-2');
// Single oar strokes, played in time with the longship's rowers.
shots(['509322'],'aare-1','aare-2','aare-3','aare-4','aare-5','aare-6');
// The rowers grunting together as they pull, one stroke at a time.
shots(['764157'],'takt-1','takt-2','takt-3','takt-4');
shots(['103996'],'stoed-1','stoed-2','stoed-3','stoed-4','stoed-5');
loops([['kaede',6,'199282']]);
// The anchor of every boat.
loops([['anker-ud',4,'199282'],['anker-tov',3,'434079'],['anker-hal',3.2],['anker-haand',3.2],['anker-hal-lille',3.2]]);
shots(['434978'],'anker-plask');shots(['103996'],'anker-bund');shots(['199282','103996'],'anker-laas');
// The ferry's horn, and the storm round her deck.
loops([['horn',2.6,'157284'],['faerge-storm',11,'138014']]);
// Harbour and shore.
loops([['havnerig',12,'360633'],['braending',14,'384360']]);
shots(['maager'],'maage-1','maage-2','maage-3');
shots(['434978'],'plask-1','plask-2','plask-3','plask-4');
shots(['645974'],'boelge-1','boelge-2','boelge-3','boelge-4');
})(globalThis.TackSoundBank);
