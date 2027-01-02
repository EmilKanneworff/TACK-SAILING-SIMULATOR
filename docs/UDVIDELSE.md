# Udvid TACK: både, kort og huse

Ret i denne guide, når noget ændrer sig. Skriv ikke bare til i bunden: erstat det forældede.
Linjetal er fra 30. dec. 2026 og flytter sig; søg på navnet.

Målet: hver ny båd, hvert kort og hvert hus skal være hurtigere end det forrige.

## Fælles kode, ikke særkode

Forskelle styres af bådens data (mål, vægt, skrog, motor, sejl), aldrig af "hvis båden hedder X".
Skriv felter som `propulsion`, `hullOffsets`, `tunnel`, `drawnBy`, `jet`, `shafts`, `sailboard`, `cloth`.
Kræver noget en undtagelse, så skriv hvorfor ved linjen. Rører du en særregel, så flyt den til data,
hvis det er småt og sikkert. Større ombygning kræver ejerens ja.

| Emne | Her bor det (assets/) |
| --- | --- |
| Vand, hækbølge | `hull-water.js`, `fast-water.js`, `foam-map.js`, `v-wake.js`, `simulation/boat-water.js`, `simulation/wakes.js`, `simulation/prop-wash.js` |
| Sprøjt, udstødning | `crest-spray.js`, `fast-water.js`, `exhaust-spray.js` |
| Nat: lanterner, fyr, sømærker, kajlamper | `night-lights.js` (`lanterns` følger bådens `length`, `deckY`, `mastTop`, `kind`, `sailboard`, `oars`; nye både lyser af sig selv), fyrenes karakter i `night-lights-data.js` (`scripts/extract-night-lights.cjs`, OpenStreetMap). Vejret `night` 0–1 er fælles for alle |
| Styring | `held-helm.js`, `simulation/physics.js`, `simulation/powerboat.js` (`rudderGrip`, `lockOf`) |
| Lyd | `sea-audio.js`, `hull-audio.js`, `sail-audio.js`, `outboard-audio.js`, `engine-voice.js` |
| Kapsejladsregler (vigepligt, zone, start, straf) | `race-rules.js`, beskrevet i `docs/KAPSEJLADSREGLER.md` |
| Former til både | `craft-kit.js` (bløde kasser, loft, bøjede rør, `sweep`: bjælke der bliver smallere langs en kurve) |
| Kollision | `simulation/contact.js` (`hullWall`, `tunnel`), `collisions.js` |
| Bådens udstyr og kort | `simulation/boat-cards.js`, `simulation/gear.js` |
| Kikkert med pejling (tast Ø) | `binoculars.js`: øje og nærklip kommer af bådens `length` og `deckY`; nye både får den af sig selv |

En sejlbåd med bom har `boomPush` (N, det hendes folk kan skubbe bommen med, når spilleren holder 4 eller 6): giv det på hvert nyt sejlfartøj med bom, ellers kan hun ikke bakkes ud af vindøjet. `tests/boom-push.test.js` fejler uden. En jolle (`kind: dinghy`) holdes desuden flad af gasten, så længe tasten holdes; det følger af data og skal ikke skrives pr. båd.
`sailable(c)` (kind `dinghy`/`keelboat`) giver Styring og Sejl af sig selv; motor giver også Kraft (`TUNABLE`).
En motorbåd får gear-ryk, røg, start- og gearlyd automatisk: tjek kun hendes tal.
En båd med påhængsmotor (eller drev) har `engine:{hp,kg,x,y}` på sit kort: Motorkraft bestemmer så motorens vægt
(`engined` i boats.js, højst 20 % af bådens vægt ekstra, eller `carries` på kortet; tegnes højst som 600 hk). Modellen kalder `TackCraftKit.sizeEngine` i `update`, så den
også ses (`head`, `leg`, `badge`, `propeller`).
Kølvandet regnes ud af bådens mål (`SailingBoatCards.water` i `simulation/boat-cards.js`, #248): vandlinje, bredde, `draft`, vægt og skrogform.
Ingen båd har håndsatte kølvandstal; `tests/water-by-numbers.test.js` fejler, hvis et kort får `wake` eller mangler `draft`.
Vil en båd noget særligt med vandet, bruges felter som `wakeBallast`, `sternTrim` og `surfSide` (surfbølge: højde i `boat-cards.js`, højden i `wakes.js`, grøn flade og hvid kam i `hull-water.js`).
De hvide arme ved planende fart og sprøjtet langs dem styres af `rails` i udseenderne i `fast-water.js` (`trace`, `lace`, `core`, `crests`, `spread`, `wide`, `spray`; `rails:null` slår dem fra). Nye planende både får dem af sig selv.
Sejlbådes glatte stribe lægges af `slickAstern` i `foam-map.js` og vises i vandshaderen (`slick`), kun i svag vind og ikke på Lav.
Vandet bag planende motorbåde (hulrum ved hækken, pukkel længere bagude jo hurtigere, to vægge i et V hvis vinkel følger farten (`RIDGE_V`), i sving en høj ydervæg; på Lav udelades de fine skumstriber) bor i `ridgeOf`/`ridgeShape` og `ridgeLook` (hvidt skum, glat stribe, grøn indervæg) i `hull-water.js`, sprøjtet i `ridgeSpray` i `fast-water.js`. Alt kommer af bredde, fart, planing og sporet; en ny motorbåd får det uden egne tal (katamaraner, foilere og motorbåde over 10 m har intet). Kun tegningen, ikke fysikken. Test: `tests/wake-ridge.test.js`.

Færgerne på ruterne (`ferry-traffic.js`) har kølvand efter uret, ens i alle vinduer: `TackFerryLines.wakes` lægger
deres vej ind i `wakes.js` (gynger spillerens båd uden for vandnettet, `BoatWater.ships`), og `drawn` giver skumsporet
(`writeFoamRibbon`) og V-armene (`v-wake.js`). Et skib (`shipHull`, stort) får længere levende bølger (`SHIP_LIFE`).
Ny rute eller nyt færgeskrog får alt af sig selv. Test: `tests/ferry-wake.test.js`.

Andre både mærker hækbølgen af sig selv: spillerens båd i vandnettet (`boat-water.js`), både uden net (computerbåde, gæster hos værten) gennem `wakes.js`. Den, der stepper flere både, kalder `wakes.record(både, tid)` og giver `wakes` til `stepFleetBoat`.

Figurer, alle både kan bruge, ligger i `craft-kit.js`: `soft`, `plank`, `cap`, `frame`, `loft`, `pipe`, `dRing`, `valve`
og `pad` (rund hynde eller sokkel med kantsnor, billigere end `soft`). Billigere trekanter: `soft({seg:3})`,
`pipe({steps,caps:false})`, flade småting som `kit.box`, og færre ringe på pontoner, hvor de løber lige (`thin` i `rib-model.js`).
Store slugere, man let overser: løse tovender i `deck-life.js` (brug 3 sider) og et skrog delt jævnt på tværs (færre trin, tættest ved kanten).
Sidst i `craft-kit.js` ligger også `deckHatch` (dæksluge; `hatch` er skiffens runde inspektionslem), `winch` og `raceCrew(scene,person,{seated})`: hjelm, redningsvest,
handsker og støvler til kapsejlere, ca. 2.300 trekanter pr. mand mod 5.400. Kald den lige efter `scene.buildSailor()`.
Til både med forrude findes `wiper(kit,akse,bladEnde1,bladEnde2,farve)`: en vinduesvisker, der ligger på glasset.

Drejer en motorbåd for stift, så skru på kortet/konfigurationen i den rækkefølge: `rudderArea` (mest virkning,
men kræng følger med), `hand` (udslag ved fart), finner (`daggerArea`) og `yawHold`, og `heldHelm` (hvor hurtigt
en holdt tast lægger roret over). Mål med en halv omgang som i `tests/motor-turning.test.js`.
Motorkraft over 1 (`powerboat.js`, gælder alle motorbåde uden egne tal): bak får højst dobbelt kraft (`asternPower`), `level` holder et enkeltskrog oprejst ved ligeud og højst 35° i hårdt sving, og gashåndtaget kommer hurtigere igen efter et stejlt udspring. Katamaraner (`hullOffsets`) er undtaget fra de to sidste. `tests/motor-power-x10.test.js` kører bak på alle motorbåde.
Enkelt fast skrue: `propulsion.walkAstern` (prop walk i bak; over nul til bagbord, under til styrbord, som i `gear.js`).
Båd med tanke: `ballast.hold` gør hende træg i svinget, når de er fulde (`powerboat.js`).

## Havneøvelser

Øvelserne er data i `assets/harbour-drills.js` (`DRILLS`: start, mål, stjerner) ved en kajstrækning (`QUAY`).
En båd er med, når den har udstyret `berth` og enten er motorbåd eller har `engine` (`eligible`): en ny båd
kommer med af sig selv, og `tests/harbour-drills-game.test.js` prøver alle.

## Skader og havari

Reglerne står i `assets/simulation/damage.js`, det man ser og hører i `assets/damage-view.js`.
Et nyt fartøj får klasse ud fra sit kort (`classOf`): `type` helicopter/seaplane, `rider` eller lille `jet` (jetski),
huden `tube` (gummibåd/RIB), vægt over 15 t (stor), motorbåd, ellers sejlbåd. Trinnene 1-3 vælges af lukkehastigheden
mod det ramte (`TARGET`), fender/dæk (`soft`) og vægten. Grænserne står pr. klasse i `CLASSES`, og alle klasser tager skade.
`jumpAt` er det trin, hvor folkene springer fra borde. Ild kun med motor og brændstof, i trin 3 og ikke i vand.
Både meldes gennem `state.touch`; fly gennem deres egne `crashed` og `broken`. Skriv aldrig et fartøjs navn i de to filer.
"Reparér båd?" (`assets/repair-prompt.js`, tasten J, kun mens spørgsmålet står) kommer 5,5 s efter, at hun er ude af spil (`jumpAt`) eller styrtet.
`refloat` i `damage.js` finder vandet ud fra kortets `draft`, `daggerDepth`, `rudderDepth` og `foilDrop`: en ny båd får det selv.

## Sådan tilføjer du en båd

Vælg forælder først (mest genbrug). Tjek opgavens mål mod klasse- eller producentdata. Mærkebåde får eget navn.
Læs forælderens PR (`gh pr view N --json files`) og gå listen igennem.

**Hendes egne filer**
1. `assets/simulation/<båd>.js`: kun hvis fysikken er ny.
2. `assets/<båd>-model.js`: saml faste dele i få meshes (loft ca. 45.000 trekanter og 36 tegnekald).
   Tegnekald spares med `TackCraftKit.join` (flader med samme materiale) og masteled med fast andel i radius (tegnes i ét kald).
   Færdige småting i `TackCraftKit`: `cleat` (skødeklampe), `hornCleat` (fortøjningsklampe), `hatch` (rund inspektionsluge), `block`,
   `sheetWinch` (skødespil med håndtag), `eye` (pullert-øje), `lifebuoy`, `discs` (ure, højttalere), `seat` (formet stol), `skin` (glat skrogskind) og `curve` (rund linje gennem punkter).
   Laver du en ny småting, som to både kan bruge, så læg den i `craft-kit.js` med det samme, ikke øverst i en modelfil.
   Nye småting lægges i bådens samlede `kit`/`metal`, så koster de ingen tegnekald.
   Sidst i filen melder hun sig selv: `Object.assign(global.TackBoatViews??={},{<id>:global.Tack<Navn>});`.
   Derfra tegner spillet motorbåden og hendes beslag (`fittings`); en båd, der låner en anden model, meldes samme sted.
3. `assets/<båd>-helm.js`: kun motorbåde med egen førerplads.
4. `assets/model-<båd>.webp`: billede til bådvalget, optaget fra spillet.
5. `tests/<båd>.test.js`.

**Skal altid med**
6. `assets/simulation/boats.js`: `make(...)` (ca. :466), `require` øverst (:119) og listen efter :500.
7. `assets/simulation/boat-cards.js:27` (`CARDS`): `draft` (påkrævet), udstyr, anker, fendere, `near`, `hull`, `rig`, `upright`, evt. `startSheet`, og
   for gear-ryk `kick` (uden den får hun standardrykket), og for motorbåde `shake`, `nod`, `camera` og `guests`
   (se punkt 11-13). Aldrig `wake`.
   Brug kortet frem for egne linjer i lyd-, vand- og ror-filerne: 12 Metre og Hobie 16 klarede sig med 2 og 1 navneregler.
8. `assets/simulation/boat-modules.js:7` (hvis der er en ny simulationsfil).
9. `index.html`: script-tags (simulation før `boats.js` :966, model og helm ved :1632 og :1643) og knap i `#boatPicker` (:828).

**Motorbåd desuden**
10. `assets/outboard-audio.js:12` `VOICES`, `assets/propeller-audio.js:25` `KINDS`. En båd i `VOICES` høres også
    hos andre spillere. Skyderne for Kraft og Styring får alle motorbåde og sejlbåde med motor af sig selv.
11. Rystelse: `shake` og `nod` på kortet (samme form som `LOOK` og `NOD` i `assets/engine-shake.js`). Rør ikke filen.
12. Kamera: `camera` på kortet (samme form som `VIEWS` i `assets/craft-camera.js`). Rør ikke filen.
    `assets/helm-view.js:11` `HULLS` og `:29` `HELMS` skal stadig rettes i filen.
13. Gæstepladser: `guests` på kortet, `{max, seats:[[x,y,z,face,floor],...], dog:[x,y,z]}` (se `seat()` i
    `assets/simulation/guests.js`). Rør ikke filen. Sportsfiskeren er eksemplet (ændring 2, 31. dec).

**Sejlbåd desuden**
14. `assets/helm-view.js` `HULLS`, `assets/live-rooms.js:247` (hvilke sejlfelter flere spillere må sende),
    og søg efter forælderens navn i `sail-cloth.js`, `gear-view.js`, `trim-guide.js`, `crew-motion.js`.

Tell tails kommer af sig selv på alt, der sejler (`kind` ikke `motor`, eller `sailboard`): tilstanden og ordet ved skødet
ligger i `assets/tell-tales.js`, nærbilledet i `assets/tell-tale-view.js`. Tegningen læser `jibArea`, `squareSail` og `rigidWing`;
højdernes vinkel kommer af sejlets `sections`, ellers af `sailLuff`, `boomY` og `jibTackY`. `tests/tell-tales.test.js` kører alle sejlbåde.

**Test og papir**
15. `tests/contact.test.js:10` `TOP` (topfart; uden den køres hun med 25 knob).
16. Nyt felt på kortet: `KEYS` i `tests/boat-cards.test.js:7`.
17. Lyde: `docs/LYDKILDER.md`. Billeder og data: `ASSETS.md`. README ved behov.

`node.js`, `live-worker.js` og `scripts/stresstest.cjs` læser listerne selv. Testfiler findes automatisk
(`scripts/run-tests.cjs`): skriv dem aldrig i `package.json`.
Flere spillere: en ny båd virker først dér, når ejeren har udgivet serveren på Render.

Tjek til sidst: find alle steder forælderen står: `grep -rnw <forælder> assets index.html tests`.

## Vending

- Faserne (`klar`, `drejer`, `slip`, `hal`, `saet`) læses ét sted, `assets/simulation/tack-phase.js`, ud fra ror, kurs og vind. Den styrer intet. Besætning, tekst, lyd og dug spørger den.
- Spil er bådens data: `winchX` (agterste først) og `jibWinch` (det spil, forsejlsskødet, håndtaget og manden deler). Brug `SailingBoats.jibWinch(model,side)`.
- Det slappe skøde i en vending gælder tegnet dug (`drawnCloth`) med `winchX`. Dug, der skubber båden (`cloth`), må ikke røres for udseendets skyld.
- Synligt tov på spil: bådens data `sheetGear` (`length` = skødets længde i m, `fall` = vejen fra spillet over karmen til dørken som `[ud fra midten, højde]`, `jib`/`main` = `[bund, plet]`). `SheetGear` i `sail-view.js` tegner omgange, fald og ende ud fra bådens egne liner; tromlens højde står på spillet (`scene.winches[i].drum = {y, top}`). Skjult på Lav og langt væk, hvor de glatte liner tegnes. Båden må have `scene.jibSheets`, `scene.mainSheet` og et hul i cockpittet (`cockpit.floorY`).

## Lektioner

En lektion er data i `assets/lessons.js`: en liste af trin med tekst, hvad der peges på (`point`), og hvad der
afslutter trinnet (`until`). Skriv aldrig et bådnavn i en lektion. Kan en båd ikke et trin, får trinnet et
`needs`, og `lessonGame().can` svarer ud fra bådens data. Kan den ikke hele lektionen, får lektionen `needs`
og `without` (beskeden). Et trin med `meet` sender en øvebåd på kollisionskurs (`TackRivalView.meet`): `angle` er
spillerens kurs mod vinden, `other` øvebådens, og `pace` hendes andel af spillerens fart. `sea.balanced` lader
mandskabet flytte sig selv, og `sea.trimmed` sætter sejlet til vinden fra start. `tests/lessons-game.test.js` sejler lektionen på alle
sejlbåde; en ny sejlbåd skrives på listen dér (en test fejler, hvis den mangler). En sejlbræt har intet
`#sheetControl`: dens trim står på håndtaget i bjælken.

## Sådan tilføjer du et kort

Forbillede: Nivå Bugt til Helsingør (PR #232, 17 filer).
1. Byg data med et script som `scripts/build-oeresund.cjs` (GeoDanmark, dybdemodel, OpenStreetMap) til `assets/<id>-data.js`
   med `chart`, `depth`, `cover`, `towns`, `relief`, `world`, `starts`, `names`. Rådata holdes uden for repoet.
2. Skriv kortet i `LIST` i `assets/regions.js`. `assets/region-apply.js` sætter data ind, så andre filer ikke skal kende kortet.
3. Kildetekst i `regions.js`, `ASSETS.md` og README.
4. Test som `tests/region-oeresund.test.js`. Det første kort skal have samme terræn, havne og moler bagefter.

Kendte huller i mønstret: start på land og bil findes kun på første kort, og kildeteksten i `regions.js`
er skrevet til Øresund alene. Gør den til et felt i kortets data, før kort nummer tre.

Kystens udseende: `scripts/bake-coast.cjs`; skov og marker: `scripts/extract-land-cover.cjs`; havne: `scripts/extract-harbours.cjs`.

## Sådan får en havn bådebroer

Træbroer og flydebroer er data: en række `[id, 0, punkter, bredde, lukket, flyder, fra kortet]` i havnens `docks`
i `assets/sea-chart.js`. Tegning, kontakt, fortøjning, gå i land og kystdele læser samme række.

- Hent `man_made=pier` for hele kortet fra Overpass (`out body geom`) og kør
  `node scripts/extract-jetties.cjs broer.json`. Den tilføjer de broer, havneudtrækkene ikke nåede, markerer dem med
  `floating=yes` som flydebroer, og skriver hvad den udelod og hvorfor (båd, hus, mole, færgevej, land).
- Kør den efter de andre udtræk. To kørsler giver samme fil.
- Kig på dem oven på et lodfoto, før de beholdes. Fotos kommer aldrig i repoet.
- Test: `tests/jetties.test.js`.

## Sådan får en havn kystdele

En havn i fuld størrelse (`scale` 1) får dem selv ud fra sine data, på alle grafikniveauer undtagen Lav:

- Stenmoler (`docks` med sten) får sten på skråningen med tang i vandkanten, skum og enkelte måger.
- Træbroer (`docks` uden sten, mindst 15 m) får stige og redningskrans yderst, klamper langs siderne og et skilt ved land.
- Fortøjede både ved broer og pæle (`piles`) får liner (kun High og Ultra).
- Stenskråninger langs kysten skrives som linjer i spilmeter: `BANKS` i `assets/simulation/contact.js`, eller `banks` på
  havnen i kortets data: `[{grass:true,line:[[x,y],...]}]`. `grass` giver strandgræs bagved. Båden mærker dem.

Delene holder sig selv fra land, fra moler tegnet som et lukket dæk og fra hinanden: ingen sten på kajer, ingen stige
uden frit vand. Ser en havn alligevel forkert ud, så sæt `shoreParts:false` på havnen i kortets data.

Koden: `TackShoreParts` nederst i `assets/harbour-close.js`. Læg nye småting i `layout` og tegn dem som en af de
fem samlede meshes. Test: `tests/shore-parts.test.js`.

Det, som kun ét sted har, står som data i `SHORE` i `assets/harbour-close.js`
(eller `port.shore`): `boats`, `lots` (bart sand med tømmer), `beaches`
(to punkter: ral, tang, joller, skure, flag) og `promenades` (to punkter: pæle
og gule pullerter). Strand og promenade finder selv vandkanten.

Ringe og numre males kun på kajer: aldrig på en mole (stendæk) og aldrig nede i
jorden (tests/quay-marks.test.js).

## Landingspladser til helikopter (`helipads.js`)

En ny ø får selv en plads, når den ikke er fastland og har en landsby inden for sit omrids
(`IslandTowns` eller et `town`-mærke i `LANDMARKS`). Ligger to landsbyer mere end 700 m fra hinanden, får den to.
Pladserne bages: kør `node scripts/bake-helipads.cjs` efter en ny ø eller ændringer i land, huse, veje eller træer, og læg
`assets/helipad-data.js` med i git. Testen fejler, hvis filen og scriptet ikke passer sammen. Spillet læser kun filen.
Ingen koordinater skrives ind: den nærmeste flade mark uden huse, træer, hegn, veje og vand findes
(15 m fri, hældning under 4°; et lille, bakket ø må bruge 5°, og kan marken ikke findes flad for fysikken, gælder det tegnede land).
`TackHelipads.list()` giver `{id, island, x, y, z, ground, radius, heading}`; `z` er det tegnede land, `ground` er `heightAt`.
Nye slags ting på land, man kan ramme, skal meldes i `obstacles()` i scriptet, ellers kan pladsen havne oven i dem.
`tests/helipads.test.js` har listen over øer: tilføj den nye dér. Kun det sydfynske kort har pladser.

## Sådan får et område veje

`assets/roads.js` lægger alle byers veje, fortov, kantsten og parkeringspladser i husenes mesh
(intet ekstra tegnekald). Data kommer fra GeoDanmark: vejmidte (hvor, og om der er sti langs vejen),
vejkant (bredden) og parkering. Ingen særregler pr. vej eller by.

1. En ny by på første kort: den skal stå i `VILLAGES`/`AREAS` i `extract-island-towns.cjs` eller
   `extract-outer-map.cjs`. Så: `node scripts/bake-roads.cjs fetch <mappe> <nøglefil>` og
   `node scripts/bake-roads.cjs faaborg <mappe>`.
2. Et nyt kort: hent GeoPackage-ark, der dækker det (CRS84), og føj kortets navn til `bake-roads.cjs`;
   filen skal hedde `assets/<id>-roads.js` (`regions.js` henter den selv). Byer uden bagte veje får de
   gamle fra bydata.
3. Ark og nøgle holdes uden for repoet. Test: `node --test tests/landscape-roads.test.js`
   (på jorden, ingen NaN, trekanter under grænsen, også på Lav).

Kendt hul: langs Svendborgvej er afstandene trykket sammen til en fjerdedel, mens huse har fuld
størrelse; der bliver veje smalle ved husene, og nogle forsvinder ind under dem.

## Sådan tilføjer du huse (husfabrikken)

`node scripts/husfabrik.cjs <område|e0,n0,e1,n1> [flere] [--liste] [--spil]`
- Områder står i `AREAS` øverst (`faaborg-havn`, `lyoe-by`, `avernakoe-by`, `bjoernoe-by`), ellers en boks i EPSG:25832.
- Resultat: `data/husfabrik/<område>.json`; hvert felt siger `data`, `aflæst fra foto` eller `gættet`.
- `--spil` skriver `assets/house-factory.js` ud fra **kun de områder, der er nævnt**: nævn altid alle, ellers forsvinder huse.
  Ret aldrig den fil i hånden.
- Tagfarver: `scripts/husfabrik-tag.py`. Den kræver `husstil.py` fra grenen `update/husstil`.
- Undtagelser: `scripts/husfabrik-rettelser.json` (pr. husnummer, med `hvorfor`). Ret en regel før du tilføjer en undtagelse.
- `data/husfabrik/beskyttet.json` laves af scriptet: huse målt eller bygget i hånden røres ikke.
- Aflæsning: nogle huse er sløret i skråfotos; spring dem over. Alt, en aflæsning må nævne (fx hver tagform), skal kunne bygges uden flere oplysninger; `tests/house-details.test.js` prøver det.
- Nøglen til Dataforsyningen ligger uden for repoet og må aldrig skrives ud eller i git.
- Ingen huse må svæve, være gravet ned eller dele grund: `node --test tests/houses-ground.test.js`. Ny by = en linje i `AREAS`. Kør `scripts/record-town.cjs` efter ændrede huse i Faaborg (træerne flytter med).
- Test: `node --test tests/house-factory.test.js`. Mål billeder pr. sekund og tegnekald før og efter.
- Fabrikken dækker kun første kort.

**Mange huse hurtigt (70-80 % rigtigt).** En kort linje pr. hus i stedet for hver åbning:
1. Hent fotos (`scripts/husfabrik-fotos.py`, uden for repoet) og saml dem til oversigtsark med `scripts/husfabrik-ark.py` (seks huse pr. ark, fire retninger).
2. Skriv en linje pr. hus: art, vægfarve, tagfarve, tagform, etager, tagmateriale, dørens side, antal skorstene, kviste, ovenlys og porte. Se `scripts/husfabrik-grov.cjs`.
3. `node scripts/husfabrik-grov.cjs tabel.txt <område> <fotoår>` og så `node scripts/husfabrik-beskriv.cjs`.
- Reglerne for arterne står i `KINDS` og `rules` i `assets/house-parts.js`: vinduer og døre gættes ud fra vægges længde, resten er aflæst. Ny art = en linje dér.
- En fuld aflæsning i `laesninger/` (i hånden eller fra API'et) vinder altid over den korte; nøglen er husets id og fotoår.
- Huse, som fabrikken ikke dækker (kun id i spillet, fx Svendborgvej), kan beskrives på samme måde.
- Grovt aflæste skure og huse under `SLIGHT` m² (assets/house-parts.js) er den enkle hustype på afstand og bygges først fuldt ud tæt på, så byer ikke bliver tunge på Høj.
- Byer med beskrevne huse får den enkle fjernmodel over 260 m (`harbours.js`), så de ikke koster på afstand.
- En havn i fuld størrelse, hvor kvartskala-kysten er for smal: skriv det rigtige kyststykke i `SHORES` i assets/archipelago.js (spilmeter, fra GeoDanmark), og sæt husene efter GeoDanmarks omrids og lodfotoet. `over:true` på havnen giver dens jordbillede forrang for landskabets. Grove aflæsninger må ikke lægge trekanter til på Lav (test i render-quality.test.js).
- Kirker og runde tanke har ingen art endnu: de står, som de var.
- Spilbilleder fra egen Chrome: stop rAF og vent 0,3 s, før kameraet sættes. Ellers flytter et ventende billede det.

## Fejl vi har set, og hvordan de undgås

**Fysik**
- NaN/Infinity: del aldrig med en fart, der kan være næsten 0. `(v||1)` redder ikke `1e-316`; brug `Math.max(v,1e-6)`.
- Vægt, der forsvinder eller kommer i ét trin (føreren i land, `ashore`), flytter tyngdepunktet uden bevægelse: `integrateMass` må
  ikke regne det som fart, ellers eksploderer en let båd (Hobie 16). Test: `tests/walk.test.js`, alle både.
- Gå i land (`assets/walk.js`) virker for alle både uden egne tal; en ny båd får det gratis.
- Sovende både i havnene (`assets/sleepers.js`): en ny båd får selv en plads på hvert kort ud fra sine mål i
  `boats.js`, og tegnes efter sit skrog (`hullSections`, `hullOffsets`, `mastHeight`, `tubes`, `sailboard`). Hun er en
  række i havnens `boats`, så hun tegnes, gynger og kan sejles på som de andre, uden fysik og uden ekstra tegnekald.
  `tests/sleepers.test.js` kræver, at alle både i `SailingBoats.ALL` ligger et sted på hvert kort.
- Ryk (gear, bump) må ikke give gratis fart: det skal gå ud og tilbage til nul, ellers driver havnetest.
- Anker: forhøj ikke bundens holdekræfter; styr med greb på vandret træk. Prøv en hurtig båd, der når enden af kæden.
- Kæntring ved start: `tests/all-boats-start.test.js`. Prøv flere steder i bølgerne og mål mod main, før noget kaldes en ny fejl.

**Vand og grafik**
- Streger bag båden: V-armen (`v-wake.js`) må kun være skarp tæt på. Længere bagude skal den sno sig, brydes og dø ud, og sporets få punkter må ikke strækkes over 150 m (lige streger og knæk i sving). Test: `tests/v-wake.test.js`. Find synderen ved at tegne samme øjeblik med ét lag slået fra ad gangen.
- Sprøjt og vand gennem skrog eller dæk: løses i den fælles vandkode med skrogets mål, ikke pr. båd.
- Lange lige linjer eller stænger i vandet: en bølgearm er korte skrå kamme (`v-wake.js`), og et kastet vandslør holder højst cirka en bådlængde (`sheetLife` i `fast-water.js`). Stående vand ved stævnen vokser ikke over skrogets egen fart (`bulgeShare` i `boat-water.js`). Testet i `water-contact.test.js` og `wake-arms.test.js`.
- Sejlbådes bovbølge og skum kommer alene af fart og vandlinje (`SailingBowRoller.drive`); en ny sejlbåd skal ikke have noget tal for det.
- Effekt skjult med `visible=false` skal vises igen (hanehalen forsvandt efter første stop): test stop og i gang igen.
- Røg og effekter følger gashåndtag og gear, ikke omdrejninger (de stiger også, når båden planer).
- Sejlbåd for sejl har ingen motorrøg: afgør det af drivkraften, ikke af bådtypen. Andre spilleres både mangler
  felter som `kick` og `crewJoints`: effekter skal tåle det, og se båden fra en anden spillers skærm.
- Hak: shadere bygges på forhånd (#244). En ny shader eller model må ikke bygges ved første gas.
- Højst 16 teksturer i vandets shader.
- Trekanter i en båd: det meste ligger i tynde ringe, spil, blokke og bøjede rør. En ring under 1 cm tyk klarer sig
  med 3 sider, og et rør, der allerede er en blød kurve, skal ikke afrundes igen (`corner`/`steps` 0).
- Egne billeder af spillet: stop rAF, og før render `cam.updateMatrixWorld`, `sc.camera.copy(cam)`, flyt himlen,
  `hullWater.publish`, `lastReflection=-Infinity`, så spejlet. Ellers falske striber. Kamera `far` 8000, ikke 6000 (blå kuppel).

- Byger ligger i `wind-field.js` (`at()` og shaderen har samme regnestykke, testet mod hinanden). Bygen regnes kun af
  fælles vejr, frø og ur, så alle i et spil får den samme uden ny protokol. Beskeden før pust og byge bor i
  `gust-coach.js`; både med sejl får den ud fra `kind`/`sailboard`.
- Rotorvind (`simulation/rotor-wash.js`): vind, vand og sprøjt læser samme kilde. Et fartøj med `CARD.rotor` får det hele uden egen
  kode; kun `set()`/`clear()` kaldes fra `air-mode.js`. Fartøjet selv læser vind og hav med `env.noWash`, ellers mærker det sin egen
  vind. Uden kilde koster det et opslag, og bådene sejler tal for tal som før. Test: `tests/rotor-wash.test.js`.

**Data og tests**
- Kontakt er data: `hullWall`, `hullOffsets` for flere skrog, `tunnel`. I testfixtures `B.deckAt(c,x)??c.deckY`.
- Faste grænser og navnelister i tests knækker på nye både, eller springer dem over: se "Tests læser bådens data".
  Kør hele suiten på main før landing.
- Nye knapper i bjælken ændrer listerne i `rib-game` og `jetski-game`: kør dem for alle motorbåde.
- Ballast og surf: Bølge-knappen og surfbølgen læser kun `ballast`, `wedge` og `surf` på kortet, så en ny wakeboardbåd får dem uden egen kode.
- Pickup og trailer: test hele kæden (kør, parkér, kobl, søsæt, kobl fra, kør) i én test.

**Udgivelse og samarbejde**
- Fælles lister giver konflikter (`boat-modules.js`, bådvalget, `VOICES`, `KEYS`): behold begge siders linjer.
- Kun én opgave ad gangen ændrer `index.html`. `ASSETS.md` og kildelister konflikter også ofte.
- Hæv ikke versionen i `assets/live-protocol.js` uden udgivelse på Render. Tilføj hellere valgfrie felter.
- `Lydkilder/` (rå optagelser) må aldrig i git. Kun lyde med kendt licens, kreditér i `docs/LYDKILDER.md`.
- Tests skriver i `gennemgang/`: `git checkout -- gennemgang` før commit.
- Browsertests bruger systemets Chrome. Port 9333 er ejerens egen Chrome: rør den ikke.
- `page.clock.install()` lader uret gå; brug `pauseAt`, når et bestemt øjeblik måles.
- Maskinen er delt: kør få testfiler ad gangen; `four-sailors` og `fleet` alene.
- Referencefotos er kun til sammenligning. Synlige ændringer kræver ejerens ja ud fra før/efter. Ejersider: lyd som mp3.

## Tests læser bådens data

En ny test skal dække den næste båd uden at blive rettet.
- Listen kommer fra spillet: `tests/boats.cjs` (`ids`, `engines`, `gearboxes`, `isAux`, `isShip`, `isBoard`) eller `SailingBoats.ALL` i browseren.
  Mangler et udsnit, så tilføj det dér ud fra et felt på båden.
- Grænser regnes af data (længde, vægt, skrog, vinger), aldrig `id==='x'?…`.
- Ventetider vokser med antallet af både.
- En undtagelse får en kommentar med hvorfor. Huller i spillet står som `MISSING`, så en ny båd stadig kræves.
  Lige nu mangler racerkat, sportsfisker og wakeboard røgpust ved start (`START`) og gear-nik (`NOD`),
  og Hobie 16 er ude af kontakttestens sejlads ind i hårde ting (løftes .55 m ved en stenglacis).

## Måling pr. ny båd

Filer = filer i samlingen (merge). Tid = fra grenens første commit til merge, altså også ventetid på ja.
Navneregler = steder uden for bådens egne filer, `boats.js` og kortet, der nævner hendes navn (grene, lister, tabelrækker), talt 30. dec.

| Båd (PR) | Filer | Linjer til | Tid | Navneregler nu |
| --- | ---: | ---: | --- | ---: |
| RIB 600 (#30) | 46 | 2198 | 11 t 55 m | 29 |
| Jetski (#32) | 43 | 3168 | 3 t 26 m | 24 |
| Mahogni (#35) | 30 | 1013 | 2 t 16 m | 23 |
| Windsurfer (#36) | 37 | 1683 | 1 t 20 m | 16 |
| Skiff 49 (#69) | 43 | 1197 | 12 t 45 m | 16 |
| Langskibet (#106) | 27 | 660 | 8 t 16 m | 7 |
| Gummibåd (#125) | 31 | 464 | 3 t 57 m | 28 |
| Optimist (#138) | 28 | 338 | ikke målelig (én commit) | 9 |
| Minijet + Daycruiser + badering (#142) | 48 | 1452 | 2 t 51 m | 17 + 19 |
| 29er (#155) | 27 | 220 | 6 t 28 m | 17 |
| Faaborg III (#169) | 39 | 1002 | 26 t 20 m | 12 |
| Folkebåd (#187) | 22 | 491 | 8 t 49 m | 8 |
| Hobie 16 (#215) | 16 | 434 | 9 t 26 m | 1 |
| 12 Metre (#236) | 19 | 504 | 1 t 27 m | 2 |
| Sportsfisker (#242) | 23 | 601 | 2 t 53 m | 14 |
| Racerkat (#243) | 26 | 584 | 1 t 27 m | 14 |
| Wakeboard 23 (denne PR) | 31 | 874 | ca. 4 t | 16 |

Efter lister fra bådens data (30. dec.) skal en ny motorbåd ikke længere skrives i `powerboat.js`, `boat-details.js`,
`sea-audio.js`, `others-audio.js` eller `motorCraft`. Sportsfisker 54 ville have rørt cirka 19 filer i stedet for 23, med 8 navneregler i stedet for 14.

I alt 30. dec, før listerne blev flyttet: 431 navneregler i 44 filer (168 grene og lister, 263 tabelrækker) plus 137 tjek på bådtype.
Værst: `index.html` 50, `hull-water.js` 32, `helm-view.js` 31, `sea-audio.js` 31.

**Ny række efter hver båd:**
- Filer og linjer: `git diff --stat <merge>^1 <merge>`.
- Tid: `gh pr view N --json commits,mergedAt`.
- Navneregler (grep er en tilnærmelse; tallene ovenfor er talt med TypeScript-parseren): `grep -rnwE "'<id>'|<id>:" assets index.html` minus egne filer, `boats.js` og `boat-cards.js`.
