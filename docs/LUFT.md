# Luft: fartøjer der flyver

Helikopteren "Libel" ligger her nu. Vandflyveren "Terne" er beskrevet nedenfor. Begge bruger den samme kerne og spilleside.

## Filer
| Fil | Hvad |
|---|---|
| `assets/simulation/air.js` | Fælles kerne (`TackAir`): stift legeme i 6 frihedsgrader, kvaternioner, vinge med stall og flaps, jordeffekt, propel, vind med grænselag, kontakt med jord og vand, kortkant og højdeloft. Ingen DOM og ingen three.js. |
| `assets/simulation/air-helicopter.js` | Helikopterens kort (`CARD`) og fysik (`TackHelicopter`). |
| `assets/air-mode.js` | Spillets side (`TackAirMode`): gruppen "Luft" i bådvalget, taster og mus, kamera, instrumenter, verden fra spillets hav, vind, land, huse og kajer, og spærring i multiplayer. |
| `assets/heli-model.js` | Helikopterens 3D-model, instrumenttal, lyd og rotorsprøjt. Registrerer `TackAirCraft.libel`. |
| `assets/rotor-voice.js` | Lyd til rotorfartøjer ud fra deres egne tal. |
| `assets/gauge-faces.js` | Runde flyinstrumenter malet på et 2D-lærred (`TackGaugeFaces.draw`): fartmåler i knob med indre mph-skala, horisont, højdemåler, drejekoordinator med kugle, kursgyro, variometer, omdrejningstæller, motorur, magnetkompas og ur. Til ethvert cockpit, der tegnes i scenen. Testet i `tests/gauge-faces.test.js`. |
| `tests/air.test.js`, `tests/air-helicopter.test.js` | Kernen og helikopteren fløjet efter et manuskript. |
| `tests/air-models.test.js` | Bygger, flytter og fjerner hvert fartøjs model med den rigtige three.js i node: ingen NaN, et loft for trekanter, og scenen ser ud som før. Et nyt fartøj i `TackAirCraft` skal også bestå den. |

## Et nyt fartøj
Et fartøj er data plus ét register. `air-mode.js` kender ikke noget fartøj ved navn.

```js
TackAirCraft.<id> = {
  physics: { CARD, create(world, at), step(s, input, world, dt, env), hud(s, world) },
  build(scene) → { group },      // modellen i fartøjets akser: x frem, y venstre, z op
  update(model, s, dt, mode),
  readings(h) → [[navn, værdi, klasse]],
  keys, help, about,              // tekster til instrumenter, besked og bådvalg
  eye: [x, y, z],                 // cockpitkameraet
  tap(code, s, mode),             // egne taster (fx flaps), valgfri
  spray(scene, s, world, env, dt, boat), sound(voice, s, scene, mode)  // valgfri
};
```

- **Kortet** (`CARD`) har `kind:'air'` og en `type` (`helicopter` eller `seaplane`). Alle tal ligger i kortet: masse, inerti, rotor, motor, meder, grænser for landing og havari og hjælpen på Let.
- **Input** er beskrevet over `world()` i `air.js`:
  - pitch, roll og yaw går fra -1 til 1
  - climb er W/S
  - collective sættes af musehjulet på Svær
  - engine er `'start'` eller `'stop'`
- **Fly er ikke både.** De ligger ikke i `SailingBoats.CONFIGS`. Derfor er bådtests, bådregister og multiplayer-serveren uændrede.
- **Vand og sprøjt** kommer fra spillets egen kode, nemlig `TackSimulation.physics.waveHeightAt`, `waveAt` og `scene.shedDrops`. Ingen kopi af havet.
- **`step` får `env`** med `difficulty` (`'easy'` eller `'hard'`), `waveHeight` (m) og `wind` (m/s) fra spillets valgte vejr.
- **Instrumentpanelet** meldes til spillets egen placering af beskeder (`standsAtBottom`), så beskeder står over det, som de står over bådenes bjælke.
- **Skift** fra ét fartøj til et andet lægger det første væk og giver båden tilbage først.
- **Kortets kant:** `edge(x, y)` giver vejen ind (`nx`, `ny`) og gerne `depth` og `zone` i meter. I spillet er zonen 250 m. `limits()` drejer fart og næse sammen som i et sving, hurtigere jo dybere fartøjet er i zonen. Kun helt ude ved kanten fjernes det, der stadig går udad. Over højdeloftet er stigningen væk inden for 20 m.
- **Huse:** en havns huse (`SeaChart.ports[].buildings` og `town`) er målt fra havnens midte (`cx`, `cy`), som havnemodellen tegner dem. Landsbyernes huse (`IslandTowns`) står i kortkoordinater. `tests/air-world.test.js` holder fast i det.

## Helikopterens fysik
Forlægget er en Robinson R22 Beta II, men uden navn og mærker.

| Del | Model |
|---|---|
| Maskine | 622 kg, rotor 7,67 m med 2 blade ved 510 o/min, 98 kW, 4-cylindret motor ved 2.652 o/min. |
| Rotor | Bladelementer med impulsteori (Leishman). CT og CQ regnes ud fra pitch, vrid, fremadhastighed (μ) og gennemstrømning (λ). Gennemstrømningen løses med fikspunkt og forsinkes 0,12 s. Fremadhastigheden giver løft ved fart og blowback. |
| Jordeffekt | 1/(1−(R/4z)²), højst 1/0,72 (Cheeseman–Bennett). |
| Vortex ring | Når helikopteren synker med 0,25-1,5 gange sin egen nedvask og har lidt fart på tværs, mister rotoren op til 35 % af trækket og ryster (Johnson, NASA). |
| Omdrejninger | En regulator holder rotorens omdrejninger, og motorstop giver autorotation. Rotorens inerti er 140 kg·m². Det er et skøn. |
| Halerotor | Gearet fra hovedrotoren. Pedalerne ændrer pitch, og drejningsmomentet drejer kabinen. |
| Kontakt | Meder på land. På vand flyder den kort og synker så. |
| Havari | Hård landing, væltet over 28°, rotoren rammer jord eller vand, i vandet, huse, kajer, broer og master. |

| Let | Svær |
|---|---|
| W/S beder om stig- og synkefart, og pilene om stilling. | Collectiven bliver, hvor man slipper den, og pinden fjedrer tilbage. Ingen hjælp. |
| Ved lav fart synker den langsomt, så den ikke kommer i vortex ring. | Den kan komme i vortex ring. |
| A/D krænger den ind i et koordineret sving, når den har fart. | |
| Ved motorstop flyver den selv autorotationen: glid ved 28 m/s, opfangning fra 20 m, hvor den beder om mindre fart for hver meter lavere, og pude det sidste stykke. I opfangningen hæves collectiven ikke, så omdrejningerne stiger i stedet for at løfte den i en ballon. Den sætter ned med ca. 12 m/s og løber ud. | Autorotationen er pilotens opgave. |

Testene viser:
- autorotation ved 7,4 m/s synk og 26 m/s fart; en rigtig R22 synker cirka 8,5 m/s ved 33 m/s
- en hvirvelring, der giver cirka 8 m/s synk, når collectiven sænkes lidt i lodret nedstigning

### Kilder
1. Robinson R22 Pilot's Operating Handbook, afsnit 1-4.
2. FAA-H-8083-21, Helicopter Flying Handbook: autorotation, vortex ring, jordeffekt og løft ved fart.
3. J. G. Leishman, *Principles of Helicopter Aerodynamics*: bladelementer og impulsteori.
4. W. Johnson, NASA (AHS 2004): model af vortex ring.
5. FAA-H-8083-23, Seaplane Handbook: til vandflyveren.

## Vandflyveren "Terne"
Filer: `assets/simulation/air-seaplane.js` (kort og fysik, `TackSeaplane`), `assets/seaplane-model.js` (model, instrumenttal, sprøjt, kølvand og lyd; registrerer `TackAirCraft.terne`), `assets/prop-voice.js` (lyd til stempelmotor og propel ud fra omdrejningerne) og `tests/air-seaplane.test.js`.

Bygget efter en typisk tosædet højvinget skoleflyver på pontoner: 750 kg, 110 kW, spændvidde 10,7 m, vingeareal 16,6 m², to pontoner på 5,4 m med trin. Alle tal ligger i `CARD`.

- **Pontonerne** er 11 punkter hver langs kølen. Hvert punkt giver opdrift vinkelret på vandet, dæmpning, planing (½ρu²·bredde·sin τ), friktion over den våde flade og sidemodstand. Over trinet bærer kun forkroppen; bag trinet løfter agterkroppen sig fri, når farten kommer.
- **V-bund:** hvert snit er et V op til kanten (`floats.deadrise`, 22°) og lodrette sider derover. Opdriften og den våde bredde, planingen regnes over, vokser derfor som på en rigtig ponton: langsomt først og så hurtigere. Den våde bredde er V'ets bredde gange π/2 for vandet, der stuver sig op langs siderne (Wagner).
- **Slag i krap sø:** møder et V vandet hurtigere, end vandet kan vige, skubber vandet med en kraft, der vokser med hastigheden i anden (von Kármán og Wagner), indtil kanten er våd. Det er det, der får pontonerne til at banke på en kort krap sø. `s.slam` og `s.slamPeak` (det hårdeste i en frame) er slaget i flyets egen vægt. Et slag kaster et sprøjt ud til siden og lyder gennem bådenes fælles skroglyd (`TackHullAudio`) som en hul aluminiumstromle.
- **Til kølvandet:** `s.floatWet` er en liste med op til to rækker `{side, y, length, x, beam, draft}`, én pr. våd ponton, i kroppens akser. `s.wetArea` er den våde flade i m².
- **Næsens stilling som på film:** i hvile ligger hun næsten vandret (1,5°), i taxi i tomgang 1-2,5° (planingsløftet tones ind fra Froude-tal 0,35 til 0,7, for under det strømmer vandet uden om), over puklen står næsen 10-12° op, og på trinet ligger hun på 3-6°. Trinet sidder derfor 0,6 m bag tyngdepunktet. Over puklen giver bovbølgen mere opdrift under stævnen og dalen bag den mindre under agterenderne (`planing.squat`, 0,32 m, efter Froude-tallet over pontonens længde), så agterenderne synker.
- **Sprøjt som på film:** på trinet er sprøjtet hvidt, bredt og fladt, i grove flager kastet ud til siderne. Når hun pløjer, rejser sprøjtet sig som vægge fra midten af pontonerne, og ved fuld gas blæser propellen dem bagud op mod haleplanet. På trinet er sprøjtet lavt, fladt og går ud til siderne fra trinet. Det følger farten, ikke den våde flade, og vandet bliver liggende bag hende.
- **Faserne** følger af tallene: tomgang, pløjer (næsen op og stor modstand), på trinet, i luften, stall og på land. Puklen er modstanden ved overgangen mellem pløjning og planing.
- **Marsvin** (porpoising) vokser, når næsens vinkel er uden for planingsbåndet 2-8°. Svingningen er 1,4 Hz.
- **Vandror** går selv op over 7 m/s; G løfter og sænker dem.
- **Vejrhane:** halen og sidefladen drejer næsen op i vinden ved lav fart. På Let holder flyet kursen, når man ikke styrer.
- **Blankt vand** (bølger under 5 cm og vind under 1,5 m/s) holder bedre fast på pontonerne og giver længere startløb. Instrumenterne advarer under 60 m, for på blankt vand er højden svær at se. Sender spillet ikke vejret med, aflæser flyet selv bølgerne omkring sig og vinden.
- **Sprøjt:** slør og dråber fra pontonerne, mest over puklen, mens flyet pløjer, og propellen blæser det bagud ved fuld gas og lav fart.
- **Landing** bedømmes ud fra synkehastigheden ved første berøring: blød, fast, hård eller havari. Næsen for lavt ved fart graver pontonerne ned, og flyet havarerer.
- **Havari:** kæntring, kolbøtte, vingespids eller propel i vandet, for hård landing, land eller kaj ramt med mere end 6 m/s, og næsen ind i land.
- **Start i spillet:** `create(world, {place:true})` sætter flyet på åbent vand, mindst et vingespænd fra land, med 500 m fri bane så tæt op mod vinden som muligt.
- **Let:**
  - Pinden vælger næsens stilling, og flyet holder den.
  - På trinet holder flyet selv 5° planingsvinkel.
  - Nær stall sænker det selv næsen.
  - Krængerorene laver en banket drejning med koordineret sideror.
  - Flyet flader selv ud over vandet, medmindre man skubber pinden frem.
  - Med fuld gas og nok fart letter hun selv (stallfart × 1,1 med de flaps, der står), og hun stiger med 8° næse op.
  - Når pinden slippes, bestemmer gassen, hvad hun gør: fuld gas = stig, over 45 % = hold højden, mindre = glid ned med den næse, hun har fået.
  - Landingen tilgives mere: grænserne for fast, hård og havari er 1,4 gange Svær's.
  - Målt med samme pilot (fuld gas, intet på pinden): Let letter efter 14 s og holder højden inden for 7 m, og vingerne kommer selv vandret. Svær letter ikke selv, mister 50 m og bliver liggende krænget.
- **Jordeffekt** regnes fra vingen, ikke fra pontonerne, efter Wieselsberger-kurven: 23,5 % mindre induceret modstand ved b/4 og 47,6 % ved b/10 (FAA-håndbogen). Kun vandflyveren bruger `groundFactor`, for helikopteren har sin egen (Cheeseman).
- **Svær:** alle ror virker direkte. Ingen hjælp. Ejeren 31. dec: "Behold Svær, og gør Let god" og "der skal være tydelig forskel på sværhed på svær og let".
- **Animation:** rattet på sin søjle ud af panelet og gasknappen under det bevæger sig med rorene som i en Cessna 172. Rattet skubbes ind for næsen ned og drejes for krængning. Pilotens arme følger med, venstre hånd på rattet og højre på gassen. Propellen ses som to blade ved lave omdrejninger. Ved høje omdrejninger bliver den en lys skive med et svagt spøgelse af bladene, der driver langsomt rundt, sådan som et kamera ser den.
- **Cockpit indefra** (efter fotos af 172'ere på pontoner; noter i TACK-referencer/luft/runde2/referencer/terne-cockpit/): piloten sidder i venstre sæde, og øjet sidder der. Panelet er gråt med seks-pakken foran piloten, omdrejningstælleren under den, motorur og ur til venstre, radiostakken med lys i midten, kontakter og sikringer nederst og handskerum til højre. Visernes tal er de samme som i fysikken og opdateres 12 gange i sekundet, kun når man sidder i cockpittet. Der er to rat, der følger hinanden, gashåndtag med stang, karburatorvarme og rød blandingsknop, en flapshåndtag, der følger flapsene, pedaler, der går frem med sideroret, to sæder med nakkestøtte, hofte- og skulderrem, dørbeklædning med armlæn og håndtag, tæppe, konsol med trimhjul og magnetkompasset øverst i forruden.
- **Detaljer udefra** (vises ikke på Lav): navigationslys (rødt venstre, grønt højre, hvidt bagud), antikollisionslys på finnen, pitotrør under venstre vinge, landingslys i forkanten, tankdæksler, antenner og dørhåndtag. På pontonerne er der skridsikre gangbrædder, pullerter for og agter, pumpedæksler og vandrorenes wirer.
- **Brændstof og olie:** tanken har 38 gallon, der kan bruges. Hun starter med 30 og bruger ca. 8 gallon i timen ved 75 % og 1,5 i tomgang. Når tanken er tom, stopper motoren. Olietrykket følger omdrejningerne (25 psi i tomgang og 75 i march), og olietemperaturen følger effekten over et par minutter. `hud()` giver `fuel`, `fuelFlow`, `oilPressure`, `oilTemp`, `altitude` (pontonernes højde over havets middelniveau), `groundSpeed`, `flapDeg` og `thrust`. Der er ingen højderorstrim.
- **Lyd udefra:** Doppler. Tonerne stiger, når hun nærmer sig kameraet, og falder, når hun fjerner sig.
- **Panel:** som en Cessna 172 på pontoner. Fartmåleren har hvid bue 33-85 kn, grøn 44-127 kn, gul op til den røde streg ved 160 kn, sådan som pontontillægget beholder dem fra landflyet. Omdrejningstælleren er grøn fra 2100 til 2700.
- **Lyd:** tændingstonen er omdrejninger/60 × cylindre/2, og propelslagene er omdrejninger/60 × blade. Til det kommer propelspidsernes sus efter belastning, fartvind efter lufthastighed og vand efter sprøjt. Fra cockpittet tager kabinen toppen af. Lyden er regnet ud, så der er ingen lydfiler.
- **Lyd i cockpittet:** her falder overtonerne stejlere, og kabinen dæmper alt over ca. 300 Hz. Det er sammenlignet med en CC0-optagelse inde i en Cessna 172E (Freesound 322321 af JLWSound), som kun er brugt til sammenligning og ikke ligger i projektet. Under stigning er tonerne i optagelsen 82, 163 og 245 Hz, 89 % af energien ligger under 200 Hz, og tyngdepunktet er 127 Hz. Terne giver 82, 164 og 246 Hz, 86 % og 111 Hz.

Sammenlignet med Cessna 172P's pontontillæg (Edo 89-2000, 2220 lb), som ligger på manualslib.com:
- **Stigning:** 740 fod/min ved 64 KIAS ved havets overflade. Terne giver ca. 940 fod/min ved 58-66 kn, men hun er lettere, 750 kg mod 1007 kg.
- **Marchfart:** 92 KTAS ved 72 %. Terne giver 84 kn ved 75 % gas og 93 kn ved fuld gas.
- **Glidning:** 65 KIAS. Terne giver 65 kn og glidetal 8,4.
- **Løft:** 45-60 KIAS. Terne letter ved 46 kn med ét hak flaps og ved 50-53 kn uden flaps.
- **Glassy-landing:** ca. 200 fod/min synk.
Tillægget giver ikke startløbet i en tabel, der kan læses.

Kilder: FAA, *Seaplane, Skiplane, and Float/Ski Equipped Helicopter Operations Handbook* (FAA-H-8083-23), kapitel 1, 3 og 4 (pontoner, trin, pukkel, planing, marsvin, vejrhane, step turns, blankt vand og landinger). Typiske tal for en let skoleflyver på pontoner (startløb 240-360 m, stall 19-22 m/s, stigning 3-4 m/s).

## Rotorvinden på vandet
`assets/simulation/rotor-wash.js` (tal og fysik) og `assets/rotor-wash-view.js` (havets shader og sprøjtet).

- `TackRotorWash.set(id, {x, y, agl, thrust, collective, mass, speed, heading, radius, time, water})` hvert fysikskridt. `agl` er
  rotorskivens højde over vandet. Kilden udløber efter 0,5 s uden kald.
- Induceret fart `vi = sqrt(T/(2ρA))` (R22 i hover ca. 7,4 m/s). Fuld styrke under én rotordiameter, væk ved tre.
  Langs vandet er strålen hurtigst 1,75 rotorradier fra midten. Fart fremad lægger mønstret bagud og fjerner det
  ved ca. to gange `vi`.
- Vinden mærkes af alt, der læser `physics.windAt` (sejl, flag, røg, sprøjt, skrog). Vandet mærkes af alle skrog gennem
  samme vej som bådenes egne bølger.
- Kun én kilde tegnes ad gangen (den stærkeste). Collective virker gennem træk (`thrust`).

## Kendte forenklinger
- **Rotoren:** én skive uden enkelte bladslag. Indstrømningen er ens over skiven, og der er ingen blad-stall ved høj fart.
- **Halerotoren:** simpel impulsteori.
- **Huse:** kasser ud fra husfabrikkens fodaftryk med en anslået taghøjde.
- **Tage:** helikopteren kan ikke lande på tage uden for Faaborg.
- **Støv over land:** der kommer ingen støv fra rotoren.
