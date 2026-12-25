# Analyse: spillet mod rigtige både

Skrevet 24. december 2026. Fase 1-3: spillet er målt og sammenlignet, og **ingen spilkode er rettet** på grund af analysen.

- **Spil:** den udgivne version (`053a85c`) på niveau Høj. Optagelserne ligger i [foer/](foer/): ét ark og fem film pr. båd og tallene i [tal.json](foer/tal.json).
- **Virkelighed:** videoer på YouTube, set i Chrome billede for billede, og fotos. Billederne er lagt ved siden af spillet i samme vinkel, men ligger ikke i projektet, fordi andre har rettighederne.
- **Set / antaget:** Alt i kolonnen "Virkelighed" er set på billedet. Vind og fart i videoerne er skøn.

## Bådene

Mål på vandlinje og dybgang er taget på den flydende båd i spillet. Kilder står i [kortlaegning.md](../docs/kortlaegning.md).

| Båd | Længde / vandlinje | Bredde | Dybgang | Vægt | Skrog | Fart i 6 / 12 / 20 knob vind (halvvind) | Mangler eller afviger |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Laserjolle | 4,23 / 3,67 m | 1,37 m | 0,95 m | 143 kg | Planende | 4,6 / 7,9 / 10,5 kn | Sejler 75 kg, den rigtige model bruger 80-85 kg |
| Racer 32 | 9,75 / 8,93 m | 3,10 m | 2,12 m | 2.034 kg | Planende med køl | 7,1 / 10,1 / 12,6 kn | 320 kg besætning mod 629 kg. Fire i trapez er ejerens valg |
| Turbåd 43 | 13,10 / 12,52 m | 4,05 m | 2,07 m | 9.600 kg | Deplacement | 5,5 / 7,8 / 8,2 kn | Agterspejlet er for smalt |
| AC75 | 20,7 / 16,3 m | 5,0 m | ca. 3 m | 6.900 kg | Foilbåd | 5,2 / 43 / 53 kn | Stort forsejl og lille storsejl. Vandlinjen er ikke skrevet ind |
| AC72 | 22 / 20,4 m | 14 m | ca. 3,3 m | 6.900 kg | Flerskrog, foiler | 7,9 / 24 / 30 kn | Vinge 205 m² mod ca. 260. Lige sværd. Dybgang op til 4,4 m i virkeligheden |
| M/F Lillebjørn | 12,5 / 12,38 m | 4,23 m | 2,28 m | 22.545 kg | Deplacement, én skrue | 4,9 / 6,7 / 8,4 kn ved 35 / 65 / 100 % gas | 25 cm for dyb. Vægten er et skøn |

## Hvad der allerede virker

Hækbølgerne har været forsøgt forbedret flere gange. Målt på fladt vand passer selve bølgerne nu med fysikken:

| Båd | Fart | Froude-tal | λ = 2πV²/g | Afstand mellem kamme i spillet | Bølgernes energi mod bølgemodstanden |
| --- | --- | --- | --- | --- | --- |
| Laser | 4,1 kn | 0,35 | 2,9 m | 2,8 m | 100 % |
| Racer 32 | 6,2 kn | 0,34 | 6,5 m | 6,3 m | 88 % |
| Turbåd 43 | 6,3 kn | 0,29 | 6,6 m | 6,1 m | 58 % |
| Turbåd 43 | 8,1 kn | 0,38 | 11,2 m | 11,3 m | 90 % |
| Færge | 8,5 kn | 0,41 | 12,1 m | 11,5 m | 63 % |

Energien er lagt sammen fra 1,1 til 4 bådlængder bag båden. Resten går i virkeligheden til brydende vand og skum, men andelen er ikke kontrolleret mod en kilde. Ved 4,9 knob holder færgens bølger kun 11 % af energien, og det er for lidt.

**Derfor er det ikke bølgernes størrelse, der først og fremmest er forkert. Det er skummet, spejlingen og kontakten med skroget.**

## Fælles fejl

| Nr. | Fejl | Virkelighed (link + tid) | Mit spil | Årsag (fil/funktion) | Løsning | Prioritet |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | Båden spejler sig næsten ikke | [Lillebjørn på stille vand](https://www.faergejournalen.dk/Oe_faerger/visbillede.php?billede=lillebjoern_1188.JPG): hele skibet ses i vandet, med det orange tag | En mørk, sløret plet under båden | `bind` og `reflect` i `assets/hull-water.js`: spejlbilledet indeholder kun skrog og sejl, ikke styrehus, tag, ræling og folk. Skroget er tegnet for mørkt | Hele båden i spejlet med rigtigt lys, og mindre sløring i stille vand | 1 |
| F2 | Kølvandet er spredte pletter | [Bjørnø-færgen](https://www.youtube.com/watch?v=QFB0_gbI6ME) 0:08: to krøllede, hvide bånd med mørkt vand imellem og kogende skum ved hækken. [Neo 430](https://www.youtube.com/watch?v=hliyqbeG85U) 1:53: én smal, sammenhængende bane | Færgen har én lys sky i midten. Turbåden har løse totter | `track` og `foamPaths` i `assets/hull-water.js` og skumtegningen i `index.html` | Tæt skum ved hækken, som bliver til tråde med alderen. Bånd dér, hvor vandet slipper hjørnerne | 1 |
| F3 | Stævnbølgen mangler hvidt vand | [Lillebjørn forfra](https://www.faergejournalen.dk/Oe_faerger/visbillede.php?billede=lillebjoern_1193.JPG): hvidt overskæg fra stævnen. [Oceanis 43](https://commons.wikimedia.org/wiki/File:Beneteau_Oceanis_43_sailboat_%27Sailfin%27_(8673647450).jpg): stor brydende bølge | Næsten intet ved 7,7 knob på stille vand | `sample` i `assets/hull-water.js`: skummet begynder 10 % agten for stævnen og følger bølgehøjden, ikke trykket mod stævnen | Brydende bølge fra selve stævnen ud fra fart og stævnens vinkel | 1 |
| F4 | Hækbølgen er glat som glas | Bjørnø-færgen 0:08: ryggene er ru og fulde af små bølger | Store, blanke pukler | Vandets små krusninger i `index.html` ændres næsten ikke af kølvandet | Ru vand i sporet, glattere felt lige uden for | 1 |
| F5 | Vandet er for smaragdgrønt | Bjørnø-færgen 0:08 og 0:30, fra stedet spillet foregår: mørkt grågrønt. Fotoet af Lillebjørn i blæst: dybt blåt | Klar, lys grøn, især ovenfra | Faste farver i vandets tegning i `index.html` (`waterNear`, `sunlit`) | Farve efter himlen og Østersøens vand. Tre bud, så ejeren vælger | 2 |
| F6 | Mørkt bånd ved horisonten | [INEOS fra luften](https://commons.wikimedia.org/wiki/File:C.GREGORY-INEOS_BRITANNIA_20240516_DJI_0719.jpg): jævn overgang helt ud | Tydelig kant et par hundrede meter ude | `waterOptics` og `sunGlint` i `index.html`: solens genskin slukkes, og en enklere tegning tager over | Samme lys på begge sider af grænsen | 2 |
| F7 | Kølvand påvirker ikke andre både | Ikke set på video. Kendt fra sejlads | Kun vindlæ virker mellem bådene | `physics.js` læser ikke bølgerne fra `hull-water.js` | Kølvandet lægges i den fælles bølgehøjde, også i multiplayer | 2 |

## Laserjolle

| Område | Virkelighed (link + tid) | Mit spil (billede) | Forskel | Årsag | Løsning | Prioritet | Nu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hækbølge | [Gust Response](https://www.youtube.com/watch?v=FzP396MXtgo) 0:15: ru, mørk kam og to rygge | [Ark](foer/ark-laser.jpg), række 1 | Form passer, men overfladen er blank | F4 | F4 | 1 | 6 |
| Bovbølge og sprøjt | [GBR ILCA 6](https://commons.wikimedia.org/wiki/File:GBR_ILCA_6_dinghy_racing_in_Waymouth_Bay.jpg): vifte til begge sider i dækshøjde | Række 3 | Kun i læ og agter, og for lavt | Ikke fundet helt. `SailingSpraySheet.launch` regner allerede begge sider ud fra farten ind mod skroget. Bølgerne i optagelsen kan være for rolige | Mål farten ind mod bunden i korte, stejle bølger, før noget rettes | 1 | 5 |
| Kølvand | [Extreme sailing laser](https://www.youtube.com/watch?v=v9-ZjYkzSxc) 0:20: smalt, helt hvidt | Række 3 | Passer nogenlunde. Ender for hurtigt i sving | F2 | F2 | 2 | 6 |
| Vandlinje | GBR ILCA 6: vandet løfter sig op ad siden | Række 1 og 5, nederste vinkel | Hård, tør kant uden spejling | F1 | F1 | 1 | 4 |
| Trim og krængning | [British Sailing Team](https://www.youtube.com/watch?v=jOmy2J3SU8Q) 1:50: næsten flad, sejleren hænger med strakte ben | 5° i 10 knob, 11° i 16 knob ved bedste skøde | Krængning passer i let vind. Sejleren sidder foldet | `crewPose` i `boats.js` | Strakt hængestilling | 2 | 6 |
| Fart, sving, bremsning | Ingen video med tal | 7,9 til 3,3 kn i fuldt sving på 6 s | Kan ikke afgøres | – | – | 3 | 6 (antaget) |
| Vind og bølger | Extreme sailing laser 1:26 | Kæntrede i 21 knob med fast skøde og enkel autopilot | Testens styring kan være årsagen | Undersøges | – | 2 | 6 (antaget) |

## Racer 32

| Område | Virkelighed (link + tid) | Mit spil (billede) | Forskel | Årsag | Løsning | Prioritet | Nu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hækbølge | [Melges 32](https://commons.wikimedia.org/wiki/File:Syc_usmelges32na_1.jpg): bredt, ujævnt hvidt bælte | [Ark](foer/ark-dinghy.jpg), række 2 | Smal stribe med huller | F2, F4 | F2, F4 | 1 | 5 |
| Bovbølge og sprøjt | [J/99](https://www.youtube.com/watch?v=LVnT3kpa2og) 0:50: skum langs hele siden | Række 3 | Kun små klatter | F3 | F3 | 1 | 5 |
| Vandlinje | Samme | Række 1, nederste vinkel | Hård kant, ingen spejling | F1 | F1 | 1 | 4 |
| Trim og krængning | Melges 32: ca. 20-25° (skøn), otte på kanten | 30° ved hurtigste skøde i 16 knob. 42° ved hårdt skøde | Krænger for meget | For lidt vægt på kanten, og på "let" slækker eller reber besætningen ikke af sig selv (`physics.js`) | Besætningen slækker og fladgør sejlet på "let" | 2 | 5 |
| Medvind | J/99 0:50: gennaker i 25-30 knob | Ingen gennaker over ca. 18 knob | Mangler | `maxWind` i `boats.js` og `sp.unsafe` i `physics.js` | Hæv grænsen, når stævnen kan holdes oppe | 2 | 5 |
| Fart, sving, bremsning | ORC-tal | 10,2 til 5,7 kn i fuldt sving | Var 15 % for hurtig på halvvind i 20 knob, nu 10 % | `easedJib` i `physics.js`: fokken manglede modstand uden for skinnen | Modstand efter ORC VPP 2023, tabel 5.4 | 2 | 8 |

## Turbåd 43

| Område | Virkelighed (link + tid) | Mit spil (billede) | Forskel | Årsag | Løsning | Prioritet | Nu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hækbølge og kølvand | [Neo 430](https://www.youtube.com/watch?v=hliyqbeG85U) 1:53: én smal, hvid bane | [Ark](foer/ark-yacht.jpg), række 2 | Spredte totter over et bredt felt | F2 | F2 | 1 | 5 |
| Bovbølge | [Oceanis 43](https://commons.wikimedia.org/wiki/File:Beneteau_Oceanis_43_sailboat_%27Sailfin%27_(8673647450).jpg) | Række 3 | For lille | F3 | F3 | 1 | 5 |
| Vandlinje | [Oceanis 41.1](https://www.youtube.com/watch?v=QQspNBrVs5o) 0:15: hvid kant og mørkt spejl | Række 5, nederste vinkel | Skarp, tør kant | F1 | F1 | 1 | 4 |
| Trim og krængning | [Oceanis 45](https://www.youtube.com/watch?v=U2kJOASlpBw) 0:06: vandret | 0,3-0,8° med stævnen nede, 30° i 16 knob | Krænger mere end en turbåd plejer (antaget: der rebes) | Intet automatisk reb på "let" | Besætningen reber | 2 | 6 |
| Skrogform | Oceanis 43: bredt, rundt agterspejl | Række 1 | Smal, kantet hæk | `hullSections` i `boats.js` | Bredere og rundere agterskib, ny vandlinjebredde | 1 | 5 |
| Fart, sving, bremsning | ORC-tal | 7,8 til 6,4 kn i sving | Fart passer inden for 9 % | – | – | 3 | 8 |

## AC75

| Område | Virkelighed (link + tid) | Mit spil (billede) | Forskel | Årsag | Løsning | Prioritet | Nu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Spor | [INEOS fra luften](https://commons.wikimedia.org/wiki/File:C.GREGORY-INEOS_BRITANNIA_20240516_DJI_0719.jpg): to lange, hvide striber på vandet | [Ark](foer/ark-ac75.jpg), række 2 | Tågen dækker, men striben på vandet er svag og tågen ender brat | `updateStrutSheets` i `index.html` | Tæt skum på vandet under tågen, som toner ud | 1 | 6 |
| Sprøjt | [Luna Rossa](https://www.youtube.com/watch?v=jTNv_p5_qxY) 0:56 | Række 2-3 | Højde og længde passer | – | – | 3 | 8 |
| Flyvning | Luna Rossa 0:56: vandret | 1,8° stævn op | Lidt for meget | `flightPitch` er sat til 1,5° i `boats.js` | Undersøg, om foilerne bærer ved 0-1° | 2 | 7 |
| Skrog og sejl | Luna Rossa 0:56: bred, næsten firkantet top | Række 1-3 | Trekantet storsejl, for stort forsejl, ens grønt skrog | `boats.js`: 165 + 65 m² mod 145 + 90 m² og `updateSailGrid` | Rigtig form på sejlets top og rigtige arealer | 1 | 5 |
| Sving og bremsning | [ETNZ](https://www.youtube.com/watch?v=CTrBGgmPXJw) 0:47 | 42 til 26 kn i sving, begge foils i vandet | Ingen tal at måle mod | – | – | 3 | 7 (antaget) |

## AC72

| Område | Virkelighed (link + tid) | Mit spil (billede) | Forskel | Årsag | Løsning | Prioritet | Nu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Spor og sprøjt | [AC72](https://www.youtube.com/watch?v=VHbyZrF6ehA) 1:00: sprøjtevæg ved læfoilen og hvidt felt bagved | [Ark](foer/ark-ac72.jpg), række 3 | Smallere og lavere | `updateStrutSheets` | Sprøjt efter foilens last | 1 | 6 |
| Flyvehøjde | [ETNZ](https://commons.wikimedia.org/wiki/File:AC72_New_Zealand_Aotearoa_San_Francisco_01.jpg): lange ror og foiler, ca. 1 m luft | Række 2 | Lavere, korte ror | `boats.js`: dybgang 3,3 mod 4,4 m | Rigtige længder | 2 | 6 |
| Vinge og fok | ETNZ: bred top, stor fok | Række 1-3 | Spids top, smal fok | `boats.js`: 205 mod 260 m² | Rigtigt areal og form | 1 | 5 |
| Foiler | AC72 1:00: buede | Lige | Forkert form | `foils.js`, kendt mangel | Buede sværd | 2 | 5 |
| Fart, sving | [Wikipedia](https://en.wikipedia.org/wiki/AC72): 44 kn i 15,8 knob vind | 24 kn i 12 knob, 30 i 20 knob på halvvind med mit skøde. 45 kn ved bedste skøde i 20 knob | Afhænger meget af skødet | Undersøges | – | 2 | 6 |

## M/F Lillebjørn

![Lillebjørn før og efter](efter/ferry.jpg)

Til venstre den udgivne version før rettelserne, til højre nu. Øverst i frisk vind, i midten på stille vand, nederst set agterud fra hækken. "Nu" viser karakteren før og efter.

| Område | Virkelighed (link + tid) | Mit spil (billede) | Forskel | Årsag | Løsning | Prioritet | Nu |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kølvand og propelvand | [Bjørnø-færgen](https://www.youtube.com/watch?v=QFB0_gbI6ME) 0:08 (videoen viser ikke skibets navn) | [Ark](foer/ark-ferry.jpg), række 2-3 | Én lys sky i stedet for to krøllede bånd | F2 | Rettet: skummet tegnes i et kort, som skruen, hækken og stævnen skriver i, og det rives i to bånd | 1 | 5 → 7. Båndene er der, men skummet står skarpere og hvidere end på videoen |
| Bovbølge | [Forfra](https://www.faergejournalen.dk/Oe_faerger/visbillede.php?billede=lillebjoern_1193.JPG) og [i blæst](https://www.faergejournalen.dk/Oe_faerger/visbillede.php?billede=lillebjoern_1994_02.jpg) | Række 2 | Intet hvidt overskæg på stille vand | F3 | Rettet: vandet brydes ved stævnen og falder ned langs siden | 1 | 4 → 7. Overskægget er der, men klumperne er lidt for ens |
| Bølge langs siden | Samme: næsten lige vandlinje | Række 3 | Dyb dal midtskibs, så den røde bund ses foran | `wakeWaves` og `sample` i `hull-water.js`. Det tegnede skib synker ikke ned i sin egen bølge | Rettet: bølgen dæmpes efter skrogets form, og skibet følger den | 1 | 5 → 8 |
| Vandlinje | [Fra siden](https://www.faergejournalen.dk/Oe_faerger/visbillede.php?billede=lillebjoern_1188.JPG): fuld spejling | Række 1 | Ingen spejling | F1 | Rettet: F1 | 1 | 3 → 7. Skibet spejler sig, men spejlingen er mørkere end på fotoet |
| Skrog | Samme | [Ark](foer/ark-ferry.jpg), række 4, nederste vinkel | **Revne i stævnen**, hvor man ser ind i skibet | `shell` i `assets/ferry-model.js`: de to sider er ikke syet sammen forrest | Rettet: hele skroget er bygget om efter fotos, og stævnen er lukket | 1 | 6 → 8 |
| Fart, sving, bremsning | 8,5 kn målt med AIS | 8,4 kn. 7,5 til 4,0 kn på 6 s med fuld bak | Farten passer | – | X bremser nu med mere kraft og stopper skibet på 9-13 s. Før tog det 16-31 s | 3 | 8 |

## De 10 vigtigste

1. Båden spejler sig ikke (F1)
2. Kølvandet er pletter, ikke bånd (F2)
3. Stævnbølgen mangler hvidt vand (F3)
4. Kølvandets overflade er for glat (F4)
5. Færgen: revne i stævnen og for dyb bølgedal langs siden
6. Vandets farve og båndet ved horisonten (F5 og F6)
7. Turbådens hæk er for smal og kantet
8. Sejlene på AC75 og AC72 har forkert form og areal
9. Racer 32 og turbåden krænger for meget, fordi besætningen hverken slækker eller reber på "let"
10. Kølvand påvirker ikke andre både (F7)

## Ikke kontrolleret

- Sving, bremsning og acceleration har ingen rigtige tal at måle mod.
- Karaktererne er skøn ud fra billeder. Ingen sejler uden for projektet har bedømt dem.
- Billeder pr. sekund er ikke målt igen. De seneste tal for den samme version står i [rapport.md](../docs/rapport.md).
