# Lydkilder

Alle lydfiler i `assets/sound/` er klippet af optagelser, som må bruges frit. Kun CC0, fri af ophavsret og CC BY er med. Optagelser med ukendt licens, "NonCommercial" eller "Sampling+" er ikke brugt. Hver side er åbnet og læst 25. december 2026 (pickuppens 27. december 2026).

I spillet står ophav med småt under **Indstillinger, Om spillet**. Listen laves af `assets/sound-list.js`, så en ny kilde skal kun skrives der.

Originalerne ligger ikke i git. De er ikke ændret.

## Sådan er de klippet

- **Motorer:** Hvert stempelslag er fundet i optagelsen, og 16-184 hele motorgange er lagt i ring, så ringen ikke har nogen start eller slut. Vind, pumper og andre både mellem motorens egne toner er dæmpet. Resten er en beregnet motor, som spillet også bruger alene, indtil filen er hentet.
- **Ringe af vand og vind:** Slutningen er blandet over i starten, og langsomme bølger i styrken er jævnet, så man ikke hører, at den gentager sig.
- **Enkeltlyde:** Klippet stramt, dyb rumlen fjernet og sat til samme topstyrke.
- Alt er i mono, MP3 48 kbit/s (nogle 40). I alt cirka 1,4 MB. En fil hentes først, når båden har brug for den.

## Motorer

| Fil | Optagelse og sted | Oprindelige omdrejninger | Strakt |
|---|---|---|---|
| `rib-740` | 35499, 29,5-40 s | 737 | 1,00 |
| `v8-740` | lonemonk 240671, 6-45 s | 1570 | 0,47 (cirka halv fart) |
| `rib-1080` | 35499, 8,2-18,6 s | 1330 | 0,81 |
| `v8-1080` | lonemonk 123685, 14-25,6 s | 2080 | 0,52 (cirka halv fart) |
| `v8-1580` | 432508, 19,5-23,6 s | 1400 | 1,13 |
| `mahogni-tomgang` | 432508, 74-82 s: 8 s i ring, uændret klang (kun rumlen under 25 Hz fjernet). En bil-V8 med åbne rør, ikke en båd | ca. 865 | følger omdrejningerne, 0,72-1,3 |
| `mahogni-1300` til `-4800` | tændslag fra 432508, 74-88 s | ca. 865 | slagene er sat tættere; farven er holdt som tomgangens med mere bas og fladtrykte toppe |
| `rib-1580` | 35499, 19,4-24,2 s | 1399 | 1,13 |
| `rib-2320` | Rover V8, 10-12,2 s | 2769 | 0,84 |
| `v8-2320` | lonemonk 240671, 6-45 s | 1570 | 1,47, stempelslagene er rykket |
| `rib-3400` | Rover V8, 11,4-13,5 s | 3000 | 1,13 |
| `v8-3400` | lonemonk 123685, 14-25,6 s | 2080 | 1,65, stempelslagene er rykket |
| `v8-5000` | Rover V8, 10-12,2 s | 2769 | 1,81, stempelslagene er rykket |
| `rib-5200` | 637744, 69-79 s | 5924 | 0,88 |
| `six-690` | 831842, 10-40 s | 484 | stempelslagene er rykket tættere, tonen er ikke ændret |
| `six-1030` | Baudouin, 82-87 s | 1354 | 0,76 |
| `six-1540`, `six-2150` | 450541, 10-30 s | 1862 | 0,83 og 1,15 |
| `jet-2500`, `jet-5400` | 212441, 6,2-11 s | 3916 | stempelslagene er rykket |
| `jet-3700` | 212441, 6,2-11 s | 3916 | 0,94 |
| `jet-1700`, `jet-7400`, `four-*` | ingen, beregnet | - | - |

Den kraftigste strækning er cirka halv fart (`v8-740` og `v8-1080`). `v8-*` er kun klippet af rigtige V8-motorer (lonemonk, 432508 og Rover V8). Mahogni har én rigtig V8 nederst hele vejen op: `mahogni-tomgang`, og derover `mahogni-1300`, `-1900`, `-2700`, `-3600` og `-4800`, som er bygget af de enkelte tændslag fra samme optagelse (432508, 74-88 s), sat tættere, med mere bas og fladtrykte toppe jo højere omdrejninger (en bil, ikke en båd). Ovenpå regnes hendes to motorer ud (`riva` i `engine-loops.js`): en V8 i tomgang og en V12 over cirka 1500 omdrejninger. To af lonemonks optagelser spilles i tomgang og lav fart med cirka halv fart, så de bliver dybe. Omdrejningerne i optagelserne er målt, ikke oplyst af optageren.

## Pickuppen

Firecylindret turbodiesel. Hele motorgange lagt i ring ved fire omdrejningstal; spillet blander de to nærmeste og lader belastningen og vandet om udstødningen bestemme klangen.

| Fil | Optagelse og sted | Oprindelige omdrejninger | Strakt |
|---|---|---|---|
| `pickup-760` | 425862 (VW Golf II 1,6 diesel), 4-23 s | 826 | 0,92, og det dybeste (under ca. 34 Hz) er dæmpet |
| `pickup-1250` | 827860 (BlueHDi), 15,8-20,4 s | 1219 | 1,03 |
| `pickup-1750` | 827860, 30,9-33,6 s | 1728 | 1,01 |
| `pickup-2600` | 827860, samme sted | 1728 | stempelslagene er rykket tættere |

## Vand, vind, sejl og havn

| Fil | Optagelse | Sted i optagelsen | Bruges til |
|---|---|---|---|
| `bobler` | Water bubbles chortling | 16,4 s | udstødning under vand |
| `skruevand` | Submarine prop churning | 29,6 s | vandet om en propel |
| `klukken` | 637945 | 40 s | båden ligger stille, vand under kajen |
| `skrog` | 371169 | 11 s | vand langs skroget ved lav fart |
| `skrog-fart` | Excursion boat with water surges on bow | 14,2 s | brus ved høj fart |
| `boelge-1` til `-4` | 645974 | 2,8, 13,3, 43,9 og 67,2 s | bølgeslag mod skroget |
| `plask-1` til `-4` | 434978 | 0, 1,0, 11,6 og 3,3 s | kæntring, anker, propel ned i vandet |
| `vind` | Gusty desert wind | 3,2 s | vind |
| `rig` | 658387 | 145 s | vind i stag og vanter |
| `dug` | Akti Miaouli, Chania | 42,6 s | dug, der blafrer |
| `dug-1` til `-5`, `smaeld-1`, `-2` | 434079 lagt sammen med Chania | 82-110 s og 42-56 s | ét slag i sejlet, ét smæld |
| `havnerig` | 360633 | 35 s | master i en havn |
| `braending` | 384360 | 20 s | bølger mod land |
| `maage-1` til `-3` | Feeding seagulls, Aarhus | 63, 65,9 og 69,5 s | måger |

Lydene i `dug-1` til `smaeld-2` er klippet mellem de slag, hvor wiren rammer flagstangen i 434079. Wiren er ikke med.

## Grej, stød og færge

| Fil | Optagelse | Sted i optagelsen | Bruges til |
|---|---|---|---|
| `kaede` | 199282 | 12 s | ankerkæden, så hurtigt som den ses løbe |
| `anker-ud` | 199282 og beregnede stød | fire sekunder af kæden, spillet langsommere | kæden over rullen, på alle både |
| `anker-tov` | beregnet, oven på en svag bid af 434079 | tre sekunder | tovet gennem klyset |
| `anker-hal` | beregnet elspil med palklik | 3,2 sekunder | spillet, på de tunge ankre |
| `anker-hal-lille` | beregnet lille elspil med palklik | 3,2 sekunder | det lille spil på RIB 600 og Mahogni |
| `anker-haand` | beregnede træk i vådt tov | 3,2 sekunder | hal ind med hænderne, på de lette ankre |
| `anker-plask` | 434978 og et beregnet dybt slag | 11,6 s | ankeret rammer vandet |
| `anker-bund` | 103996 og et beregnet dybt slag | 0,1 s | ankeret rammer bunden |
| `anker-laas` | 199282, 103996 og beregnet klang | enkelte slag | ankeret låser i stævnen |
| `stoed-1` til `-5` | 103996 | 0,1, 4,5, 9,0, 13,2 og 17,9 s | stød mod kaj og andre både |
| `knirk-1`, `-2` | Boat creaking; moving against dock | 4,1 og 6,0 s | fendere mod kajen, og et skøde, der får træk på, og langskibets skrog og årer |
| `aare-1` til `-6` | Kayaking in rough weather (509322) | enkelte åretag fra 26,5, 24,8, 90,9, 78,3, 6,8 og 40,9 s | langskibets årer: fire tag ved hvert åretag, i takt med roerne |
| `takt-1` til `-4` | Crowd Grunting, Exerting, Metered, Rowing (764157) | fire af optagelsens otte tag, fra 2,91, 4,33, 7,05 og 9,75 s i freesounds forhåndslytning (1 s hver) | langskibets roere, der stønner i takt: ved hvert tag i høj takt, en gang imellem i lav. Ejeren valgte det 27. december 2026 |
| `horn` | 157284 | 2,2 s | færgens horn på T |
| `faerge-storm` | 138014 | 20 s | blæst og sø om færgens dæk |

De syv `anker-*` filer findes i tre udgaver (B1, B2, B3) uden for repoet, i `TACK-referencer/anker/varianter/`. Spillet har B1; skift ved at kopiere de syv filer. B2 bygger på optagelserne fra c554d27, så deres kreditering skal ind igen.

`horn` er gjort kraftigere i overtonerne, så det kan høres på en telefon. En hylende tone ved 985 Hz er fjernet fra 138014.

## Ophav og licens

CC BY kræver, at ophavsmanden nævnes. Det sker her og i spillet.

| Ophavsmand | Titel | Licens |
|---|---|---|
| Soundholder | [Volkswagen Golf II 1.6 Diesel Engine Start Idle Stop Mono](https://freesound.org/people/Soundholder/sounds/425862/), i spillet kaldt "Diesel car engine start, idle and stop" | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Mihacappy | [bluehdi_rev_hold](https://freesound.org/people/Mihacappy/sounds/827860/), i spillet kaldt "Diesel engine rev and hold" | CC0 1.0 |
| Bansemer | [Diesel motor on Fishing Boat](https://freesound.org/people/Bansemer/sounds/35499/) | CC0 1.0 |
| holderall | [Open header V8 cars idling and revving](https://freesound.org/people/holderall/sounds/432508/) | CC0 1.0 |
| kyles | [outboard motor boat onboard high speed](https://freesound.org/people/kyles/sounds/637744/) | CC0 1.0 |
| kyles | [boat Amazon ferry 2-deck diesel barge onboard loud3 engine](https://freesound.org/people/kyles/sounds/450541/) | CC0 1.0 |
| kyles | [water lake waves light gentle lap at boats on beach](https://freesound.org/people/kyles/sounds/637945/) | CC0 1.0 |
| wjauch | [Jetski](https://freesound.org/people/wjauch/sounds/212441/) | CC0 1.0 |
| felix.blume | [Water Splash](https://freesound.org/people/felix.blume/sounds/434978/) | CC0 1.0 |
| felix.blume | [Flag flapping in the wind, cable knocking on the mast (close recording)](https://freesound.org/people/felix.blume/sounds/434079/) | CC0 1.0 |
| borralbi | [Sailboat, mic at the side of the boat](https://freesound.org/people/borralbi/sounds/371169/) | CC0 1.0 |
| Pfannkuchn | [Stronger wind at a marina, rattling at masts and rigging of the yachts](https://freesound.org/people/Pfannkuchn/sounds/360633/) | CC0 1.0 |
| Ali_6868 | [Waves Crashing Against Wall/Break Water 2](https://freesound.org/people/Ali_6868/sounds/384360/) | CC0 1.0 |
| qubodup | [Big Metal Chain](https://freesound.org/people/qubodup/sounds/199282/) | CC0 1.0 |
| RutgerMuller | [Jumping on Wooden Plate in Hall](https://freesound.org/people/RutgerMuller/sounds/103996/) | CC0 1.0 |
| AugustSandberg | [Kayaking in rough weather](https://freesound.org/people/AugustSandberg/sounds/509322/) | CC0 1.0 |
| ShangusBurger | [CRWDBatl_Crowd Grunting, Exerting, Metered, Rowing](https://freesound.org/people/ShangusBurger/sounds/764157/) | CC0 1.0 |
| lonemonk | [Chrysler Start and Idle (Exhaust perspective)](https://freesound.org/people/lonemonk/sounds/240671/), i spillet kaldt "V8 start and idle (exhaust)" | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| lonemonk | [Chev 350 rev and idle](https://freesound.org/people/lonemonk/sounds/123685/), i spillet kaldt "V8 rev and idle" | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| kevp888 (Kevin Luce) | [250801_194635_PH_Ferry_boat_engine_and_exhaust_system](https://freesound.org/people/kevp888/sounds/831842/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| kevp888 (Kevin Luce) | [221101_2229v2_FR_WindyMarina](https://freesound.org/people/kevp888/sounds/658387/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| iainmccurdy | [Sailing Ambience - Low Wind](https://freesound.org/people/iainmccurdy/sounds/645974/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| inchadney | [ships horn](https://freesound.org/people/inchadney/sounds/157284/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Kyster | [On the ferry 2011-12-03](https://freesound.org/people/Kyster/sounds/138014/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Carlo Patrao | [Rockaway, Queens, NY, USA - Baudouin 6M26.3 engine, NYC Ferry](https://archive.org/details/aporee_46313_52612) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Collard | [Rover-v8-rr79](https://commons.wikimedia.org/wiki/File:Rover-v8-rr79.ogg) | fri af ophavsret |
| stephan | [Water bubbles chortling](https://commons.wikimedia.org/wiki/File:Water_bubbles_chortling.ogg) | fri af ophavsret |
| maciej janasik | [Akti Miaouli, Chania - flaping in the wind](https://archive.org/details/aporee_38243_43735) | fri af ophavsret |
| mbrein | [Hack Kampmanns Pl. 1, 8000 Aarhus, Denmark - Feeding seagulls](https://archive.org/details/aporee_44066_50133) | fri af ophavsret |
| Sunset Editorial | [SSE Library, både](https://archive.org/details/SSE_Library_BOATS): Submarine prop churning, Excursion boat with water surges on bow, Boat creaking | CC0 1.0 |
| Sunset Editorial | [SSE Library, køretøjer](https://archive.org/details/SSE_Library_VEHICLES): Large car engine tries to start; never does | CC0 1.0 |
| Sunset Editorial | [SSE Library, vind](https://archive.org/details/SSE_Library_WIND): Gusty desert wind | CC0 1.0 |

## Optagelser, der er lyttet igennem med måling, men ikke brugt

- 252670, AugustSandberg, "Sailboat sailing interior 2", CC0: optaget inde i kahytten. Spillet bliver altid hørt udefra eller fra dækket.
- 544119, bruno.auzet, "atlantic storm", CC0: stormen om færgen er taget fra 138014 i stedet, som er optaget på en færge.

## Nøglen: starter og stop

Selve startermotoren er `key-krank.mp3`: SSE, Large car engine tries to start, 0,5-1,9 s, højpas 28 Hz, lavpas 1100 Hz to gange og +7 dB bas, så den ikke hviner. Den afspilles hurtigere eller langsommere efter motorens størrelse. Kompressionsslag, tænding, greb og sidste host klippes i browseren ud af bådens egen tomgangssløjfe (`engine-start-audio.js`), så starten har samme klang som motoren.

## Gearklonk

Der er ikke fundet en fri optagelse af et bådgear, så de to filer er lavet af optagelser af Joseph Sardin fra BigSoundBank, alle CC0, og de er lavpasfiltreret, så der ingen lys metalklang er. `gearklonk` lyder, når grebet flyttes: et kort skrab (en [stor skralde](https://bigsoundbank.com/large-ratchet-s0795.html)) med et svagere lag af knirk og dunk ([bagagerumslåget](https://bigsoundbank.com/car-trunk-1-s1512.html), [stallås, der låses op](https://bigsoundbank.com/barn-lock-unlocking-s1539.html) og [låses](https://bigsoundbank.com/barn-lock-locking-s1540.html)). `gearbid` er ét dybt, dæmpet bump (mest bunden af bagagerumslåget, med et beregnet dumpt tryk under) med endnu et slag af bagagerumslåget lagt ovenpå (ejerens valg G2, 30. dec). Det udløses i samme opdatering som bådens ryk og er lige så hårdt som rykket. Turbåden og Racer 32 får et mindre ryk, når skruen kobler ind, og bumpet følger det. Går gearet i neutral, lyder der intet bump.

Optagelserne hedder hos BigSoundBank "Large ratchet", "Car trunk 1", "Barn lock, unlocking" og "Barn lock, locking".

## Lyde, spillet selv beregner

Jeg har søgt på nettet efter en fri optagelse af foil, wire og bovpropel uden at finde en, der passer. Disse er derfor beregnet:

- foilens susen, når båden flyver
- vindens sang i en wire, hvor tonen følger vindens fart
- fald og sjækler mod masten (tonerne er målt i en optagelse fra en havn)
- spil og skralleblok
- bovpropel, gearkasse og bovport
- jetskiens skovl over strålen og Mahogniens knitren, når gassen slippes
- små dieselmotorer i sejlbådene
- propel, der slår i overfladen
- kompressorhylet på Racerkat 40: to svage toner, gearet til krumtappen, så de stiger med omdrejningerne (engine-voice.js). Selve motorerne er V8-klippene ovenfor; ingen nye lydfiler
- starteren, tændingerne og det sidste host, når nøglen drejes (engine-start-audio.js, efter samme tidslinje som rystelsen)
