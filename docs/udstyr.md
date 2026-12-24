# Bådenes udstyr

Fysikken ligger i `assets/simulation/gear.js`. Navne og felter står i `udstyr-aftale.md`. Alt udstyr virker gennem den samme kraftmodel som sejl, skrog og ror, i newton og sekunder. Rører man ikke udstyret, sejler båden bit for bit som før.

## Hvem har hvad

| Båd | Udstyr |
|---|---|
| Laser | sværd, vipperor, anker, slip skøder, kicker, fortøjning |
| Racer 32 | anker, slip skøder, læg bi, kicker, løjgang, rulleforsejl, fortøjning, fendere |
| Turbåd 43 | anker, slip skøder, læg bi, kicker, løjgang, bomstrop, autopilot, bøje, motor, rulleforsejl, fortøjning, fendere |
| AC75 og AC72 | anker, slip skøder, fortøjning |
| Færge | anker, autopilot, fortøjning, fendere (motoren styres som før) |

## Hvad det gør
Tallene er målt i modellen med plant vand, uden bølger.

- **Sværd:** Den del, der stikker i vandet, giver sidekraft og modstand. Laser 55° fra vinden i 5 m/s: 1,3° afdrift med sværdet nede, 2,3° halvt oppe og 14,9° helt oppe. På læns giver sværdet oppe cirka 0,1 knob mere. Efter en kæntring trykker besætningen først sværdet ned, for uden det er der intet at stå på.
- **Ror:** Et opklappet ror er ude af vandet og giver næsten ingen styrekraft.
- **Anker:** Kæde og tov hænger i en kædelinje og strækker sig. Jo længere linen er, jo fladere trækker den, og jo bedre holder ankeret. Bliver trækket større end holdekraften, drager ankeret, og det kan grave sig fast igen. Med normal line på 13 m vand holder Racer 32, turbåden og færgen i 14 m/s og AC-bådene i 15 m/s. Racer 32, turbåden og færgen drager med 20 m line i 16 m/s. Ankeret kan kun kastes under 2 knob.
  - **Tempoet er spillets, ikke virkelighedens.** Efter ejerens ønske løber linen 3,2 m/s ud og 3,4 m/s ind. Et rigtigt ankerspil på en sejlbåd haler cirka 0,3-0,5 m/s, altså 7-10 gange langsommere. Trækket er det rigtige, så hård vind gør stadig arbejdet langsommere. Faldet på 2,4 m/s er tæt på det rigtige for et anker med kæde.
  - Tider på 10 m vand og 5 gange dybden i line, fra ordren til ankeret er hjemme. I parentes de gamle tider: Tallene er for 8 og 14 m/s vind: Laser 22-27 s (104), Racer 32 24-27 s (111, og i 14 m/s aldrig), turbåd 23-30 s (136-160), færge 23-31 s (215-243), AC-både 21-31 s (133). Turbåden bruger 30-45 s i 18 m/s.
  - Båden hales først op til ankeret med godt halv kraft, så det ikke rives løs. Når der er 2,3 gange dybden tilbage, brækkes det løs på godt et sekund. Derefter glider det med ind og svinger op under stævnen.
- **Slip skøder:** Skøderne løber ud, sejlene blafrer, og båden retter sig op. Turbåden er tung og glider længe: fra 5,9 til 3,5 knob på 16 sekunder. Det gamle trim kommer tilbage bagefter. Laserens mast har ingen vanter, så hendes bom kan blæse frem foran tværs.
- **Læg bi:** Fokken bakkes, og roret lægges, så båden vil op i vinden. Turbåden ligger cirka 58-65° fra vinden og driver cirka 1,4 knob i 6 m/s og 1,9 knob i 11 m/s. Racer 32 ligger 61-63° fra vinden og driver 1,4 knob i 6 m/s og 2,0 i 9 m/s. I 11 m/s med fulde sejl driver hun 2,3 knob, så reb først.
- **Kicker:** Holder bommen nede. Løs kicker giver mere vrid i sejlet. 0,55 er normalstillingen.
- **Løjgang:** Flytter bommen cirka 8-12° til hver side.
- **Bomstrop:** Holder bommen, så en utilsigtet bomning ikke sker. Sejlet bakker i stedet, og linen bærer kraften.
- **Autopilot:** Styrer med det rigtige ror efter kurs eller vindvinkel. Den slipper, når spilleren selv styrer, ved kæntring og når farten er for lav til at styre.
- **Bøje:** Kan fanges inden for 4 m og under 1,5 knob. Der ligger to bøjer ved hver af Faaborg, Dyreborg og Bjørnø. Pladserne er valgt til spillet og er ikke rigtige bøjer.
- **Motor:** 37,5 kW med foldepropel. Fuld kraft frem giver cirka 7,9 knob, halv 5,6 og fuld bak 5,3. Skruestrømmen rammer roret, så båden kan dreje fra stilstand, og hun trækker lidt til siden, når hun bakker.
- **Rulleforsejl:** Trinløst. Mindre sejl giver mindre fart og krængning.
- **Fortøjning:** For-, agter- og springliner tages ind én ad gangen og holder elastisk. Kræver under 1,5 knob og højst 3,5 m til broen. Båden er først fortøjet, når hun ligger ved broen. Kan linerne ikke trække hende ind, siger spillet hvorfor, fx lavt vand eller vind fra broen. Færgen bruger sine egne pladser, når hun ligger ved dem.
- **Fendere:** Fjeder og dæmper mellem skrog og bro. Med siden mod kajen i 1,5 m/s falder det største stød fra 38 til 15 kN på Racer 32, fra 247 til 73 kN på turbåden og fra 271 til 179 kN på færgen.

## Antagelser
Disse tal er valgt til spillet og ikke målt:
- Bundens art er gættet ud fra spillets dybde og sted, ikke fra et havbundskort.
- Holdekraft pr. kilo anker på sand, mudder, ålegræs og sten, og hvor hurtigt den falder med trækkets vinkel.
- Hvor meget kraft der hales med undervejs (55 % af det mulige, eller det ankeret kan holde til), og at det tager 1,3 sekunder at brække det løs.
- Vægten af hver båds anker, kæde og liner, fendernes stivhed og tiden for hver bevægelse.
- AC-bådenes anker og fortøjning. I virkeligheden bugseres og passes de af følgebåde. Ankrene er sat til 35 og 45 kg, som på en almindelig båd af samme længde og vindfang. Vægten er ikke lagt til båden.

## Kilder
- Linelængde og trækvinkel (5:1 giver cirka 10°, 7:1 cirka 7°): [Maine Cruising, anchor scope](https://pbase.com/mainecruising/anchor_scope&page=all)
- Ankres holdekraft på fast sand (15 kg Rocna mindst 4.500 lb): [Rocna, Testing data](https://kb.rocna.com/kb/Testing_data). Producentens egen side. Spillet regner forsigtigere.
- Ankerspils fart og træk (18-28 m/min og højst 890 kg): [Lewmar V3](https://jimmygreen.com/lewmar-windlasses/81808-lewmar-v3-vertical-windlass)
- Træk i ankerlinen, som vokser med vindens kvadrat: [Practical Sailor, The Load on Your Rode](https://www.practical-sailor.com/sails-rigging-deckgear/the-load-on-your-rode/)
- At lægge bi med bakket fok og roret lagt: [Wikipedia, Heaving to](https://en.wikipedia.org/wiki/Heaving_to). Artiklen giver ingen vinkel i grader. Spillets vinkel er modellens eget resultat.
- Foldepropellers lave modstand og sidetræk i bak: [Yachting Monthly, propeltest](https://www.yachtingmonthly.com/gear/folding-and-feathering-propeller-test-29807)

## Kendte mangler
- Linens slid i stævnen er ikke med.
- AC-bådenes foils styres af sig selv og kan ikke hæves med hånden her.
- AC-bådenes foils kan holde dem fra en bro med lavt vand foran.
- En Laser for anker i 15 m/s kan kæntre, hvis sejlet er oppe, og besætningen sidder midt i båden eller i læ. Tag sejlet ned, eller sæt besætningen til luv. På svær flytter besætningen sig aldrig selv.

Test: `npm run test:gear`
