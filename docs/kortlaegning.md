# Kortlægning af bådene (fase 1)

Skrevet 23. december 2026 ud fra koden, som den er på grenen `agent/ref` (samme spil som `dcd3bc0`). Dokumentet viser, hvor hver del af bådene bliver til, og hvilke mål der ikke passer med rigtige både.

## Sådan hænger spillet sammen

Alt begynder i **`assets/simulation/boats.js`**. Her står hver båds mål, vægt, sejl og besætning. Både fysikken og tegningen læser de samme tal, så et mål kun skal rettes ét sted.

1. **Tiden går.** `frame` i `index.html` kalder `fixedStep` 60 gange i sekundet. Den læser tasterne (`input`) og kalder `stepBoat` i `assets/simulation/runtime.js`.
2. **Kræfterne regnes ud.** `step` i `assets/simulation/physics.js` samler sejl, køl, ror, skrog, bølger og vægt. De to foilbåde bruger `advance` i `assets/simulation/foils.js`. Færgens motor ligger i `forces` i `assets/simulation/ferry.js`.
3. **Billedet tegnes.** `update` i klassen `SailingScene` i `index.html` flytter båden, sejlene, vandet og kameraet efter de nye tal.

| Del | Fysik | Billede |
| --- | --- | --- |
| Skrog og vandlinje | `hydrostatics`, `hullSamples` og `equilibriumHeave` i `physics.js`; foilbåde: `hullLoads` i `foils.js` | `buildBoat`, `buildRacerDeck`, `buildCruiserDeck` og `buildCatamaran` i `index.html`; detaljer i `boat-details.js`, `laser-model.js` og `ferry-model.js` |
| Modstand | `hullResistance`, `hullDragSamples` og `hullWaveForce` i `physics.js` | – |
| Trim (stævn op eller ned) | `waveTrim`, `planingLoad` og sejlets vippemoment i `aero` | `updateBoat` i `index.html` |
| Bølger og hav | `waveAt`, `analyticWaveAt`, `windSeaPeriod` og `advanceSea` i `physics.js` | `buildWater`, `updateWaveTrains`, `short-sea.js`, `water-detail.js` og `breaking-foam.js` |
| Kølvand | Farten og bølgemodstanden fra `hullWaveForce` | `hull-water.js`: `waveMaking` giver højden, `wakeWaves` formen, `track` og `foamPaths` skummet. Under ca. 8 knob tegner `slow-wake.js` de fine krusninger. `foam-map.js` holder skummet i et kort over vandet. Sprøjt fra skroget følger `SailingSpraySheet.launch` i `spray-sheet.js` og kastes i `updateContactFoam`; foilernes hvide baner tegnes i `updateStrutSheets`. Resten laves i `updateEffects` og `spraySource` i `index.html`. Færgens skruevand ligger i `ferry-effects.js` |
| Bovbølgens rulle | Vandet, som `SpraySheet.launch` sender af sted fra hvert sted på skroget | `bow-roller.js`: `roll` giver top, afstand og hvidt vand, `BowRoller` tegner det |
| Foilbådenes spor | `foam-map.js`: `foilTrails` lægger luften fra foilene i havets egen flade, fem sekunder bagud | Samme kort som skummet bag de andre både |
| Vindstød på vandet | `wind-field.js` giver vinden på stedet, `settings.js`: `advanceWind` holder båden i sit stød, når vinden ændres | `index.html`: `gustOnWater` gør vandet mørkere og mere kruset |
| Spejling i havnen | `shelter.js` siger, hvor åbent der er | `harbours.js` lægger husene i spejlbilledet, `hull-water.js` tegner det |
| Dækket | `deck-life.js`: `wetness` bliver våd af regn og bovsprøjt og tørrer i vind og sol | `deck-life.js`: tovenderne er en del af beslagene, og dækkets materiale viser det våde |
| Sollys på skroget | Solens højde og Fresnels lov | `hull-water.js`: et net af lys, som vandet kaster op på siden |
| Sejl | `aero`, `sailCoefficients`, `updateRig` og `updateBoom` i `physics.js`; stiv vinge: `updateRigidWing` i `foils.js`; gennaker, spiler og code 0: `updateCruiserSail` | `updateSailGrid`, `clothMotion` og `updateCruiserSailCloth` i `index.html`; lys og skygge i dugen: `sailCloth`; tal på begge sider: `readableMarks`; dugens mønster i `sail-paint.js` |
| Besætning | `crewPose` i `boats.js` giver ét skelet, som både vejer og ses. `updateCrew` og `automaticCrewTarget` i `physics.js` vælger pladsen | `crew-rig.js` og `crew-motion.js`. På Racer 32 fører `deck-crew.js` hver enkelt derhen i menneskefart: `follow` giver tempoet, `refine` skridt, hænder, blik og hovedet fri af bommen. Turbåd 43 bruger de samme bevægelser med sine egne pladser og opgaver i `cruiser-crew.js` |
| Foiler | `foilLoads`, `autoFoils`, `catAutoFoils` og `flightCommands` i `foils.js` | `updateFoilerBoat` og `updateCatBoat` i `index.html` |
| Vind | `windAt` i `assets/wind-field.js` og læ i `assets/shelter.js` | `updateWindStrokes` og `updateWindRipples` i `index.html` |

**Vinden på skærmen gælder 2 meters højde.** Tabeller for rigtige både gælder 10 meters højde. Spillets vindprofil gør vinden 17 % stærkere i 10 meter, så 12 knob på skærmen svarer til 14,1 knob i en almindelig fartstabel. Det er taget med i alle sammenligninger.

## Bådenes mål i spillet

Vandlinje og dybgang er målt på den båd, spillet faktisk lader flyde: Jeg satte hver båd stille i fladt vand og fandt, hvor vandet skar skroget. Vægten er med besætning.

| | Laserjolle | Racer 32 | Turbåd 43 | Foilmonohull (AC75) | Foilkatamaran (AC72) | M/F Lillebjørn |
| --- | --- | --- | --- | --- | --- | --- |
| Type | Enmandsjolle | Sportsbåd med køl | Turbåd med køl | Foilbåd, ét skrog | Foilbåd, to skrog | Lille ø-færge |
| Længde | 4,23 m | 9,75 m | 13,10 m | 20,70 m | 22,00 m | 12,50 m |
| Vandlinje, målt | 3,67 m | 8,93 m | 12,52 m | 16,3 m | 20,4 m | 12,38 m |
| Bredde | 1,37 m | 3,10 m | 4,05 m | 5,00 m | 14,00 m | 4,23 m |
| Bredde i vandlinjen, målt | 1,03 m | 1,87 m | 2,55 m | 2,40 m | 0,87 m pr. skrog | 3,17 m |
| Dybgang, målt | 0,95 m | 2,12 m | 2,07 m | ca. 3 m med foilerne nede | ca. 3,3 m med foilerne nede | 2,28 m |
| Vægt | 143 kg | 2.034 kg | 9.600 kg | 6.900 kg | 6.900 kg | 22.545 kg |
| Heraf køl | – | 760 kg | 2.800 kg | – | – | 3.400 kg |
| Storsejl + forsejl | 7,06 m² | 42,6 + 23,6 m² | 48 + 32 m² | 165 + 65 m² | 205 + 55 m² | – |
| Ekstra sejl | – | Gennaker 103 m² | Code 0 90, gennaker 130, spiler 145 m² | – | – | – |
| Skrogtype | Fladbundet, kan plane | Flad agter, kan plane | Deplacement | Skrog i luften, to foilarme | To smalle skrog, fire foiler | Deplacement, en skrue |
| Besætning | 1 (75 kg) | 4 (320 kg) | 4 (300 kg) | 8 (720 kg) | 11 (990 kg) | 1 (85 kg) |

## Sammenlignet med rigtige både

✅ passer · ⚠️ afviger · ❓ mangler

### Laserjolle

| Mål | Spillet | Virkeligheden | |
| --- | --- | --- | --- |
| Længde, bredde, sejl | 4,23 m, 1,37 m, 7,06 m² | De samme tal ([Wikipedia](https://en.wikipedia.org/wiki/Laser_(dinghy))) | ✅ |
| Skrogets vægt | 56 kg | 59 kg ([Wikipedia](https://en.wikipedia.org/wiki/Laser_(dinghy))) | ✅ |
| Vandlinje ved 160 kg | 3,78 m lang, 1,09 m bred, 0,093 m dyb | 3,80 m, 1,11 m og 0,094 m, scannet skrog ([Day 2017](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf)) | ✅ Rettet fra 3,69 m, 1,04 m og 0,076 m |
| Fribord ved 160 kg, målt til undersiden af lønningen | 0,18 m agter, 0,20 m midtskibs, 0,315 m i stævnen | De samme tal på [Days](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf) linjetegning | ✅ Var et fladt dæk 0,31 m over vandet |
| Sejler | 75 kg | 80 kg plus 5 kg tøj i den videnskabelige fartmodel; 78-83 kg regnes for bedst ([Day 2017](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf)) | ⚠️ let |

### Racer 32

Nærmeste rigtige båd er Melges 32. Tallene er fra målebrevet for "Big Bang" i [ORC-data for 2024](https://github.com/jieter/orc-data) (sejlnummer ITA/ITA177M32).

| Mål | Spillet | Melges 32 | |
| --- | --- | --- | --- |
| Længde og bredde | 9,75 og 3,10 m | 9,69 og 2,94 m | ✅ |
| Dybgang | 2,12 m | 2,14 m | ✅ Rettet fra 1,68 m |
| Vægt uden besætning | 1.714 kg | 1.714 kg | ✅ Rettet fra 1.960 kg |
| Besætning | **4 personer, 320 kg** | 629 kg efter målebrevet, altså 7-8 personer | ⚠️ Men de fire hænger i trapez, hvilket Melges 32 ikke gør |
| Sejl | 42,6 + 23,6 m² | 42,6 + 23,6 m² | ✅ Rettet fra 35 + 20 m² |
| Storsejlets højde langs masten | 12,1 m | 13,43 m i [klassens målebrev](https://data.orc.org/public/od/2019/melg32.od.pdf) | ⚠️ Sejlet er bredere i toppen for at få samme størrelse |
| Fokkens bredde ved skødet og ved kvart, halv og trekvart højde | 3,67, 2,69, 1,84 og 0,95 m | 3,53, 2,77, 1,94 og 1,04 m i [klassens målebrev](https://data.orc.org/public/od/2019/melg32.od.pdf) | ✅ Målt på dugen under sejl |
| Gennaker | 103 m² | 125 m² i målebrevet. [Melges](https://melges.com/melges-32/) sælger 103 og 121 m² | ✅ Den mindste af de to, så dugen går fri af vandet |
| Vandlinje til bølgeberegning (`referenceWaterline`) | – | – | ❓ Kølvandet gætter på 91 % af længden |

### Turbåd 43

Nærmeste rigtige båd er Sun Odyssey 439. Tallene er fra målebrevet for "Alba" i [ORC-data for 2024](https://github.com/jieter/orc-data) (ESP/ESP10717_C).

| Mål | Spillet | Sun Odyssey 439 | |
| --- | --- | --- | --- |
| Længde og bredde | 13,10 og 4,05 m | 12,99 og 4,24 m | ✅ |
| Dybgang | 2,07 m | 2,19 m | ✅ |
| Vægt uden besætning | 9.300 kg | 9.652 kg | ✅ |
| Sejl | 48 + 32 m² | 47,6 + 36,2 m² | ✅ |
| Gennaker | 130 m² | 123,9 m² | ✅ |
| Besætning | 4 personer, 300 kg | 640 kg i målebrevet, som er en kapsejladsbesætning | ✅ til tursejlads |
| Bredde i vandlinjen | 2,55 m | Findes ikke i målebrevet | ❓ 63 % af bredden er smalt til en moderne turbåd (skøn) |
| Trim i ro | **1,0° stævnen nede** | Ligger normalt lige på vandlinjen | ⚠️ `ballastX` og `hullCGX` ligger for langt fremme i forhold til skrogets opdrift |

### Foilmonohull (AC75)

| Mål | Spillet | Virkeligheden | |
| --- | --- | --- | --- |
| Længde og bredde | 20,7 og 5,0 m | De samme tal ([Wikipedia](https://en.wikipedia.org/wiki/AC75)) | ✅ |
| Vægt med besætning | 6.900 kg | 6.876-6.944 kg efter 2024-reglen ([Sail-World](https://www.sail-world.com/news/247180/?source=rss)) | ✅ |
| Besætning | 8 personer, 720 kg | 8 i 2024 ([Sail-World](https://www.sail-world.com/news/247180/?source=rss)) | ✅ |
| Sejl | 165 + 65 m² | 145 + 90 m² ([Wikipedia](https://en.wikipedia.org/wiki/AC75)) | ⚠️ Summen passer næsten, men fordelingen er en anden |
| Mast | 26,5 m | 26,5 m ([Wikipedia](https://en.wikipedia.org/wiki/AC75)) | ✅ |
| Dybgang | ca. 3 m | Op til 5,0 m ([Wikipedia](https://en.wikipedia.org/wiki/AC75)) | ⚠️ |
| `referenceWaterline` | – | – | ❓ Kølvandet gætter på 91 %, men vandlinjen er 79 % |

### Foilkatamaran (AC72)

| Mål | Spillet | Virkeligheden | |
| --- | --- | --- | --- |
| Længde, bredde, mast | 22, 14 og 40 m | De samme tal ([Wikipedia](https://en.wikipedia.org/wiki/AC72)) | ✅ |
| Vægt med besætning | 6.900 kg | 5.900 kg plus 11 personer, altså ca. 6.900 kg ([Wikipedia](https://en.wikipedia.org/wiki/AC72)) | ✅ |
| Vinge | 205 m² (plus fok 55 m²) | Ca. 260 m² for vingen alene ([Wikipedia](https://en.wikipedia.org/wiki/AC72)) | ⚠️ Spillet lægger fokken ind i de 260 m², så vingen er 21 % for lille |
| Dybgang | ca. 3,3 m | Op til 4,4 m ([Wikipedia](https://en.wikipedia.org/wiki/AC72)) | ⚠️ |

### M/F Lillebjørn

| Mål | Spillet | Virkeligheden | |
| --- | --- | --- | --- |
| Længde, bredde | 12,50 og 4,23 m | De samme tal ([Færgejournalen](https://www.faergejournalen.dk/Oe_faerger/lillebjoern_1994.html)) | ✅ |
| Dybgang | 2,28 m | 2,03 m ([Færgejournalen](https://www.faergejournalen.dk/Oe_faerger/lillebjoern_1994.html)) | ⚠️ 25 cm for dyb |
| Motor | 158 kW regnes om til skruetryk | Perkins M215C, 158 kW ([Færgejournalen](https://www.faergejournalen.dk/Oe_faerger/lillebjoern_1994.html)) | ✅ |
| Vægt | 22,5 ton | Ikke offentliggjort. Skibet måler 11,6 BT, men det er et mål for rumfang | ❓ Skøn. En lettere færge ville også ligge højere og ramme dybgangen |

## Det vigtigste at rette her

1. **Racer 32's besætning** er fire i trapez (320 kg) mod 629 kg på den rigtige båd. Sejl, køl og vægt er rettet (se `sammenligning.md`).
2. **Racer 32 og Turbåd 43 ligger med stævnen nede, allerede når de ligger stille** (0,5° og 1,0°). Derfor løfter bagenden sig, før sejlene trækker. Det er under rettelse i `agent/trim`.
3. **`referenceWaterline` mangler på fire både.** Kølvandet gætter på 91 % af længden i stedet.
4. **Færgen ligger 25 cm for dybt**, og dens vægt er et skøn.
5. **AC72's vinge er 55 m² for lille** i forhold til klassens tal.
