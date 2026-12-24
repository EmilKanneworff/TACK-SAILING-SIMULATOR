# Rapport: bådene mod virkeligheden (fase 6)

Skrevet 24. december 2026. Rapporten viser, hvad der var forkert, hvorfor, hvad der er rettet, og hvad der stadig mangler. Tallene kommer fra `scripts/optag-baade.cjs` og `tests/polar.test.js`. Kilderne står i [referencer.md](referencer.md), og den første fejlliste i [sammenligning.md](sammenligning.md).

## Karakterer

Skala 1-10, hvor 10 ligner virkeligheden helt. Karaktererne er et skøn ud fra optagelser i 6, 12 og 20 knob vind, holdt op mod videoer og fotos. Ingen sejler uden for projektet har bedømt dem.

| Båd | Kølvand | Vandkontakt og sprøjt | Fart og trim | Besætning | Skrog og detaljer | Hvorfor ikke højere |
| --- | --- | --- | --- | --- | --- | --- |
| Laserjolle | 8 | **7** | 8 | 8 | 8 | Under plan flyver der mest vand i læ. På fotoet af GBR ILCA 6 flyver det til begge sider |
| Racer 32 | 8 | **7** | 8 | **7** | 8 | Sprøjtet er mindre end på J/99 og Melges 32 i 25 knob vind. Fire i trapez, hvor den rigtige har omkring otte på kanten |
| Turbåd 43 | 8 | 8 | 8 | 8 | 8 | Agterskibet er smallere end på en Oceanis 43 |
| AC75 | 8 | 8 | 8 | 8 | 8 | Sprøjtet når nu op mod dækket som hos Luna Rossa, men tågen er mere ensartet end på video. Ingen offentlig farttabel at kontrollere mod |
| AC72 | 8 | 8 | 8 | 8 | **7** | På video er væggen af vand tættere, når et skrog rører havet. Sværdene er lige, hvor de rigtige er buede |
| M/F Lillebjørn | 8 | 8 | 8 | 8 | 8 | Ingen video af den rigtige færge |

**Under 8 efter tre runder:** Laserens og Racerens sprøjt når ikke op på fotoene af de vildeste øjeblikke. Spillets sprøjt følger skrogets fart mod vandet i netop den bølge, og optagelserne har roligere bølger end fotoene. Mere sprøjt ville kræve et tal uden fysisk grund, og det er fravalgt. AC-bådenes sprøjt blev lavet om efter en ny gennemgang af 15 billeder fra 9 videoer. Racer 32 beholder fire i trapez efter ejerens valg. AC72's sværd kræver en ny model af foilene.

## Før og efter

Venstre side er før, højre er efter. Samme vind, bølger, kurs og kamera. Skødet er sat, så båden sejler hurtigst muligt. Derfor krænger flere både mere på bidevind, end en besætning ville lade dem gøre.

| Laser | Racer 32 | Turbåd 43 |
| --- | --- | --- |
| ![Laser før og efter](billeder/laser.jpg) | ![Racer 32 før og efter](billeder/dinghy.jpg) | ![Turbåd 43 før og efter](billeder/yacht.jpg) |

| AC75 | AC72 | Lillebjørn |
| --- | --- | --- |
| ![AC75 før og efter](billeder/ac75.jpg) | ![AC72 før og efter](billeder/ac72.jpg) | ![Lillebjørn før og efter](billeder/ferry.jpg) |

Referencebillederne ligger ikke i projektet, fordi andre har rettighederne. Brug linkene i [referencer.md](referencer.md).

![AC75, AC72, Laser og Racer 32 i 20 knob vind](billeder/sproejt.jpg)

Sprøjt og spor i 20 knob vind. Til venstre før den sidste rettelse, til højre efter. Fra toppen: AC75, AC72, Laser og Racer 32.

## Fejl, årsag og rettelse

| Område | Fejl | Årsag | Rettelse |
| --- | --- | --- | --- |
| Trim | Racer 32 og turbåden løftede agterenden ved fart | Tyngdepunktet lå for langt fremme, og kun færgen fik hæktrim af sin egen bølge | Vægt og bølgetrim er regnet om. Racer 32 går nu med stævnen 1° oppe på slør i 12 knob |
| Kølvand | Lige, malede striber | Hvert spor blev tegnet for sig | Hele Kelvins bølgemønster og ét samlet skumspor, som rives i tråde |
| Stævnbølge og sprøjt | Næsten ingen vand ved stævnen | Skum afhang af bølgehøjden og ikke af, hvor hårdt skroget møder vandet | Sprøjt følger farten vinkelret på skroget (Wagner 1932) |
| Sprøjt i let vind | Racer 32 havde en svævende skumtot ved stævnen i 6 knob vind | Strålen blev forstærket, selv når stødet var for langsomt til at rive vandet løs | Strålen slipper først, når stødet er hurtigere end den bølge, skroget skubber foran sig |
| Vandet skar gennem skroget | Hav og skum kunne ses inde i båden | Masken dækkede kun den agterste halvdel af skrog med mange spanter | Samme maske for hav og skum, fordelt over hele skroget |
| Spejling | Kornet, firkantet mønster under sejlene | Grafikkortet valgte sløringen for hver blok på 2×2 pixels | Sløringen vælges direkte ud fra vindens krusninger (Cox og Munk 1954) |
| Fart | 15-30 % for langsom i let vind | For svage sejl og for høj bølgemodstand. Gamle målinger brugte også for lidt vind | Modstand efter ITTC og ORC, og nye tal for sejlene |
| AC75 og AC72 | Begge foils blev i vandet i 20 knob vind | Luvfoilen trak båden ned for at holde den oprejst | Besætningen åbner sejlets top, så luvfoilen kan slippe |
| AC75 fra stilstand | Lagde sig 52° over på "let" | Skødet var rigtigt til flyvning, men for stramt ved lav fart | Besætningen slækker, til hun flyver. Nu ca. 6° ved 70 % skøde |
| AC75 fra menuen | Spillet gik i stå | En værdi manglede i det første skridt. Fejlen opstod under dette arbejde og har ikke været udgivet | Rettet, og `tests/first-seconds.test.js` starter nu alle både på begge niveauer |
| AC75 slip skøder | Hun sejlede videre med næsten samme fart | Kun storsejlet blev sluppet. Fokken stod stadig trimmet og trak | Fokken slippes med. På 60° i 6 m/s falder farten fra 5,7 til 0,8 knob på 30 sekunder |
| Solglimt | Udtværede, beige pletter på vandet | Lys over hvidt blev klippet af, og solens små spejlinger blev tegnet som én flade | På Ultra regnes med rigtige lysstyrker, og glimtene kommer som enkelte gnister. Den samlede lysmængde er den samme |
| Bådens skygge | Båd og sejl kastede ingen skygge på vandet | Vandet brugte ikke skyggebilledet | Skyggen dæmper sollyset i vandet og fjerner glimtene. På Høj og Ultra |
| Foilernes sprøjt | En lav stribe, uanset om båden sejlede 25 eller 50 knob | Sprøjtets fart var et fast tal på højst 3,3 m/s, og for mange små prikker gjorde sporet kort | Farten følger nu bådens: 0,49 gange farten, regnet ud fra Hoerners modstand for sprøjt (1965). Skyen når op mod dækket ved 40 knob |
| Tåge og fine dråber | Al tåge faldt som sten | Luftens modstand manglede | Fine dråber synker med deres egen faste fart (Gunn og Kinzer 1949) og driver med vinden. Gælder alle både |
| Spor efter planende både | Grønt vand med pletter bag Laser og Racer 32, hvor videoerne viser et helt hvidt spor | Skumtegningen kunne højst dække 70 % af vandet | Skrog, der sejler fra deres egen bølge, pisker vandet helt hvidt. Kølbåde gør det i bølger, men ikke på fladt vand |
| Hav | For få skumtoppe | Skum begyndte først ved for meget vind | Dækning efter Monahan og O'Muircheartaigh (1980) |
| Besætning | Sad oven på spil, for højt eller frit i luften | Pladserne passede ikke til dækket | Nye stillinger på alle både, og AC-besætninger ved håndsving |
| Færgen | Kasseformet, gyngede i havn og drejede forkert i bak | Lige linjer, bølger inde i havnen og fejl i rorets retning | Buet linje, skrå stævn, roligt havnevand og rettet styring |

## Fart mod rigtige tal

Fart i knob på fladt vand. Vinden er i 10 meters højde. Hver celle er **spil / rigtig**.

| Båd | Vinkel | 6 knob | 12 knob | 20 knob |
| --- | --- | --- | --- | --- |
| Racer 32 | 60° | 6,3 / 6,8 | 7,9 / 7,9 | 8,2 / 8,3 |
| Racer 32 | 90° | 6,3 / 6,8 | 9,4 / 8,8 | 11,2 / 10,2 |
| Racer 32 | 150° | 5,0 / 5,2 | 8,3 / 8,3 | 14,3 / 14,3 |
| Turbåd 43 | 60° | 5,0 / 5,2 | 7,6 / 7,6 | 8,1 / 8,2 |
| Turbåd 43 | 90° | 5,1 / 5,6 | 7,8 / 8,1 | 8,5 / 8,9 |
| Turbåd 43 | 150° | 4,2 / 4,2 | 7,5 / 7,2 | 9,1 / 8,7 |

"Rigtig" er beregnede målebreve for Melges 32 og Sun Odyssey 439 ([ORC 2024](https://github.com/jieter/orc-data)). Laseren sejler 6,7 knob ved 60°, 7,1 ved 90° og 4,9 på læns i 12 knob vind. [Day 2017](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf) giver ca. 6,3, 7,4 og på fladt vand 5,2-5,5.

I 20 knob vind, som den vises i spillet, sejler AC75 45 knob på bidevind og 53 på halvvind. AC72 sejler 36 og 45. Færgen gør 7,2 knob ved 75 % gas.

## Billeder pr. sekund

Målt på en Apple M5 med 32 GB i Chrome 1440×900 med dobbelt opløsning, uden grænse fra skærmen. Tallet er det midterste af 400 billeder.

| Niveau | Turbåd på havet | AC75 på havet | Færge i Faaborg | Laser i havnen |
| --- | --- | --- | --- | --- |
| Lav | 476 | 323 | 625 | 435 |
| Mellem | 303 | 244 | 435 | 270 |
| Høj | 227 | 118 | 345 | 213 |
| Ultra | 114 | 97 | 164 | 103 |

Målet var 60 på normal og 30 på Ultra. Fysikken er den samme på alle niveauer. **Svage maskiner er ikke prøvet.**

## Test, hvor betingelserne er ændret

Bådene sejler anderledes nu. Derfor er disse test ændret med vilje:

- Optagne sejladser i `tests/fixtures` er optaget igen, fordi kræfterne er nye.
- Reb, trapez og rotation måler nu de nye sejl og den nye modstand.
- Roret holdes længere i test af flåde, hav, touch og opretning, fordi det er finere.
- Læg bi med Racer 32 prøves i 6 og 9 m/s i stedet for 11. I 11 m/s driver hun 2,3 knob med fulde sejl.
- Beskeden om vind fra broen prøves med turbåden i 18 m/s. AC75 rører altid bunden først på det sted.

## Kendte mangler

- **Racer 32:** 13-18 % for hurtig på 90-110° i 20 knob vind. På "let" sætter besætningen ikke gennaker over ca. 18 knob vind. Rigtige både gør det i 18-28 knob. En højere grænse blev prøvet, men stævnen gik 2° ned.
- **Laser:** taber mere fart i vendinger end før og går hurtigere op i vinden, hvis man hænger for lidt på "svær".
- **Turbåd 43:** Code 0 og spiler bruger ældre tal. Agterskibet er ikke gjort bredere.
- **AC75:** kommer langsomt i gang, hvis skødet er over ca. 90 %. Slæk først.
- **AC72:** lige sværd. Vingen kan skære gennem besætningen i læ, når den er helt slækket.
- **Alle:** skroget synker ikke ned i sin egen bølge, og den tegnede stævn stikker lidt dybere end fysikkens.
- Udstyrets mangler står i [udstyr.md](udstyr.md).

## Ikke kontrolleret

- Vinden i videoerne er et skøn.
- Vendinger, bomninger og acceleration har ingen kilde med tal.
- Ingen video af den rigtige Lillebjørn er fundet.
- Spillet er kun prøvet i Chrome på én hurtig Mac.
