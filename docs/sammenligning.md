# Spillet og virkeligheden (fase 4)

Skrevet 23. december 2026. Beskriver spillet, som det var **før** rettelserne. Hvad der siden er rettet, og hvad der stadig mangler, står i [rapport.md](rapport.md).

## Sådan læses tabellerne

- **Prioritet:** 1 = meget synligt eller helt forkert. 2 = tydeligt for en sejler. 3 = finpudsning. "–" = passer.
- **Under rettelse:** to andre arbejder på det lige nu: trim og løftet agterende i `agent/trim`, kølvand i `agent/wake`. Tabellen viser stadig, hvordan det er i dag.
- **Kilder:** links og beskrivelser står i [referencer.md](referencer.md). Tidspunkter er minutter og sekunder i videoen. Mål på skrog, sejl og vægt står i [kortlaegning.md](kortlaegning.md).
- **Optagelser:** lavet med `scripts/optag-baade.cjs` i 6, 12 og 20 knob vind, med bølger på 12, 40 og 90 cm.
- **Vind:** spillet viser vinden 2 meter over vandet. Farttabeller bruger 10 meter. 12 knob i spillet svarer til 14 knob i en farttabel. Alle sammenligninger af fart herunder er regnet om.
- **Trim** er i grader. Minus betyder stævnen nede og bagenden oppe.
- Årsagerne er fundet ved at læse koden og logfilerne. De er ikke bevist ved at rette dem. Hvor årsagen er usikker, står der "formodet".

## De ti vigtigste

| Nr. | Båd | Forskel | Årsag i koden |
| --- | --- | --- | --- |
| 1 | Racer 32, Turbåd 43 | Bagenden løfter sig, når farten stiger. Virkelige både løfter stævnen | `waveTrim` i `physics.js` giver kun færgen hæktrim. `ballastX` og `hullCGX` i `boats.js` ligger for langt fremme |
| 2 | Racer 32 | Planer næsten ikke: skroget bæres kun 4 % ved 13 knob | `planingLoad` i `physics.js` |
| 3 | Alle sejlbåde | Stævnbølge og sprøjt mangler næsten. Virkelige både kaster hvidt vand ud ved masten | `emitBowSpray` i `index.html` og grænsen for skum i `hull-water.js` |
| 4 | Laser | 26 % for langsom på halvvind og 29 % på læns i 12 knob vind | `planingLoad` og `hullWaveHump`. Formodet også sejlets kraft i `sailCoefficients` |
| 5 | Turbåd 43, Racer 32 | 20-30 % for langsomme i let vind | Formodet `sailCoefficients` i `physics.js` |
| 6 | Turbåd 43 | Smal, V-formet agterende over vandet. Virkelige både har et bredt agterspejl i vandet | `shape` og `chinePower` for `yacht` i `boats.js` |
| 7 | AC75 | Begge foils bliver i vandet i 20 knob vind | `foilSingleLoadFraction` i `boats.js`, brugt i `foils.js` |
| 8 | AC75, AC72 | Tynde, svage striber i stedet for en væg af sprøjt bag foilen | `updateRailWash` og `emitWhiteWater` i `index.html` |
| 9 | Færgen | Ingen hvid krave ved stævnen, og den røde bund ses midt på siden | Grænsen for skum og bølgehøjden i `hull-water.js` |
| 10 | Alle | For få skumtoppe i 20 knob vind | `uniforms.whitecap` i `SailingScene.update` i `index.html` |

## Efter rettelsen af fart og foils

Punkt 2, 4, 5 og 7 er rettet. Tabellerne længere nede viser spillet **før** rettelsen.

**Fejl i de gamle målinger:** Optagelserne kørte uden vindprofilen, som spillet selv bruger (`windReferenceHeight: 2`). Vinden var derfor for svag oppe i sejlene, og alle fartforskelle så for store ud. Tallene her er målt med vindprofilen, både før og efter. `scripts/optag-baade.cjs` er rettet.

Fart i knob på fladt vand, vind i 10 meters højde. "Rigtig" er målebrevene for Melges 32 og Sun Odyssey 439 (ORC 2024):

| Båd | Vinkel | 6 knob vind: før / nu / rigtig | 12 knob: før / nu / rigtig | 20 knob: før / nu / rigtig |
| --- | --- | --- | --- | --- |
| Racer 32 | 60° | 5,1 / 6,3 / 6,8 | 7,7 / 7,9 / 7,9 | 8,5 / 8,2 / 8,3 |
| Racer 32 | 90° | 5,2 / 6,3 / 6,8 | 8,1 / 9,4 / 8,8 | 10,3 / 11,2 / 10,2 |
| Racer 32 | 150° | 3,8 / 5,0 / 5,2 | 7,7 / 8,3 / 8,3 | 11,1 / 14,3 / 14,3 |
| Turbåd 43 | 60° | 4,6 / 5,0 / 5,2 | 6,7 / 7,6 / 7,6 | 7,9 / 8,1 / 8,2 |
| Turbåd 43 | 90° | 4,6 / 5,1 / 5,6 | 6,8 / 7,8 / 8,1 | 8,8 / 8,5 / 8,9 |
| Turbåd 43 | 150° | 3,5 / 4,2 / 4,2 | 6,6 / 7,5 / 7,2 | 9,2 / 9,1 / 8,7 |

Laserens 7,4 knob på halvvind og 6,7 på læns i 12 knob vind er målt med surf på bølger. På fladt vand regner samme kilde (Day 2017) med ca. 5,2-5,5 knob på læns. Spillet giver nu 7,1 på halvvind og 4,9-5,1 på læns.

AC75 og AC72 løfter nu luvfoilen i 20 knob vind, når sejlet er trimmet. `tests/polar.test.js` holder øje med farten, og `tests/simulation.test.js` med foilene.

Racer 32 var 15 % for hurtig på 90° i 20 knob vind. Fokken manglede den modstand, den får, når skødet er fri af skinnen og ikke længere kan holde sejlet i form ([ORC VPP 2023](https://orc2.orc.org/rules/ORC%20VPP%20Documentation%202023.pdf), tabel 5.4: 0,04 ved 27° og 0,35 ved 60° relativ vind). Med den rettelse, fire i trapez og en gennaker på 103 m² er hun 10 % for hurtig dér og inden for 8 % i de andre punkter. Hun vejer 309 kg mindre end målebrevets båd, og det giver ca. 3 % mere fart.

## Fælles for alle både

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Skumtoppe | Mange hvide toppe ved 20-25 knob (Extreme sailing laser, 0:20 og 1:26) | Enkelte hvide pletter i 20 knob vind | For roligt hav | `index.html`, `SailingScene.update`: `smoothstep(vind, 5.5, 15 m/s)` når kun halv styrke ved 20 knob | Lad skumtoppe begynde ved ca. 10-12 knob og nå fuld styrke ved ca. 25 | 1 |
| Vandets farve | Blåt, gråt eller grønt efter himmel og sted (Lillebjørn 2011 og 2023, Melges 32 nr. 1) | Næsten altid mørkegrønt, især set ovenfra | For mørkt og ens | Farver i vandets shader i `index.html` | Lysere og mere blågråt vand i dagslys. Lad himlen farve mere | 2 |
| Kølvandets form | Ét spor, som begynder lige ved agterspejlet og bliver bredere (Neo 430 Roma, 1:53) | To eller tre lige, parallelle bånd med mørke mellemrum | Ligner malede striber | `hull-water.js`: sporene `bowPort`, `bowStarboard`, `lee` og hæksporet tegnes hver for sig | Saml sporene tidligere, og bryd kanterne op. **Under rettelse (`agent/wake`)** | 1 |
| Vandlinje | Hvid bølge eller krusning langs siden (Melges 32 nr. 1, Laser Standard 160588) | Skarp, ren kant mellem skrog og vand | Båden ser sat ovenpå ud | `updateContactFoam` i `index.html` giver næsten intet skum uden slag mod bølger | Tynd, ujævn skumkant, som følger fart og læside | 2 |
| Vandlinjens længde | – | Kølvandet gætter på 91 % af længden for fire både | Bølgelængden passer ikke til AC75, hvor det er 79 % | `referenceWaterline` mangler for `dinghy`, `yacht`, `ac75` og `ac72` i `boats.js` | Indsæt 8,93, 12,52, 16,25 og 20,35 m, som skrogene har i ro | 2 |
| Vindstød | Ikke vurderet. Vinden i videoerne er ikke målt | Optagelserne kører med jævn vind, så bådene kan sammenlignes | – | – | – | – |

## Laserjolle

Fart i knob ved 12 knob vind i 10 meters højde på fladt vand:

| Vinkel til vinden | Virkeligheden (Day 2017) | Spillet | Forskel |
| --- | --- | --- | --- |
| 45° | ca. 5,3 | 4,6 | -14 % |
| 60° | ca. 6,3 | 5,0 | -20 % |
| 90° | ca. 7,4 (målt) | 5,5 | -26 % |
| 150° | ca. 7,35 | 4,85 | -34 % |
| 170-180° | ca. 6,7 (målt) | 4,8 | -29 % |

Tallene fra Day 2017 er aflæst på figurer.

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Fart | Se tabellen ovenfor | 14-34 % langsommere i 12 knob vind | Mest på halvvind og læns | `planingLoad` i `physics.js` virker først ved Froude 0,50. Bølgemodstand (`hullWaveHump`) er dobbelt så stor som hudfriktion ved 12 knob vind | Sænk `hullWaveHump.force`, og lad plan begynde før. Kontrollér mod tabellen | 1 |
| Kræfter | Sejleren holder båden næsten flad på bidevind (Gust Response, 0:09-0:40) | 8° krængning i 12 knob og 17° i 20 knob vind | For meget krængning i frisk vind | Sejler på 75 kg i `boats.js`. `automaticCrewTarget` holder skødet, som spilleren har sat | 80 kg sejler. Vis tydeligere, at sejlet skal slækkes i pust | 2 |
| Kølvand | Stejl, mørk vandkam lige bag agterspejlet og en ryg ud til hver side. Kun lidt skum (Gust Response, 0:09-0:40) | Smal hvid skumstribe midt bag båden, bløde bølger ved siden af | Skum, hvor der burde være en kam | `wakeWaves` (`heap`) og `recordPath` i `hull-water.js` | Mindre skum og højere, kortere kam ved 4-6 knob. **Under rettelse (`agent/wake`)** | 1 |
| Vandkontakt | Agterspejlets underkant rører vandet (Gust Response, 0:09-0:40. Nick Thompson, 0:38) | Agterspejlet er fri af vandet set agterfra ved 6-12 knob vind | Båden ser for let ud agter | Skrogets form i `boats.js` og trim på -0,4° til -1,0° | Vandlinje til agterspejlets underkant. **Under rettelse (`agent/trim`)** | 1 |
| Plan og sprøjt | Vifte af vand fra masten i højde med dækket. Stævnen er ude af vandet (GBR ILCA 6. Extreme sailing laser, 0:20) | Små dråber omkring agterenden. Stævnen løfter sig kun lidt | Ligner ikke plan | `emitBowSpray` og `emitWhiteWater` i `index.html`: dråber på 1-11 cm. Trim er -0,3° under plan | Bred, sammenhængende vifte fra masten. Løft stævnen 2-4° under plan (skøn) | 1 |
| Vand og bølger | Små bølger giver rolige bevægelser (Gust Response) | Stævnen svinger op til 7° op og ned på bidevind i 20 knob vind | Kan være for uroligt. Bølgerne i videoen er mindre | Bølger på 90 cm er høje for en jolle på 4 meter | Kontrollér med en video i samme bølger, før der ændres | 3 |
| Vind | Let vind: sejlet har folder fra masten (Laser Standard 160588) | Sejlet er glat | Mangler liv i let vind | Sejlets form i `index.html` | Få folder fra masten under 8 knob | 3 |
| Sejl | 7,06 m² | 7,06 m² | Passer | – | – | – |
| Adfærd | Ikke målt i videoerne | Vending: 1,5 s gennem vinden, fra 5,1 til 2,8 knob, 6,5 s til næsten fuld fart. Ingen kæntring | Virker rimeligt | – | – | – |
| Besætning | Strakte ben og ryggen lavt over vandet (Gust Response, 0:09-0:40) | Knæene er tydeligt bøjede, og sejleren sidder højt | For slap stilling | `laserStance` i `physics.js` og `crewPose` i `boats.js` | Ret benene ud, og sænk overkroppen ved fuld hængning | 2 |
| Detaljer | Mast, bom, vindue og sejlnummer | De samme dele er der | Passer | – | – | – |
| Grafik | Sprøjt over dæk og sejler under plan (GBR ILCA 6) | Dæk og sejl er rene og tørre, også under plan | Finpudsning | Materialer i `laser-detail.js` | Vådt dæk ved sprøjt | 3 |

## Racer 32

Fart i knob på fladt vand. Melges 32 er beregnet i målebrevet (ORC) med fuld besætning på 629 kg. Spillet bruger gennaker fra 110° til 150°.

| Vinkel | 8 knob vind: rigtig / spil | 12 knob: rigtig / spil | 20 knob: rigtig / spil |
| --- | --- | --- | --- |
| 52° | 7,1 / 5,1 (-28 %) | 7,6 / 7,0 (-8 %) | 7,9 / 7,9 (0 %) |
| 90° | 7,6 / 5,9 (-22 %) | 8,8 / 7,7 (-13 %) | 10,2 / 10,0 (-2 %) |
| 135° | 7,4 / 6,2 (-16 %) | 9,4 / 8,5 (-10 %) | 13,3 / 12,1 (-9 %) |
| 150° | 6,4 / 4,6 (-28 %) | 8,3 / 7,0 (-15 %) | 14,3 / 10,4 (-28 %) |

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Trim | **Stævnen løftet og agterenden nede i vandet** (J/99, 0:50 og 1:01) | -0,5° i ro, -1,4° på bidevind i 12 knob vind og **-3,0°** med gennaker ved 13 knob fart. Agterspejlet er næsten ude af vandet | Modsat virkeligheden | `waveTrim` i `physics.js` giver 0 for alle sejlbåde. `ballastX` 0,10 og `hullCGX` -0,08 i `boats.js` ligger for langt fremme | 0° i ro og stævnen oppe over ca. 8 knob. **Under rettelse (`agent/trim`)** | 1 |
| Plan | Planer med gennaker i 18-25 knob vind (MaxStar, 0:17-0:32) | Vandet løfter kun 3,6 % af vægten ved 13 knob fart | Båden presser sig gennem vandet | `planingLoad` i `physics.js`: loft på 0,12 for vinklen, og fladerne agter er næsten tørre, når stævnen er nede | Ret trim først. Sæt så `planingAreaFraction` op fra 0,13, til farten passer med tabellen | 1 |
| Vandkontakt og sprøjt | Hvidt vand op ved masten, i skulderhøjde ved cockpittet (MaxStar, 0:17-0:32). Bølgen er højere end dækket (J/99, 1:01) | Næsten ren vandlinje ved 13 knob fart. Få, små dråber | Den mest synlige forskel på farten | `emitBowSpray` i `index.html` og `bowPort`/`bowStarboard` i `hull-water.js` | Et sammenhængende tæppe af vand fra masten over 9-10 knob fart | 1 |
| Kølvand | Bredt, hvidt spor med to hvide kanter (J/99, 1:01. Mistral, 0:24) | Smalle, adskilte bånd | For tyndt | `track` og `waveMaking` i `hull-water.js`, med loft på 42 cm | Bredt og ujævnt skum over 10 knob. **Under rettelse (`agent/wake`)** | 1 |
| Læside | Bølgen bryder hvidt ud for masten på bidevind (Melges 32 nr. 1) | Næsten intet skum i læ | Mangler | `lee` i `hull-water.js`: båndet er kun 46 cm bredt | Bredde på mindst 1 meter, og start ved 8° krængning i stedet for ca. 6-19° | 2 |
| Fart | Se tabellen ovenfor | 8-28 % for langsom i let og middel vind | Størst i let vind og på dyb slør | Sejl 17 % for små, gennaker 16 % for lille, 14 % for tung (`boats.js`). Plan mangler på dyb slør | Sejl 42 + 24 m², gennaker 125 m² og 1.714 kg uden besætning | 1 |
| Kræfter | Melges 32 har 46 cm dybere køl og 629 kg besætning (målebrevet) | **21° krængning i 12 knob vind og 32° i 20 knob** på bidevind | For ustabil i forhold til sejlene | `keelBottomY`, `ballastY` og `crewMass` i `boats.js` | Dybgang på 2,14 m. Vælg så antal besætning | 1 |
| Vind | – | Samme vind som de andre både | – | – | – | – |
| Sejl | Gennakeren flyver langt foran og ud til siden (Melges 32 nr. 3) | Stor, spændt og smuk, men står stramt over stævnen | Kan flyve friere | `gennakerReach` og `gennakerTackX` i `boats.js` | Lidt længere ud til læ og mere bevægelse i forliget | 3 |
| Adfærd | Ikke målt i videoerne | Vending i 12 knob: 3,2 s, fra 6,9 til 4,2 knob. **Ikke oppe i fart igen efter 10 s** | Formodet for langsom | Lille sejlkraft og høj bølgemodstand (`hullWaveDrag` 1,82) | Kontrollér igen, når sejl og vægt er rettet | 2 |
| Besætning, bidevind | Omkring otte personer sidder på kanten. Ingen i trapez (Melges 32 nr. 1 og 2) | Tre personer står i trapez | Ligner en stor jolle | `crewOffsets` og `crewMass` i `boats.js` | Skal afgøres af ejeren: behold trapez som spillets stil, eller sæt 6-8 personer på kanten | 2 |
| Besætning, slør | Alle sidder samlet helt agter (MaxStar, 0:17-0:32. Mistral, 1:56) | Sidder midt i cockpittet i al vind | Vægten hjælper ikke stævnen op | `updateCrew` i `physics.js`: kun både med `planingTrim`, altså laseren, flytter sig agterud | Flyt besætningen agterud over ca. 9 knob fart. Hjælper også trim | 1 |
| Detaljer | Bovspryd, rorpind og lavt cockpit | Er der. To ror | Melges 32 har ét ror, men spillets båd er sin egen | – | – | – |
| Grafik | Vandet slår op omkring dækket i hård vind (J/99, 1:01) | Altid tørt dæk | Finpudsning | Materialer i `boat-details.js` | Vådt dæk ved sprøjt | 3 |

## Turbåd 43

Fart i knob på fladt vand. Sun Odyssey 439 er beregnet i målebrevet (ORC).

| Vinkel | 8 knob vind: rigtig / spil | 12 knob: rigtig / spil | 20 knob: rigtig / spil |
| --- | --- | --- | --- |
| 52° | 6,0 / 4,7 (-21 %) | 7,3 / 6,0 (-18 %) | 8,0 / 7,3 (-8 %) |
| 90° | 6,9 / 4,9 (-28 %) | 8,1 / 6,3 (-23 %) | 8,9 / 8,3 (-6 %) |
| 135° | 6,2 / 4,9 (-21 %) | 7,9 / 6,6 (-16 %) | 9,7 / 9,2 (-4 %) |
| 150° | 5,4 / 4,0 (-25 %) | 7,2 / 5,9 (-18 %) | 8,7 / 8,3 (-4 %) |

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Agterende | **Bredt agterspejl med underkanten i vandet** (Oceanis 43 "Sailfin") | Smalt, V-formet agterspejl et godt stykke over vandet | Ligner en ældre bådtype | `yacht` i `boats.js`: `shape` er 0,69 agter, og `chinePower` er 2,4. Kun 2,55 m bred i vandlinjen af 4,05 m | Bredde agter på ca. 0,85-0,90 og højere `chinePower`. Regn vægt og opdrift igen | 1 |
| Trim | Lige på vandlinjen (Oceanis 45, 0:02-0:36) | -1,0° i ro og op til -2,0° med gennaker | Stævnen dykker | `waveTrim` giver 0 for sejlbåde. `ballastX` på 0,25 er for langt fremme | 0° i ro. **Under rettelse (`agent/trim`)** | 1 |
| Fart | Se tabellen ovenfor | 16-28 % for langsom i 8-12 knob vind. Næsten rigtig i 20 knob | For lidt kraft i let vind | Formodet `sailCoefficients` i `physics.js`: sejlene giver kun en kraftkoefficient på ca. 0,9-1,0 på halvvind | Hæv `sailCLMax` i `boats.js`, og kontrollér ved alle tre vindstyrker | 1 |
| Kræfter | Besætningen rider på luvkanten med moderat krængning (Neo 430 Roma, 1:53) | 15° i 12 knob vind og **32° i 20 knob** på bidevind med fulde sejl | En rigtig besætning ville rebe | Sejlene rebes kun, når spilleren gør det (`updateSailSet` i `physics.js`) | Foreslå reb over ca. 25°, eller reb selv på let niveau | 2 |
| Stævn og læside | Stor, hvid bølge ud for masten i læ (Oceanis 43 "Sailfin"). Smal, hvid stævnbølge (Oceanis 45, 0:02) | Intet skum i læ ved 20 knob vind og 32° krængning | Mangler helt | `bowPort`/`bowStarboard` og `lee` i `hull-water.js`: skum kræver en bølge på 4,5-17 cm og bliver svagt | Sænk grænsen, og gør læbåndet bredere og stærkere | 1 |
| Kølvand | To skumstrimer mødes i en kam i midten (Sun Fast 3300, 1:33). Kort, lavt spor (Oceanis 45, 0:06) | To til tre lige, svage bånd | For stribet | `track` i `hull-water.js` | Et kort spor på et par bådlængder. **Under rettelse (`agent/wake`)** | 2 |
| Vand og bølger | Let vind: næsten ingen bølger omkring båden (Hunter 45 DS) | Næsten ingen bølger i 6 knob vind | Passer | – | – | – |
| Vind | – | Samme vind som de andre både | – | – | – | – |
| Sejl | 47,6 + 36,2 m² | 48 + 32 m². Genua, code 0, gennaker og spiler kan vælges | Passer næsten | – | – | – |
| Adfærd | Ikke målt i videoerne | 12 knob vind: vending på 4,8 s fra 6,2 til 4,3 knob. Fra stilstand når den kun 4,7 knob på 20 s. I 6 knob vind kun 1,35 knob | Formodet tung i starten | Samme mangel på kraft i let vind | Kontrollér igen efter farten er rettet | 2 |
| Besætning | Fire personer i cockpittet (Oceanis 43 "Sailfin") | Fire personer. De flytter sig op i luv | Passer | – | – | – |
| Detaljer | Sprayhood, to rat, redningskranse, flag og fendere (Oceanis 43 "Sailfin") | Alt på nær fendere | Meget god | – | – | – |
| Grafik | Mørke vinduer i skrogsiden (Oceanis 45, 0:02) | Hvid side med en tynd stribe | Lidt enkel | Skrogets materiale i `index.html` | Aflange vinduer i siden | 3 |

## Foilmonohull (AC75)

Der findes ingen offentlig farttabel, så farten er kun kontrolleret mod enkelte tal.

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Foils | Luvfoilen er løftet ud af vandet (Luna Rossa, 0:08-1:21. INEOS Team UK) | Rigtigt i 12 knob vind. **I 20 knob bliver begge foils i vandet** på bidevind og halvvind | Tre spor i stedet for to, og mere modstand | `foils.js`: luvfoilen må kun løftes, hvis den bærer under 18 % (`foilSingleLoadFraction`). Den trækker nedad med 24-28 % for at holde båden oprejst | Lad læfoilen og flaps tage kraften, eller ret krængningen, så luvfoilen kan slippe | 1 |
| Vandkontakt og sprøjt | Hvidt sprøjt fra læfoilen op under agterskibet. En ekstra fane ved roret (Luna Rossa, 0:08-1:21. ETNZ Recon, 0:13) | Små prikker ved foil og ror | Farten ses ikke | `updateRailWash` og `emitWhiteWater` i `index.html`: dråberne er få og små i forhold til båden | Tæt, hvid fane på 1-2 meter bag foilen, som vokser med farten | 1 |
| Kølvand | Langt, smalt og helt hvidt. To adskilte spor (INEOS Britannia, 16. maj 2024) | To adskilte spor i 12 knob, men tynde og gennemsigtige | Rigtig form, for svagt | `foilWakeMesh` og sporene `f…` i `index.html` | Tættere og hvidere de første 2-3 bådlængder. **Under rettelse (`agent/wake`)** | 2 |
| Flyvehøjde | Skroget er 0,5-1 meter over vandet (Luna Rossa, 0:08-1:21) | Ca. 0,7 meter | Passer | – | – | – |
| Trim | Skroget ligger vandret (INEOS Team UK) | +1,7° med stævnen oppe | Lille forskel | Målet for vinklen i `foils.js` | Sigt efter 0-1° | 3 |
| Fart | Ca. 40 knob på kryds i ca. 17 knob vind (Yachting World). Rekord på 55,5 knob (Wikipedia) | 34 knob på bidevind og 39 på halvvind i 12 knob vind. 43 og 50 i 20 knob | Passer | – | – | – |
| Kræfter | To både på kryds uden synlig krængning (Prada Cup) | 0° i luften | Passer | – | – | – |
| Start fra stilstand | Ikke set i videoerne | Halvvind i 20 knob vind: **45° krængning** og kun ca. 4 knob efter 30 s | Båden vælter om på siden i stedet for at komme i gang | Sejlene er trukket ind, før foils bærer. `foils.js` og hjælpen på let niveau | Slæk automatisk, til båden har fart nok til at flyve | 2 |
| Læns | Ikke målt i videoerne | I 12 knob vind når den ikke op at flyve ved 140° fra lav fart: 8 knob | Kræver, at man først får fart på halvvind | Samme årsag | Vis et tip: "Få fart på halvvind først" | 3 |
| Adfærd | Ikke målt i videoerne | 12 knob: vending på 2,5 s i luften, fra 34 til 24 knob | Virker rimeligt | – | – | – |
| Vind og bølger | Små krusninger og få skumtoppe (Luna Rossa, 0:32) | Fint i 12 knob. For få skumtoppe i 20 | Se fælles tabel | – | – | – |
| Sejl | 145 + 90 m² (Wikipedia) | 165 + 65 m² | Forsejlet er for lille | `mainArea` og `jibArea` i `boats.js` | Brug klassens fordeling | 3 |
| Besætning | Besætningen ses næsten ikke over dækket (Luna Rossa, 0:32 og 0:56) | Otte personer sidder synligt oppe på dækket | De sidder for højt | `crewStations` for `ac75` i `boats.js` | Sænk dem ned i cockpittet. **Rettet:** besætningen er sænket ned i to gange langs siden (`assets/foiler-detail.js`). Pladserne i `boats.js` er uændrede | 2 |
| Detaljer og grafik | Bommen er skjult i dækket. Sejl med store mærker | Rigtig form. Egne mærker, som det skal være | Passer | – | – | – |

## Foilkatamaran (AC72)

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Vandkontakt og sprøjt | **Hvid væg af vand bag læfoilen**, næsten op til broen (AC72 foiling cats, 1:00) | Nogle få prikker ved foil og ror | Farten ses ikke | `updateRailWash` og `emitWhiteWater` i `index.html`: dråberne er få og små i forhold til båden | Høj, tæt fane bag læfoilen over 25 knob og en mindre bag rorene | 1 |
| Foils | Kun læfoilen kaster vand. Sværdene stikker højt op over dækket (AC72 foiling cats, 1:00) | Begge foils er i vandet, og sværdene rager kun lidt op | To ens spor | `catAutoFoils` i `foils.js` sætter altid begge sværd ned (`raisedSide=0`, `targetArm=0`) | Løft luvsværdet i stabil flyvning, så det ses over dækket | 2 |
| Kølvand | Hvidt spor, højest **bag roret** (Emirates Team New Zealand, San Francisco) | To tynde, ensartede striber. De er næsten lige så tydelige på læns ved 7 knob | Afhænger for lidt af farten | Sporene `f…` i `index.html` | Styrke efter fart og belastning. **Under rettelse (`agent/wake`)** | 2 |
| Flyvehøjde | Ca. en meter (Emirates Team New Zealand, San Francisco) | Ca. 0,8 meter | Passer | – | – | – |
| Trim | Stævnen peger svagt nedad (AC72 foiling cats, 1:00) | +0,9° med stævnen oppe | Lille forskel | Målet for vinklen i `foils.js` | Sigt efter 0 til -0,5° | 3 |
| Fart | I snit 1,8 gange vindens fart. 44 knob i 15,8 knob vind (Wikipedia) | 29 knob på bidevind og 33 på halvvind i 12 knob vind. 38 og 46 i 20 knob | Passer | – | – | – |
| Læns | Flyver på slør i 18-22 knob vind (Nosedive, 0:20) | I 12 knob vind flyver den ikke ved 140° fra lav fart: 7 knob | Kræver fart først | Hjælpen i `foils.js` | Samme tip som til AC75 | 3 |
| Kræfter | Luvskroget er højest (AC72 foiling cats, 1:00) | 0° krængning. Begge skrog lige højt | Ser stift ud | Målet for krængning i `foils.js` | 2-4° krængning til læ i flyvning (skøn) | 2 |
| Adfærd, dyk | Stævnene dykker, sprøjtet skjuler forskibet, og båden rejser sig igen (Nosedive, 0:20-0:43) | Ikke set i optagelserne | Ikke prøvet med vilje | – | Prøv med et hårdt bæreskifte i 20 knob vind | 3 |
| Adfærd, vending | Ikke målt i videoerne | 12 knob: 2,6 s fra 29 til 21 knob. **6 knob: 14 s, og farten falder til 2,6 knob** | Rimeligt for en katamaran i let vind | – | – | – |
| Vind og bølger | Krapt vand med skumtoppe (The big boys at play) | For roligt i 20 knob vind | Se fælles tabel | – | – | – |
| Sejl | Vinge på ca. 260 m² (Wikipedia) | Vinge på 205 m² og fok på 55 m² | Vingen er 21 % for lille | `mainArea` for `ac72` i `boats.js` | 260 m² til vingen. Kontrollér farten bagefter, for den passer i dag | 3 |
| Besætning | Står bøjet og drejer på håndsving (AC72 foiling cats, 1:13) | Ti sidder stille i skrogene. **Én sidder på den bagerste bjælke med benene frit i luften** | Ser forkert ud agterfra | `crewStations` for `ac72` i `boats.js`: den sidste plads er x -7,3 og midt på bjælken | Flyt personen til et skrog. Få dem på håndsvingene til at bevæge armene. **Rettet:** alle elleve tegnes i skrogene og drejer to og to på håndsving (`assets/foiler-detail.js`). Massen ligger, hvor den lå | 1 |
| Detaljer | Runde skrog og strømlinet bro (AC72 foiling cats, 1:00) | Kantede skrog med flade sider og firkantede bjælker | For enkel | `shape` i `boats.js` og bjælkerne i `index.html` | Rundere skrogsider og bjælker. **Rettet:** rundede skrogsider over vandlinjen og strømlinede bjælker (`assets/foiler-detail.js`) | 2 |
| Grafik | Hvidt vand slører skrogene (AC72 foiling cats, 1:00) | Skarpt og rent | Følger af sprøjt | – | – | – |

## M/F Lillebjørn

| Område | Virkeligheden (kilde + tidspunkt) | Spillet i dag | Forskel | Årsag i koden | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| Stævnbølge | **Hvid krave ved stævnen**, også på spejlblankt vand (Lillebjørn 2011 og 15. maj 2023) | Ingen krave set fra siden. Skummet begynder først midtskibs | Det mest synlige på færgen | `bowPort`/`bowStarboard` i `hull-water.js`: skum afhænger af bølgens højde og ikke af den stumpe stævn | Fast, lav krave fra ca. 5 knob fart | 1 |
| Vandkontakt | Vandet er næsten lige langs siden. Den røde bund ses kun som en smal stribe agter (15. maj 2023, set fra siden) | En bølgedal midt på skibet viser et stort stykke rød bund, også i 6 knob vind | Skroget ser ud til at hænge mellem to bølger | `waveMaking` og `wakeWaves` i `hull-water.js`: bølgen langs skroget er for høj ved 7 knob | Halvér højden langs siden, og behold bølgen bag skibet | 1 |
| Kølvand | Langt, smalt og hvidt fra agterspejlet ved fuld fart (2011). Mørkt hækvand næsten uden skum ved 6-8 knob (2023) | Bredt, tæt og hvidt ved 7 knob | For meget skum ved rolig fart | Sporene i `hull-water.js` | Lad skummet afhænge mere af gashåndtaget. **Under rettelse (`agent/wake`)** | 2 |
| Vand og bølger | Lange, glatte bølger i en tydelig vifte (15. maj 2023, set forfra) | Viften kan anes, men drukner i vandets egne krusninger | For svag på roligt vand | `wakeWaves` i `hull-water.js` | Tydeligere vifte, når vandet er roligt | 2 |
| Skruevand | Rund, lys grøn sky, som bliver liggende (Megara-Salamina, 0:25-0:57) | Tæt hvidt skum | Ikke optaget ved manøvre i havn | – | Kontrollér ved kaj | 3 |
| Trim | Vandret (2011 og 2023) | +0,6° ved 7 knob | Passer | – | – | – |
| Fart | 8,5 knob (AIS) | 8,4 knob ved fuld gas på fladt vand og 7,2 ved 75 % | Passer | – | – | – |
| Kræfter og vind | Ikke målt | Driver 2-3° til siden i 20 knob vind | Virker rimeligt | – | – | – |
| Sejl | Har ingen | Har ingen | – | – | – | – |
| Adfærd | Ikke målt | 5,5 s til halv fart og 11 s til 90 %. Drejer højst 11-12° pr. sekund | Virker lidt hurtig til at dreje. Kan ikke kontrolleres | `helmGain` og `rudderArea` i `boats.js` | Spørg en, som har sejlet den | 3 |
| Dybgang | 2,03 m (Færgejournalen) | 2,28 m | 25 cm for dyb | Vægt på 22,5 ton i `boats.js` er et skøn | Lettere skib eller lavere køl, til 2,03 m passer | 2 |
| Skrogets linje | Rælingen buer: lav agter og høj i stævnen. Sort fenderliste hele vejen (2011 og 2023) | Næsten lige, høj side som en kasse | Tydelig forskel på profilen | `sheer` i `ferry-model.js`: kun 20 cm forskel fra agter til stævn | Sænk agter, og løft stævnen, så buen ses | 1 |
| Besætning | To personer ved rælingen agter (15. maj 2023) | Tomt dæk | Mangler liv | `ferry-model.js` | Et par passagerer på agterdækket | 3 |
| Detaljer | Orange tag, tre sorte striber, navn, "P.925 Pass. 20", redningsflåder og udstødning (2023) | Det hele er der | Meget god | – | – | – |
| Grafik | Klar spejling i blankt vand (15. maj 2023) | Svag spejling i 6 knob vind | Ikke optaget i vindstille | – | Kontrollér i vindstille | 3 |

## Rækkefølge til rettelserne

1. **Trim og plan** for Racer 32 og Turbåd 43. Sprøjt, fart og kølvand afhænger af, hvordan båden ligger.
2. **Mål og vægt** i `boats.js`: Racer 32's køl og sejl, Turbåd 43's agterende og færgens dybgang.
3. **Fart**: Laser og let vind. Brug `--polar` i optageren, og sammenlign med tabellerne her.
4. **Sprøjt og stævnbølge** for alle både. Det giver mest for øjet.
5. **AC75's luvfoil** og personen på AC72's bjælke.
6. **Færgens krave, bølgedal og ræling.**
7. **Skumtoppe og vandets farve.**

## Det er ikke kontrolleret

- Vindstyrken i videoerne er et skøn. Kun farttabellerne bygger på kendt vind.
- Vendinger, bomninger og acceleration er kun målt i spillet. Ingen kilde giver tal.
- Der findes ingen offentlig farttabel for AC75 og ingen video af den rigtige Lillebjørn.
- Farttabellerne (ORC) er beregnede og ikke målt på vandet.
- Kæntring, manøvrer i havn, vindstød og vindstille er ikke optaget.
