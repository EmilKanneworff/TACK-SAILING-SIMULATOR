# Rapport: bådene mod virkeligheden (fase 6)

Skrevet 24. december 2026 og ført ajour 25. december efter runden med de 15 forskelle. Rapporten viser, hvad der var forkert, hvorfor, hvad der er rettet, og hvad der stadig mangler. Tallene kommer fra `scripts/optag-baade.cjs` og `tests/polar.test.js`. Kilderne står i [referencer.md](referencer.md), og den første fejlliste i [sammenligning.md](sammenligning.md).

## Karakterer

Skala 1-10, hvor 10 ligner virkeligheden helt. Karaktererne er et skøn ud fra optagelser i 6, 12 og 20 knob vind, holdt op mod videoer og fotos. Ingen sejler uden for projektet har bedømt dem.

| Båd | Kølvand | Vandkontakt og sprøjt | Fart og trim | Besætning | Skrog og detaljer | Hvorfor ikke højere |
| --- | --- | --- | --- | --- | --- | --- |
| Laserjolle | 8 | **7** | 8 | 8 | 8 | Under plan flyver der mest vand i læ. På fotoet af GBR ILCA 6 flyver det til begge sider |
| Racer 32 | 8 | **7** | 8 | **7** | 8 | Sprøjtet er mindre end på J/99 og Melges 32 i 25 knob vind. Fire i trapez, hvor den rigtige har omkring otte på kanten |
| Turbåd 43 | 8 | 8 | 8 | 8 | 8 | Agterskibet er smallere end på en Oceanis 43 |
| AC75 | 8 | 8 | 8 | 8 | 8 | Sprøjtet når nu op mod dækket som hos Luna Rossa, men tågen er mere ensartet end på video. Ingen offentlig farttabel at kontrollere mod |
| AC72 | 8 | 8 | 8 | 8 | **7** | På video er væggen af vand tættere, når et skrog rører havet. Sværdene er lige, hvor de rigtige er buede |
| M/F Lillebjørn | **7** | **7** | 8 | 8 | 8 | Skummet står skarpere og hvidere end på videoen fra Bjørnø-færgen, og skibets spejling er for mørk. Målt mod flere fotos end i første runde, derfor lavere tal end før |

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
| Hav | Bølgerne var for lange og for flade til farvandet, så bådene kunne ikke surfe på dem | Længden fulgte åbent hav, hvor vinden har langt at løbe | Højde, længde og spredning følger COWI's beregnede bølger i Faaborg Fjord. Turbåden rider nu op til 7,7 s på en bølge i 13 m/s, før 3,7 s |
| Skumtoppe | Hvide toppe i let vind | En formel, der også gav skum i 3 m/s | Dækning efter [Callaghan m.fl. 2008](https://data-ww3.ifremer.fr/BIB/Callaghan_etal_GRL2008.pdf): intet skum under 3,7 m/s |
| Fart, der ikke kunne ses | Båden så ud til at ligge stille ved 2 knob | Bølgerne fra en langsom båd er kortere end havets net kan bære | De tegnes som fine krusninger i vandets overflade efter Kelvins bølgemønster (`slow-wake.js`) |
| Laserens skrog | For kort vandlinje, for fladt og med dækket i forkert højde | Målene var skønnet | Skroget følger et scannet, rigtigt skrog ([Day 2017](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf)) i både fysik og billede |
| Anker | Tog 1-4 minutter at få hjem, og man så ikke, hvad det lavede | Spillet i samme tempo som et rigtigt ankerspil | Hjemme på 11-34 s efter ejerens valg, 7-10 gange så hurtigt som i virkeligheden. Et sidebillede viser line og bund |
| Fendere | Gjorde ingen forskel | Stød blev regnet ens hele vejen rundt | En fender virker, hvor den hænger. Turbåden mod kajen i 2 knob: 131 kN uden og 45 kN med |
| Besætning | Sad oven på spil, for højt eller frit i luften | Pladserne passede ikke til dækket | Nye stillinger på alle både, og AC-besætninger ved håndsving |
| Færgen | Kasseformet, gyngede i havn og drejede forkert i bak | Lige linjer, bølger inde i havnen og fejl i rorets retning | Buet linje, skrå stævn, roligt havnevand og rettet styring |
| Sammenstød | Hurtige både sejlede ind i kaj, bro, pæle og andre både, og nogle røg højt op i luften | Alt fast var tynde streger med en fjeder, og hver båd var én oval set fra oven | Kaj, dæk, pæle, sten, både og bil har nu deres egen form, og hele båden tæller: skrog, køl, ror, mast, bom, vinger og foils. Af 2.327 prøver kommer ingen mere end 34 cm ind i noget. Før var det over en halv meter i 706 af 2.335 |
| Siddende fast | En båd uden motor kunne hænge ved en bro eller en kyst, til man startede forfra | Vinden kunne ikke trække hende fri, og ingen ombord gjorde noget | Besætningen skubber hende fri, og følgebåden trækker foilbådene. Med pålandsvind kom man fri i 8 af 36 prøver, nu i alle 36 |
| Høje bølger ved kaj | Mast, bom og vinge blev trykket ned gennem stenene | Kajen kunne kun skubbe sidelæns på en mast, der lå ned | De hviler ovenpå og glider af. I 139 prøver med 11 både, 15 m/s vind og 1 meter bølger er det dybeste faldet fra 1,99 til 0,40 m (målt i de nye bølger) |
| Skiff 49 i vendinger | Hun fik et spark på op til 4,5 m/s, hver gang de to skiftede side | Kroppene blev spejlet på ét billede midt i båden. De to vejer mere end båden, så den blev kastet den modsatte vej | De går ind, over og ud i én bevægelse. Det største ryk er 0,4 m/s |

## Femten forskelle fra virkeligheden

Runden 25. december. Ni scener blev taget fra rigtige film og stillet op med samme kamera, vind og sol i spillet. De 15 tydeligste forskelle blev rettet én ad gangen, og hver rettelse er set efter fra samme vinkel. Ord som "målt" gælder spillets egne tal, eller lys og farve aflæst på billedet.

| Nr. | Forskel | Årsag i spillet | Rettelse | Ligner stadig ikke |
| --- | --- | --- | --- | --- |
| 1 | Små krusninger manglede i let vind | De korteste bølger blev tegnet halvt så stejle, som Cox og Munk (1954) har målt | Krusninger, der flytter sig, med den målte stejlhed | Tæt på: kontrast 6,6 mod filmens 9,8 % |
| 2 | Bovbølgen var for lille og tynd | Vandet blev kastet op, men faldt ikke over, og højden var kun en fjerdedel af, hvad farten kræver | Bølgen vælter over og følger skrogsiden, og hvor vandet falder ned, bliver det liggende som to brede hvide arme bag båden. Hvor skroget møder vandet, står den så højt, som et skrog med den form rejser den ved den fart (Noblesse m.fl. 2008: 2,2/(1+F) gange V² tan a/(g cos a)) | Der flyver stadig færre løse dråber end på fotoet |
| 3 | Skroget lå oven på vandet | Vandet stod stille ved stævnen | Vandet løfter sig, bryder og efterlader våd kant | For lidt tyndt skum bag den første bølge |
| 4 | Vandet var næsten sort | Halvdelen af himlens lys forsvandt i billedets lyskurve | Himlen spejles i de små bølger. Ejeren valgte den mørke farve | Rigtigt vand er lysere i gråvejr |
| 5 | Skumtoppe som løse pletter | Skum fulgte et mønster og ikke bølgerne | Skum opstår, hvor en kort bølge brækker, og dækker det, [Callaghan m.fl. 2008](https://data-ww3.ifremer.fr/BIB/Callaghan_etal_GRL2008.pdf) har målt. Skummet bliver liggende på vandet og tynder ud, mens bølgen løber videre | På lav grafik følger skummet bølgen |
| 6 | Bådene vippede for hurtigt | Vandet, skroget flytter med sig, vejede ingenting | Hver skive af skroget bærer og kaster sit eget vand. Turbådens vip tager 2,1 s mod 1,4, Laserens 1,1 mod 0,7 | Foilbådene vipper på den gamle måde |
| 7 | Kølvandet var for kort | Foilernes luft og færgens spor blev tegnet som korte bånd | Lang, hvid stribe efter foilerne, og færgens spor følger svinget | Sporet efter AC75 er bredere på film |
| 8 | Havnen spejlede ikke | Småbølgerne i havnen var for korte og matte | Bølger på en tredjedel meter, som 100 meter vand i 3 m/s giver. Kontrasten ved Lillebjørns kaj er 7,4 mod fotoets 9,7 % og var 5,4 | Masterne er mindre skarpe |
| 9 | Sejlene var flade og ens oplyst | Himlens lys blev talt med to gange, og sejlene var skåret for fladt | Lys side, skyggeside, svagt lys igennem og tal, der anes spejlvendt. Dybden er 13,5 % | Laserens og Racerens sejl er nu dug, der flyttes af vinden. De andre bådes sejl regnes stadig efter en tabel |
| 10 | Besætningen lignede dukker | Alle brugte samme stilling og stod i trapez på læns | De sidder tæt, hver på sin måde, og rykker ind på læns | Ansigter og hænder er enkle |
| 11 | Et vindstød kunne ikke vælte Racer 32 | Gasten slækkede selv, også på "svær" | På "svær" holder han skødet, til spilleren slækker. Et stød fra 9 til 15 m/s lægger båden ned på 5,4 s, J/70 på film 5,6 s | Hun lægger sig 59-81° ned, mod 45-60° på film |
| 12 | Laserens vending uden rul | Den automatiske sejler ville holde båden flad | Han hænger ud, til bommen er ovre. 22° rul mod 2,5° | Sejlet blafrer ikke, og hun retter sig for hurtigt op |
| 13 | Både i havn stod helt stille | Ingen tove og intet at rykke i | Tove til pullert, ring eller pæl, som hænger efter deres længde | Kajen er tom, og bådene ligger 3-4° skævt |
| 14 | Vindstød kunne ikke ses på vandet | Mønsteret var for bredt og svagt | Mørke, krusede felter følger det vindfelt, som sejlene mærker | Felterne er svagere end på film |
| 15 | Dækket var tomt og tørt | Intet løst grej og ingen spor af vand | Tove i bunker, våde pletter og lys fra vandet på skroget | Ingen tasker, og tøjet bliver ikke vådt |
| 16 | Laserens sejler lå fladt med hånden ved ansigtet | Kroppen fulgte kun rælingen, og hænderne havde intet at holde i | Strakte ben, ryggen bagud, hovedet oppe og hænderne om rorpind og skøde, målt på film | Fingrene lukker ikke helt om rorpinden |
| 17 | Skummet lå som strøet salt i kuling | Vinden flyttede skummet, men samlede det ikke | Fra ca. 12 m/s samles det gamle skum i tynde tråde langs vinden, som [vindstyrke 7 og 8](https://www.weather.gov/media/marine/SeaState.pdf) beskrives | Fygende vand fra toppene mangler |
| 18 | Hele kølvandet var ét skumtæppe, når båden planer | Skummet bag hækken blev tegnet i skrogets fulde bredde | To tykke arme udenfor, mørkt vand bag hækken og en smal stribe fra hver side, som på film af J/99 og J/70 | Armenes yderkant er for lige |
| 19 | Skyerne var fulde af firkanter | Himmelbilledet var pakket for hårdt | Lavet om fra originalen i samme størrelse. På "mellem" og op hentes et skarpere billede, når spillet er i gang | Skyerne står stille |
| 20 | Øerne var en grøn bræmme med tilfældige træer | Skove, marker og hegn var fundet på, og fjerne træer svævede | 615 skove, 506 marker og 2086 hegn ligger, hvor OpenStreetMap har dem. Skovene giver læ på vandet, og stranden er en smal, stenet kant | Træernes højde og markernes farver er skøn |
| 21 | Træerne i havnene var glatte kugler | De lå fast i havnens model med fire kugler hver | Samme løvkrone som på øerne, med blade i lys og skygge | Ingen grene at se |
| 22 | Et skur dækkede for færgen ved start | Kameraet hang lavt over kajen bag hende | Over land stiger kameraet og ser ned forbi kajen | |
| 23 | Laserens stævn sendte damp op | Alle dråber var ens og sprøjtede som fra en stor båd | Få, tunge dråber, der falder ud til siden og tilbage i vandet | Færre løse dråber end på film |
| 24 | De korte bølger lå i lange, lige rækker | De løb næsten alle samme vej, og himlens spejling var lige lys overalt | De korte bølger spredes til siderne, og det spejlede lys falder af mod horisonten | Enkelte brede flader er stadig for glatte |
| 25 | Både lå skævt og langt fra kajen, når de var fortøjet | Linerne blev halet til deres længde ved ankomsten | Hver line hales, til den passer til en båd, der ligger langs kajen | Turbåden ligger 3° skævt ved én plads i Faaborg, og AC-bådene er for brede til pladserne |
| 26 | Kajerne var tomme | Der var kun huse og biler | Mennesker, cykler, tov og kasser i alle tre havne. De to laveste grafikniveauer har dem ikke | De går ikke omkring |
| 27 | Både og biler i havnen var kantede klodser | Bådene var trukket op af få, lige flader, og bilerne var kasser | Bådene har runde sider, rund hæk og afrundede kahytter. Bilerne har karrosseri, hjul, ruder og tag | Alle biler har samme form |
| 28 | Propelvandet var bølger og skum oven på vandet | Effekten var tegnet på overfladen og vidste ikke, hvor propellen sad | Strømmen starter ved propellen i dens rigtige dybde, bliver bredere og langsommere og stiger op. Hvor den når op, løfter den vandet i runde kupler med blank midte og skum i kanten. Bobler gør vandet lysere. Styrken følger omdrejninger, propelstørrelse, dybde og fart | Fortøjede både i havnen bliver ikke skubbet. På de laveste niveauer flyder skumtrådene ikke med. Laveste niveau har kun flade skiver ved færgen |
| 29 | De andre både med motor havde ingen strøm nedefra | Deres propelvand var hvirvler tegnet på overfladen, og sejlbådenes motor havde næsten intet | De bruger samme fysik med deres egne propeller. Jetskien har en stråle. Strømmen skubber til andre både, bøjer og skum | Bølgerne fra strømmen er tegnet og ikke regnet som vand |
| 30 | Vandet lignede brosten i let vind | De korte bølger havde samme skarpe toppe, uanset hvor svag vinden var | Toppene er nu kun så skarpe, som vinden gør dem | Set lige ovenfra kan man ane et vævet mønster |
| 31 | Krusningerne bag en langsom båd var lige streger | De tog ikke hensyn til de andre bølger | De bøjes og brydes af de korte bølger | |
| 32 | Bjælken dækkede vandet bag færgens hæk | Kameraet hang for tæt på hende | Det trækker sig tilbage, når der er gas på, og kommer ind igen i neutral | |
| 33 | Skummet i skruevandet lå som løse prikker | Hver prik blev tegnet for sig, uden noget imellem | Tæt skum hænger sammen i bløde folder, der følger trådene i vandet | |
| 34 | To ens hvide striber fulgte færgens sider, og luften fra skruen lignede et grønt rør | Skummet blev lavet i samme mængde hele tiden, og luften lå jævnt fordelt | Skummet slipper i hvirvler på skift fra hver side. Takten følger fart og bredde. Luften stiger op i skyer | Trådene i gammelt skum er stadig lidt for tykke |

Nr. 16-22 blev fundet til sidst, da alle både blev sejlet i let og hård vind.

Vandet fra propellen vælder nu op nedefra som kogende vand, se række 28 og 29.

## Fart mod rigtige tal

Fart i knob på fladt vand. Vinden er i 10 meters højde. Hver celle er **spil / rigtig**.

| Båd | Vinkel | 6 knob | 12 knob | 20 knob |
| --- | --- | --- | --- | --- |
| Racer 32 | 60° | 5,9 / 6,8 | 7,7 / 7,9 | 8,6 / 8,3 |
| Racer 32 | 90° | 6,5 / 6,8 | 8,6 / 8,8 | 11,4 / 10,2 |
| Racer 32 | 150° | 5,0 / 5,2 | 8,2 / 8,3 | 14,0 / 14,3 |
| Turbåd 43 | 60° | 5,0 / 5,2 | 7,6 / 7,6 | 8,1 / 8,2 |
| Turbåd 43 | 90° | 5,1 / 5,6 | 7,8 / 8,1 | 8,5 / 8,9 |
| Turbåd 43 | 150° | 4,2 / 4,2 | 7,5 / 7,2 | 9,1 / 8,7 |

"Rigtig" er beregnede målebreve for Melges 32 og Sun Odyssey 439 ([ORC 2024](https://github.com/jieter/orc-data)). Laseren sejler 6,7 knob ved 60°, 7,1 ved 90° og 4,9 på læns i 12 knob vind. [Day 2017](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf) giver ca. 6,3, 7,4 og på fladt vand 5,2-5,5.

I en vending krydser Racerens bom midten, næsten når stævnen peger lige op i den vind, man mærker om bord: i gennemsnit af 16 vendinger 0,7° før (fra 5,0° før til 7,9° efter). Med de gamle sejl kom den 7,2° for sent (fra 0,7° før til 13,6° efter). Vendingerne er sejlet i 5, 6, 8 og 10 m/s vind på "let" og "svær". Der er ikke fundet en måling fra en rigtig Melges 32.

I 20 knob vind, som den vises i spillet, sejler AC75 45 knob på bidevind og 53 på halvvind. AC72 sejler 36 og 45. Færgen gør 7,2 knob ved 75 % gas.

## Billeder pr. sekund

Målt på en Apple M5 med 32 GB i Chrome 1440×900 med dobbelt opløsning, uden grænse fra skærmen. Tallet er det midterste af 400 billeder.

| Niveau | Turbåd på havet | AC75 på havet | Færge i Faaborg | Laser i havnen |
| --- | --- | --- | --- | --- |
| Lav | 476 | 323 | 625 | 435 |
| Mellem | 303 | 244 | 435 | 270 |
| Høj | 227 | 118 | 345 | 213 |
| Ultra | 114 | 97 | 164 | 103 |

Efter aftenens ændringer er to af tilfældene målt igen, før og efter hinanden på samme maskine. Den havde andet arbejde imens, så tallene er lavere end i tabellen og kan svinge med 10 %:

| Niveau | Turbåd på havet, før → nu | Færge på havet, før → nu |
| --- | --- | --- |
| Lav | 297 → 288 | 455 → 476 |
| Mellem | 254 → 233 | 286 → 303 |
| Høj | 213 → 169 | 263 → 222 |
| Ultra | 108 → 63 | 127 → 77 |

Målet var 60 på normal og 30 på Ultra. Fysikken er den samme på alle niveauer. Svage maskiner står i næste afsnit.

### På en langsom processor

Målt 26. december i Chrome 1366×768 på samme Apple M5 med processoren bremset 6 gange. Den gamle udgave (før opgaven om ydelse) og den nye kørte på skift, tre runder à 7 sekunder. Tallet er det midterste af de tre. I parentes står farten i de langsomste 1 % af billederne. Skærmen viser højst 60.

| Scene | Lav før | Lav nu | Høj før | Høj nu | Det, der hjalp mest |
| --- | --- | --- | --- | --- | --- |
| Laser på åbent hav | 58 (30) | 60 (60) | 49 (30) | 57 (30) | Bjælken skriver kun nye tal |
| Færge i havnen | 59 (30) | 60 (60) | 47 (30) | 55 (30) | Bjælken skriver kun nye tal |
| Racer 32 i hård vind | 49 (30) | 60 (40) | 42 (26) | 59 (30) | Bjælken måles kun, når den ændrer sig |
| RIB ved topfart | 59 (27) | 60 (60) | 33 (20) | 55 (30) | Dråber spørger kun om havet, når de kan nå det |
| Færge med propelvand | 60 (48) | 60 (60) | 57 (30) | 60 (48) | Bjælken skriver kun nye tal |
| Søsætning med pickup | 60 (60) | 60 (60) | 59 (30) | 60 (60) | Bjælken skriver kun nye tal |
| AC75 i flugt | 36 (23) | 48 (26) | 30 (20) | 56 (30) | Besætningen tegnes samlet |
| Turbåd 43 | 52 (30) | 60 (60) | 42 (30) | 60 (48) | Besætningen tegnes samlet |

- **Stadig for tung:** AC75. På Lav svingede hun mellem 41 og 60 billeder i sekundet i de tre runder, og de langsomste billeder kommer under 30.
- På Høj falder de langsomste billeder til 30 i fem af de otte scener. Det kan ses som små hak på så langsom en processor.
- Den sidste kolonne bygger på målinger af hver ændring for sig. De er ikke lavet i alle otte scener, så i færgens scener, ved søsætningen og på Turbåd 43 er den et skøn.
- Hukommelsen holdt sig på 40-42 MB i 20 minutter med Racer 32 og 41-43 MB med RIB'en.
- En rigtig langsom computer er ikke prøvet, og et svagt grafikkort er heller ikke.

## Test, hvor betingelserne er ændret

Bådene sejler anderledes nu. Derfor er disse test ændret med vilje:

- Optagne sejladser i `tests/fixtures` er optaget igen, fordi kræfterne er nye.
- Reb, trapez og rotation måler nu de nye sejl og den nye modstand.
- Roret holdes længere i test af flåde, hav, touch og opretning, fordi det er finere.
- Læg bi med Racer 32 prøves i 6 og 9 m/s i stedet for 11. I 11 m/s driver hun 2,3 knob med fulde sejl.
- Bølgetestene i `waves`, `late-wave` og `wave-calibration` bruger de kortere bølger fra Faaborg Fjord. Grænserne er regnet om efter dem, og grunden står ved hver.
- AC72 i 15 m/s prøves med 55 og 70 % skøde fra flere steder i bølgerne. Med 80 % kæntrer hun fra halvdelen af stederne, også i den udgivne version. Den gamle test begyndte bare et heldigt sted.
- AC75's sving i 20 m/s måles efter 2,1 s i stedet for 1,4 s, fordi en enkelt bølge afgjorde resultatet så tidligt.
- Turbådens spiler skal fylde på den nye side et sted i svinget, og ikke netop 14,9 s inde.
- Færgens stop måles i skibets egen tid, og grænsen er 25 s.
- AC75 med reb på tværs af 20 m/s prøves fra 18 steder. Ét sted gav 52° krængning, de andre alt fra 38 til 67°, både før og nu. Prøven kræver nu, at hun rejser sig og flyver hver gang, og at middelværdien er under 56°.
- Racer 32 med gennaker prøves fra seks steder, og middelværdien skal holde den gamle grænse.
- Racerens sejl er nu dug med vægt. Derfor må fokken være et kvart sekund om at krydse dækket, når den slippes, og bommen får fire sekunder til at komme over, når vinden springer hen over hækken. De tegnede sejls størrelse måles på dugen og skal passe inden for 3 %.
- Virkningen af bomnedhal og skødevogn prøves for Racer 32 på halvvind. På 60° vender fokken vinden så meget, at storsejlet hænger løst.
- Racerens løse storsejl må stadig have lidt vind i sig, fordi fokken drejer den. Til gengæld må der højst være 5 % af trækket tilbage mod 16 % før.
- Racer 32 må være 12,5 % under målebrevet i 6 knob vind ved 60° i stedet for 12 %. Med dug sender fokken luften ned på storsejlet, og hun sejler 5,92 knob mod 6,75. Med de gamle sejl sejlede hun 6,34. Ejeren godkendte det den 26. december 2026.
- En gennaker skifter først side, når vinden har været klart på den anden side i over et halvt sekund. Før vippede den frem og tilbage et øjeblik, når en let båd rullede i bølgerne, også i den udgivne version. På "let" tager besætningen gennakeren ned, når båden bliver lagt ned igen og igen, også selvom hun rejser sig et øjeblik mellem bølgerne.
- Laserens surf måles mod hendes egen vægt på bølgens skråning. Den gamle grænse hvilede på et for hårdt skub.
- Beskeden om vind fra broen prøves med turbåden i 18 m/s. AC75 rører altid bunden først på det sted.

## Kendte mangler

- **Racer 32:** 12 % for hurtig på 90° i 20 knob vind. I 6 knob vind er hun 12 % for langsom på 60° og 20 % på 120°. På "let" sætter besætningen ikke gennaker over ca. 18 knob vind. Rigtige både gør det i 18-28 knob. En højere grænse blev prøvet, men stævnen gik 2° ned.
- **Laser:** går hurtigere op i vinden end før, hvis man hænger for lidt på "svær".
- **Laser i vendinger:** en [ILCA 7 med måleudstyr](https://www.mdpi.com/2076-3417/15/15/8629) blev vendt 12 gange i 9,2 m/s vind. Hun holdt 2,09 m/s i de ti sekunder omkring vendingen, 87 % af farten ind. Spillets Laser holder 2,08 m/s på fladt vand, 76 % af farten ind (`tests/laser-tack.test.js`). Hun er ca. 2 sekunder længere om at få farten igen. I bølger på 0,35 m holder hun kun 1,6 m/s. Er skødet slækket før vendingen i 9 m/s eller mere, kan hun blive hængende i vindøjet. Hal det helt ind først.
- **Turbåd 43:** Code 0 og spiler bruger ældre tal. Agterskibet er ikke gjort bredere.
- **AC75:** kommer langsomt i gang, hvis skødet er over ca. 90 %. Slæk først.
- **Laser:** rider en bølge i ca. 5 s, hvor en rigtig kan ride i 15 s. Sværdet stikker 0,95 m ned, og på den målte båd er det 0,79 m.
- **AC72:** lige sværd. Vingen kan skære gennem besætningen i læ, når den er helt slækket.
- **Alle:** kølvandet fra én båd vugger ikke de andre. Skroget glider uden modstand langs kajen. Kun Laseren og Racer 32 har dug, der selv giver kraften. De andre bådes sejl følger en tabel. Skroget synker ikke ned i sin egen bølge, og den tegnede stævn stikker lidt dybere end fysikkens.
- **På siden:** en Laser, der ligger ned, driver 0,3 m/s i 8 m/s vind, 0,6 m/s i 12 m/s og 1,7 m/s i 17 m/s (målt 27. dec). I 17 m/s løfter vinden hende til ca. 110°, og sejlet ligger fladt på vandet, så kun gnidningen bremser.
- **Racerens sejl:** er bommen mere end ca. 60° ude, går den gennem vantet, som den også gjorde før. En rigtig båds storsejl ligger på vantet der. I 3 m/s med skødet halet helt hjem går fokkens agterkant op til 12 cm gennem salingshornet. Storsejlet er 1,3 m lavere end på en Melges 32 og derfor bredere i toppen for at få samme størrelse.
- **Racer 32 på svær:** vender hun i store bølger, og går besætningen for tidligt ind fra rælingen, kan hun stadig gå i stå: målt i 4 af 12 vendinger i 10 m/s vind og en halv meter bølger. Sidder de ude, til hun drejer, er det 2 af 12, og med automatisk besætning ingen. Før blev fokken lagt over sammen med bommen, og så var der intet, der skubbede stævnen rundt. Nu holdes fokken bak, til hun er igennem vinden.
- **Sammenstød:** to lette både kan kort være inde i hinanden ved høj fart. I 829 af 880 prøver er det under 10 cm. Værst er 37 cm i et kvart sekund, når en RIB rammer en jetski med 62 knob. I høje bølger kan et ror stikke op til 40 cm ind i en sten et øjeblik. Trailerens ramme er ikke hård fra siden.
- **AC72 frontalt ind i noget med 13 knob:** stødet er 47 g i ét øjeblik. Vingen kan ikke tages ned.
- Udstyrets mangler står i [udstyr.md](udstyr.md).

## Ikke kontrolleret

- Vinden i videoerne er et skøn.
- Bomninger og acceleration har ingen kilde med tal. Det har vendinger kun for Laseren.
- Ingen video af den rigtige Lillebjørn er fundet.
- Spillet er kun prøvet i Chrome på én hurtig Mac.
