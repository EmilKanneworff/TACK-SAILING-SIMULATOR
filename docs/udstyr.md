# Bådenes udstyr

Fysikken ligger i `assets/simulation/gear.js`. Navne og felter står i `udstyr-aftale.md`. Alt udstyr virker gennem den samme kraftmodel som sejl, skrog og ror, i newton og sekunder. Rører man ikke udstyret, sejler båden bit for bit som før.

## Hvem har hvad

| Båd | Udstyr |
|---|---|
| Laser | sværd, vipperor, anker, slip skøder, kicker, fortøjning |
| Racer 32 | anker, slip skøder, læg bi, kicker, løjgang, motor, rulleforsejl, fortøjning, fendere |
| Turbåd 43 | anker, slip skøder, læg bi, kicker, løjgang, bomstrop, autopilot, bøje, motor, rulleforsejl, fortøjning, fendere |
| AC75 og AC72 | anker, slip skøder, fortøjning |
| Færge | anker, autopilot, fortøjning, fendere (motoren styres som før) |

## Hvad det gør
Tallene er målt i modellen med plant vand, uden bølger.

- **Sværd:** Den del, der stikker i vandet, giver sidekraft og modstand. Laser 55° fra vinden i 5 m/s: 1,3° afdrift med sværdet nede, 2,3° halvt oppe og 14,9° helt oppe. På læns giver sværdet oppe cirka 0,1 knob mere. Efter en kæntring trykker besætningen først sværdet ned, for uden det er der intet at stå på.
- **Ror:** Et opklappet ror er ude af vandet og giver næsten ingen styrekraft.
- **Anker:** Kæde og tov hænger i en kædelinje og strækker sig. Jo længere linen er, jo fladere trækker den, og jo bedre holder ankeret. Bliver trækket større end holdekraften, drager ankeret, og det kan grave sig fast igen. Med normal line på 13 m vand holder Racer 32, turbåden og færgen i 14 m/s og AC-bådene i 15 m/s. Racer 32, turbåden og færgen drager med 20 m line i 16 m/s. Ankeret kan kun kastes under 2 knob.
  - **Slip, stop og hal ind.** Knappen har tre tryk: *Slip anker* lader linen løbe og standser selv ved 5 gange højden fra stævnrullen til bunden (højst kæde og tov tilsammen), *Stop* holder den længde, der er ude, og *Hal ind* tager ankeret op. Forholdet, der vises, er line ude delt med den højde; 5 er det rigtige, og 9 slipper mere ud. Ankeret graver sig ned, når trækket er langsomt, eller når linen trækker fladt, mens båden ligger til det, også for fuld gas. `?anker=b` viser den anden udgave, en stribe over bjælken i stedet for kortet.
  - **Tempoet er spillets, ikke virkelighedens.** Efter ejerens ønske løber linen 2,4 m/s ud og 3,4 m/s ind. Et rigtigt ankerspil på en sejlbåd haler cirka 0,3-0,5 m/s, altså 7-10 gange langsommere. Trækket er det rigtige, så hård vind gør stadig arbejdet langsommere. Faldet på 2,4 m/s er tæt på det rigtige for et anker med kæde.
  - Tider på 10 m vand og 5 gange dybden i line, fra ordren til ankeret er hjemme. I parentes de gamle tider: Tallene er for 8 og 14 m/s vind: Laser 23-27 s (104), Racer 32 24-27 s (111, og i 14 m/s aldrig), turbåd 23-31 s (136-160), færge 22-34 s (215-243), AC-både 21-31 s (133). Turbåden bruger 30-45 s i 18 m/s. På 5 m vand er alle både færdige på 11-16 s, og på 20 m tager det 33-61 s.
  - Båden hales først op til ankeret med godt halv kraft, så det ikke rives løs. Når der er 2,3 gange dybden tilbage, brækkes det løs på godt et sekund. Derefter glider det med ind og svinger op under stævnen.
- **Slip skøder:** Skøderne løber ud, sejlene blafrer, og båden retter sig op. Turbåden er tung og glider længe: fra 5,9 til 3,5 knob på 16 sekunder. Det gamle trim kommer tilbage bagefter. Laserens mast har ingen vanter, så hendes bom kan blæse frem foran tværs.
- **Læg bi:** Fokken bakkes, og roret lægges, så båden vil op i vinden. Turbåden ligger cirka 58-65° fra vinden og driver cirka 1,4 knob i 6 m/s og 1,9 knob i 11 m/s. Racer 32 ligger 61-63° fra vinden og driver 1,4 knob i 6 m/s og 2,0 i 9 m/s. I 11 m/s med fulde sejl driver hun 2,3 knob, så reb først.
- **Kicker:** Holder bommen nede. Løs kicker giver mere vrid i sejlet. 0,55 er normalstillingen.
- **Løjgang:** Flytter bommen cirka 8-12° til hver side.
- **Bomstrop:** Holder bommen, så en utilsigtet bomning ikke sker. Sejlet bakker i stedet, og linen bærer kraften.
- **Autopilot:** Styrer med det rigtige ror efter kurs eller vindvinkel. Den slipper, når spilleren selv styrer, ved kæntring og når farten er for lav til at styre.
- **Bøje:** Kan fanges inden for 4 m og under 1,5 knob. Der ligger to bøjer ved hver af Faaborg, Dyreborg og Bjørnø. Pladserne er valgt til spillet og er ikke rigtige bøjer.
- **Motor i Racer 32:** en lille diesel på cirka 10 kW til havnen. Fuld kraft frem giver cirka 7,4 knob, halv 5,2 og fuld bak 4,3. Skruens tal er et skøn. En rigtig [Melges 32](https://boat-specs.com/melges/melges-32) har en påhængsmotor på 10 hk. Ejeren har valgt en diesel som på turbåden.
- **Bovpropel:** Turbåd 43 har 90 kg skub gennem en tunnel på 185 mm. Det er, hvad [Sleipner](https://www.sleipnergroup.com/thruster-systems/thrusters/se80-tunnel-bow-stern-thruster-24v) angiver for både på 35-48 fod. Racer 32 er for flad forude til en tunnel og har en lille på 40 kg, der klappes ned. De færreste rigtige racerbåde har en, men ejeren ønsker den på alle sejlbåde med motor. Skubbet falder til to femtedele ved 5 knob, som på færgen, og forsvinder, når stævnen løftes fri af vandet. De 40 kg og faldet med farten er skøn.
- **Motor i Turbåd 43:** 37,5 kW med foldepropel. Fuld kraft frem giver cirka 7,9 knob, halv 5,6 og fuld bak 5,3. Skruestrømmen rammer roret, så båden kan dreje fra stilstand, og hun trækker lidt til siden, når hun bakker.
- **Rulleforsejl:** Trinløst. Mindre sejl giver mindre fart og krængning.
- **Fortøjning:** For-, agter- og springliner tages ind én ad gangen og holder elastisk. De går til en pullert eller ring på kajen eller en pæl på broen, og de hænger efter deres rigtige længde, så de rettes ud, når båden trækker i dem. Kræver under 1,5 knob og højst 3,5 m til broen. Båden er først fortøjet, når hun ligger ved broen. Hver line hales til den længde, den har, når hun ligger langs med broen, og får lidt slæk, så hun kan røre sig cirka en hundrededel af sin længde. I let vind ligger hun derfor inden for cirka 1 grad af broen og svajer lidt i pustene. Hård vind fra broen trækker hende 3-5 grader skævt. Kan linerne ikke trække hende ind, siger spillet hvorfor, fx lavt vand eller vind fra broen. Færgen bruger sine egne pladser, når hun ligger ved dem.
- **Fendere:** Hver fender virker kun, hvor den hænger: mod kaj, bro, mole, pæle, fortøjede både og andre både. Rammer noget imellem dem, i stævnen eller i agterhjørnet, rammer det skroget. Båden får fire i hver side: 20 × 58 cm på Racer 32, 25 × 76 cm på turbåden og 35 × 100 cm på færgen.
  - Største stød med siden mod kajen, uden → med fendere:

    | Fart | Racer 32 | Turbåd | Færge |
    | --- | --- | --- | --- |
    | 1 knob | 9 → 4 kN, skrammer → ingen | 44 → 18 kN, skrammer → ingen | 91 → 39 kN, svag skramme → ingen |
    | 2 knob | 22 → 13 kN, skrammer → ingen | 131 → 45 kN, skrammer → ingen | 185 → 99 kN, skrammer → ingen |
    | 3 knob | 38 → 22 kN, skrammer → ingen | 220 → 130 kN, dybe → mindre skrammer | 271 → 173 kN, skrammer → ingen |

    Ved 3 knob er turbådens og færgens fendere klemt helt flade, og siden rammer alligevel.
  - Båd mod båd: Driver en turbåd ind i en anden med 1,2 m/s, falder det største ryk fra 29 til 3,4 m/s². Der er skrammer på begge uden fendere og ingen med.
  - Er der ikke plads mellem skrog og kaj, kan fenderne ikke komme ned. Besætningen skubber, til der er plads. Det står som "Ingen plads".
- **Stød:** Spillet husker det sidste stød og op til ti skrammer i `state.touch`. Det koster intet, før båden rører noget. Skrammen kommer af den energi, skroget selv tager imod, og en pæl skal kun bruge det halve. Skrammerne bliver, til båden startes igen, og sendes med til de andre i samme rum. De ændrer ikke, hvordan båden sejler. Der er ingen gnidning mellem skrog og kaj.

## Antagelser
Disse tal er valgt til spillet og ikke målt:
- Bundens art er gættet ud fra spillets dybde og sted, ikke fra et havbundskort.
- Holdekraft pr. kilo anker på sand, mudder, ålegræs og sten, og hvor hurtigt den falder med trækkets vinkel.
- Hvor meget kraft der hales med undervejs (55 % af det mulige, eller det ankeret kan holde til), og at det tager 1,3 sekunder at brække det løs.
- Vægten af hver båds anker, kæde og liner, og tiden for hver bevægelse.
- Fendere: at skindet strækker sig, så kun 40 % af trykstigningen er tilbage, at det sluger 40 % af kraften på vej ud, og at en fender, der er klemt mere end to tredjedele, buler ud og ikke trykker hårdere. Besætningens skub på 700 N pr. fender.
- Hvor meget energi der giver en skramme: Laser 40 J, Racer 32 og AC-bådene 60 J, turbåd 90 J og færge 1500 J. Jeg har ikke fundet målte tal for en bådside mod en kaj.
- AC-bådenes anker og fortøjning. I virkeligheden bugseres og passes de af følgebåde. Ankrene er sat til 35 og 45 kg, som på en almindelig båd af samme længde og vindfang. Vægten er ikke lagt til båden.

## Kilder
- Linelængde og trækvinkel (5:1 giver cirka 10°, 7:1 cirka 7°): [Maine Cruising, anchor scope](https://pbase.com/mainecruising/anchor_scope&page=all)
- Ankres holdekraft på fast sand (15 kg Rocna mindst 4.500 lb): [Rocna, Testing data](https://kb.rocna.com/kb/Testing_data). Producentens egen side. Spillet regner forsigtigere.
- Ankerspils fart og træk (18-28 m/min og højst 890 kg): [Lewmar V3](https://jimmygreen.com/lewmar-windlasses/81808-lewmar-v3-vertical-windlass)
- Træk i ankerlinen, som vokser med vindens kvadrat: [Practical Sailor, The Load on Your Rode](https://www.practical-sailor.com/sails-rigging-deckgear/the-load-on-your-rode/)
- At lægge bi med bakket fok og roret lagt: [Wikipedia, Heaving to](https://en.wikipedia.org/wiki/Heaving_to). Artiklen giver ingen vinkel i grader. Spillets vinkel er modellens eget resultat.
- Fenderes tykkelse og antal (1 tomme pr. 4-5 fod båd og en fender pr. 10 fod): [West Marine, Selecting Fenders](https://www.westmarine.com/west-advisor/Selecting-Fenders.html)
- Fenderes tryk (0,15 bar): [Polyform, fender inflation](https://www.westmarine.com/on/demandware.static/-/Sites-wm-master-catalog/default/dw1fa41a8f/images/legacy-pdf/polyform_05_fender_inflation.pdf)
- Fenderes kraft og energi. Uden stræk i skindet giver spillets formel 71 kN og 6,1 kJ for en fender på 0,5 × 1 m, hvor kataloget siger 64 kN og 6 kJ, og 199 kN og 34 kJ for 1 × 1,5 m, hvor det siger 182 kN og 32 kJ: [Shibata, Pneumatic Fenders](https://www.shibata-fender.team/files/content/products/Pneumatic_Fenders/Product_Information_Pneumatic_Fenders.pdf)
- Foldepropellers lave modstand og sidetræk i bak: [Yachting Monthly, propeltest](https://www.yachtingmonthly.com/gear/folding-and-feathering-propeller-test-29807)

## Kendte mangler
- Linens slid i stævnen er ikke med.
- AC-bådenes foils styres af sig selv og kan ikke hæves med hånden her.
- AC-bådenes foils kan holde dem fra en bro med lavt vand foran.
- En Laser for anker i 15 m/s kan kæntre, hvis sejlet er oppe, og besætningen sidder midt i båden eller i læ. Tag sejlet ned, eller sæt besætningen til luv. På svær flytter besætningen sig aldrig selv.

Test: `npm run test:gear`
