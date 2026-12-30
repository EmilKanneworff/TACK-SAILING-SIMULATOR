# TACK · Sailing Simulator

Sejlspil med seks sejlbåde, en windsurfer, to motorbåde, en jetski og en færge, fri sejlads og kapsejlads i Det Sydfynske Øhav omkring Faaborg. `index.html` er udviklingsudgaven og indlæser blandt andet himmel, besætningsrig og øhav fra `assets/`. `index (11).html` er den uændrede baseline fra den tidligere gennemgang. Three.js med MIT-licens og den oprindelige dokumentation er indlejret i HTML-filen.

Se [den nye vejrmenu](gennemgang/vejrmenu/README.md) for før/efter og layoutmålinger. Se [afleveringen](gennemgang/aflevering/README.md) for de seneste prøvesejladser, seksbådsløbet, bådprofiler, klip og ydelsesmålinger.

Se [grafikgennemgangen](gennemgang/grafik/README.md) for besætning, materialer, vandkontakt og før/efter-klip. Kilder og licenser står i [ASSETS.md](ASSETS.md).

Se [vindgennemgangen](gennemgang/lae/README.md) for vindkort, kalibrering og prøvesejlads ud af læ.

Midt i bundbjælken ses båden fra oven. Den orange pil er vinden, det grønne felt er der, hvor sejlet trækker bedst, og ét ord siger, om du skal hale ind eller slække. Træk i bommen på billedet, eller hold ↑ eller ↓. Et kort tryk på ↓ slækker lidt; holder du tasten nede, løber skødet ud på omkring et halvt sekund. Krænger båden for meget, flytter det grønne felt sig ud, så du slækker. Går motoren, viser det samme billede skruen, og ↑ og ↓ giver kraft frem og bak. Billedet og tasterne er ens på alle både ([assets/helm-view.js](assets/helm-view.js)). På brede skærme viser bjælken relativ vind og krængning. I kapsejlads erstatter afstanden til startlinjen krængningen under nedtællingen. Hvis den aktuelle fart og kurs fører skroget over linjen mellem bøjerne inden for 60 sekunder, vises også, hvor tidligt eller sent du rammer den. Under sejlads mod et mærke vises farten mod mærket (VMG).

Vælg **Vejr → Kort sø** eller **Grov sø** og **Kamera → Side** for at se Laserjollens vandkontakt. Søvalget ændrer bølgehøjde og kort sø og bevarer vindindstillingerne. Se [klippet fra Lyø](gennemgang/bundbjaelke/soegangen.mp4) eller [sammenlign de fire bundbjælker](gennemgang/bundbjaelke/index.html). Du kan stadig afprøve `/?dock=a`, `/?dock=b`, `/?dock=c` og `/?dock=d` uden at gemme valget.

## Kør lokalt

Kræver Node.js og npm. Start frontend og live-tjeneste i hver sin terminal.

```sh
npm ci
npm run dev         # http://localhost:5173
npm run realtime    # WebSocket på port 3001
```

Åbn [TACK på localhost](http://localhost:5173/). Vælg **Fri sejlads** eller **Kapsejlads** for at gå i gang. Brug venstre og højre pil til ror, op og ned til trim samt 1–3 til besætningen. Kameraet skifter ét trin pr. tryk. Førsteperson viser udsigten fra rorsmandens øjenhøjde. Drone følger båden skråt bagfra og ude fra siden i omkring 12 meters højde. Den holder horisonten vandret og drejer lidt efter båden, som en rigtig drone gør. Før musen over kortet eller tryk på det på touchskærme for at vise kortværktøjerne. Træk i kortets nederste venstre hjørne for at ændre størrelsen. Grafik, kort, kamera og vindpile er personlige valg. Lobbyen bruger en sekscifret kode. Et spil direkte fra browser til browser har otte pladser. Reservetjenesten på Render har fire, og den lokale serversimulation kan køre med seks. Værten vælger fælles vejr og bane.

Byg og afprøv produktionsfrontenden med samme lokale live-tjeneste.

```sh
npm run build
FRONTEND_DIR=dist FRONTEND_PORT=4173 npm run dev   # http://localhost:4173
```

Uden en offentlig adresse bruger en lokal HTTP-side WebSocket på samme værtsnavn og port 3001.

### Offentlig multiplayer

[Vercel-frontend](https://tack-sailing-simulator.vercel.app/) bygger `dist/` med `npm run build`. Fejlen om en manglende live-adresse kommer fra `assets/lobby.js`, når `dist/assets/config.js` har en tom `FRI_VIND_REALTIME_URL`. Buildet læser **`VITE_REALTIME_URL`** for historisk kompatibilitet med projektets deployment. Projektet bygger med Node og bruger ikke Vite.

1. Opret en Render Web Service fra GitHub med `render.yaml` eller de samme felter manuelt. Kør én instans i Frankfurt med `npm ci --omit=dev` og `npm run realtime`. Serveren lytter på `0.0.0.0` og Render-porten `PORT`. Render afslutter TLS for WebSocket-adressen.
2. Sæt `TACK_LIVE_AUTHORITY=browser` i Render-miljøet eller i tjenestens startkommando for at bruge gratisversionen. Kontrollér `https://<server>/health` og gennemfør en rigtig WebSocket-oprettelse med `node scripts/smoke-live.cjs wss://<server> https://tack-sailing-simulator.vercel.app`. Svaret viser serverbuild, protokol og verdensversion. Smoke-prøven opretter og lukker en lobby.
3. Sæt `VITE_REALTIME_URL=wss://<server>` i Vercel **Production** og **Preview**. Byg og deploy på ny. `dist/assets/config.js` i den byggede version skal indeholde adressen. Brug spillets **Sejl sammen** fra den publicerede adresse til den afsluttende prøve.

`render.yaml` vælger én gratis instans. Med `TACK_LIVE_AUTHORITY=browser` er der fire spillerpladser. Tjenesten udgives manuelt i Render (`autoDeployTrigger: "off"`), så en ændring i `server/` virker først online efter et nyt deploy der. Et nyt kort kræver ikke et nyt deploy: tjenesten giver kun beskeder videre, og alle i lobbyen skal blot have samme kort som værten. En gratis instans kan gå i dvale efter inaktivitet, og næste opstart kan tage omkring et minut. [Render om WebSocket og TLS](https://render.com/docs/websocket) · [Render om Free-instansers dvale](https://render.com/docs/free) · [Vercel om miljøvariabler](https://vercel.com/docs/environment-variables)

`TACK_WEB_ORIGINS` kan afgrænse forbindelser til en kommasepareret liste af de godkendte frontendadresser. Med en tom liste kan Production og genererede Preview-adresser forbinde. `TACK_TRUST_PROXY=1` er til brug bag hostingmiljøets proxy. Serveren logger lobby- og spiller-id’er, oprettelse, tilslutning, afbrydelse, fejl og værtskift. Genforbindelsesnøgler behandles gennem WebSocket-forbindelsen og browserens sessionslager.

### Test

```sh
npm test                            # enheds- og WebSocket-prøver
npm run test:browser                # brugerflade, miljø, sejl og multiplayer
npm run test:physics                # kræfter, massepunkter og manøvrer
npm run test:physical-courses       # alle fire standardbaner med ror og trim
FRI_VIND_TEST_FRONTEND=dist npm run test:physical-fleet
npm run test:six-rigs               # seks klienter med blandede rigs
```

`npm test` og `npm run test:browser` finder selv testfilerne i `tests/` (`scripts/run-tests.cjs`). En ny test skal ikke skrives ind i `package.json`. Lange browserkørsler med deres eget script står i `BROWSER_APART`. `node scripts/run-tests.cjs node --list` viser listen.

Før en landing kører man kun ændringens egne tests og `node --test tests/all-boats-finite.test.js` (ca. 18 s), som sejler alle både og fejler ved ugyldige tal og nedbrud. Den fulde pakke (`npm test`, `npm run test:browser` og `node scripts/run-tests.cjs long`) kører bagefter i skyen ved hver ændring på main (`.github/workflows/full-tests.yml`).

Browserprøverne bruger Playwright og Chrome. Standardkørslen bruger én testarbejder, så lokale flerklientprøver ikke konkurrerer om maskinen. Angiv `CHROME_PATH` for en anden Chrome-installation. Optagelser i afleveringen kan genskabes med `node scripts/review-manoeuvres.cjs` og kræver også ffmpeg.

## Simulation og live-tjeneste

- Den offentlige gratisversion bruger én Render-proces til lobbykoder, invitationer, adgang, genforbindelse, fælles indstillinger og videresendelse via WSS. Værtens browser beregner bådene, fælles vand og vind, kollisioner, startlinje, mærker og målgang i en Web Worker. Render samler den fælles resultatliste fra værtens rapporter. Hold værtens fane åben under sejladsen. Værtens browser er en del af fysikkens tillidsmodel.
- `TACK_LIVE_AUTHORITY=server` er standard lokalt og lader Node køre samme `RoomSimulation` til seks spillere. Begge driftstilstande bruger de samme bådprofiler, kræfter og faste trin på 1/60 sekund. Én instans bør vælges efter målt kapacitet, hvis den skal beregne fysikken for flere aktive både.
- Gratisversionen sender tilstandsopdateringer op til ca. 15 gange i sekundet. Node-simulationen sender op til ca. 20. Egen båd forudsiges lokalt. Klienten gemmer de forudsagte trin og sammenligner dem med serverens svar. Den genberegner kun de seneste trin, når de er uenige, og mindst to gange i sekundet. Det er den største besparelse for computere med en langsom processor. Andre både udglattes mellem modtagne tilstande. Forældede positionsopdateringer springes over ved sendekø.
- Én proces ejer lobbyerne i hukommelsen. En plads er reserveret i 30 sekunder under genforbindelse. Fri sejlads tillader nye deltagere, når der er plads. Kapsejlads låser nye pladser fra nedtællingen, til værten vender tilbage til lobbyen.
- Ved et kort udfald kan værten genforbinde fra den samme fane og fortsætte med sin worker. Ved lukning, genindlæsning uden en aktiv worker eller overdragelse af værtsrollen går gratisversionen tilbage til lobbyen med de tilbageværende spillere. Værtsrollen går til den først tilsluttede forbundne spiller. Genstart af Render afslutter de midlertidige lobbyer.
- Efter en genforbindelse beholder sejleren sin sejlføring og sine skøder. Serveren tåler op til 400 ophobede beskeder efter et netværkshak, men afviser vedvarende mere end 100 beskeder i sekundet.
- `npm run test:physical-fleet` afprøver serverens fysiske sejlads fra start til mål på begge banetyper og kører en særskilt seksbrowserprøve for fælles bane og starttid. `tests/lobby.test.js` afprøver invitation, sejlads og genforbindelse. `tests/latency.test.js` afprøver styringen med 150 ms rundtur.

## Billeder

De tidligere, bevarede præsentationsbilleder i `assets/` er genereret med OpenAI’s indbyggede billedværktøj til dette projekt, ikke hentet fra fotoarkiver. Fælles prompt: fotorealistisk sejlbåd set skråt fra siden på skandinavisk blåt vand, fuld båd og rig, dagslys, ingen tekst eller logo. De fem motiver var henholdsvis: lille Laser-lignende jolle med ét sejl; hurtig 5,25 m sportsjolle med ét square-top storsejl og uden fok; 40-fods tursejlbåd med kahyt, storsejl og fok; AC75-inspireret monohull med foil-arme; AC72-inspireret katamaran med to skrog og foils. Disse ældre billeder er illustrationer, ikke dokumentation for bestemte virkelige både. Bådvælgeren bruger nu i stedet `model-*.webp`, der er gengivet fra spillets egne modeller.

## Kapsejladsbaner

Åbn **Opsætning → Banevalg** på forsiden eller **Menu → Banevalg** under sejlads. Vælg båd og en kort eller lang udgave af **Op/ned** eller **Trekant**. Kortet og målene opdateres med det samme. I solospil skifter du først båd, når du trykker **Start kapsejlads**. Knappen **Kapsejlads** på forsiden starter direkte med den valgte båd.

Standardbanerne tilpasser ben, bredde, rundinger og plads før start til bådtypen. I fælles løb sejler alle samme bane, dimensioneret efter den længste båd. Afstandene i oversigten er i lige linje. Kryds og rundinger gør den sejlede distance længere.

| Båd | Første ben fra start til mærke 1 | Startlinje | Gatebredde |
|---|---:|---:|---:|
| Laserjolle | 112 m | 36 m | 16 m |
| Racer 32 | 186 m | 69 m | 34 m |
| Turbåd 43 | 248 m | 92 m | 48 m |
| Foilmonohull | 496 m | 145 m | 88 m |
| Foilkatamaran | 546 m | 168 m | 104 m |

Banemodellen i version 13 bruger samme mærker, linjer og rækkefølge på kortet, i 3D og ved registrering af passager. Banen lægges på dybt vand efter vindretningen ved opsætning og ligger fast ved senere vindskift. Ruterne bygger på [Dansk Sejlunions kapsejladsbaner](https://dansksejlunion.dk/kapsejlads/information-om-maerkebaade/kapsejladsbanen). Målene er tilpasset spillet.

Alle fire standardruter er gennemsejlet med fysisk ror og trim. Separate geometriprøver dækker blandt andet rundingsside, gatevalg, tyvstart, genstart ved redning og hurtige linjepassager. Kort Trekant er derudover gennemført med seks tilsluttede browserklienter og fælles resultat. Nye spillere venter med at deltage, til værten har åbnet lobbyen igen.

Vælg **Baneeditor** i **Banevalg**, og indstil referencevinden. Vælg **Læg udkast** for et forslag, eller **Byg selv** for at placere start, mærker og mål på et tomt søkort. Redigér derefter rækkefølgen og rundingssiderne. Gemte mærker og linjer bliver liggende ved skift af båd eller vejr. **Tilpas til aktuel vind** ændrer placeringen med mulighed for at fortryde. Baner gemmes i browserens eget bibliotek og kan eksporteres og importeres som JSON. En gæst kan redigere sine egne baner. Værten vælger den fælles bane, og de andre klienter modtager modellen, når løbet startes.

## Det Sydfynske Øhav omkring Faaborg

Spillets udgave af øhavet bruger en fjerdedel af de geografiske afstande på åbent vand, mens Faaborg, Dyreborg og Bjørnø havn og bugten nordvest for Faaborg Havn er 1:1. Fra Faaborgs færgeleje er der i lige linje cirka 805 m til Bjørnø Bro, 1.754 m til Lyø Havn og 1.567 m til Avernakø Havn. Søkortets målestok viser afstandene i spillet og bruger de samme koordinater som bådene, kysterne og havnene. Standardbanerne måles direkte i spillets meter. Gemte baner og startsteder fra de tidligere kort omregnes, når de åbnes. En bane tæt på en havn flyttes samlet, så form og vindretning bevares.

Kystlinjer, veje, stednavne og marker er udtrukket og forenklet fra OpenStreetMap. Skove, krat, hegn og træer på det første kort er fra GeoDanmark, med OpenStreetMap i hullerne. Terrænhøjden er interpoleret fra Copernicus GLO-30. Det samme terræn bruges af landkontakt, kystlæ og 3D-scenen, mens bølgefeltet også bruger vandstrækningen op mod vinden. Havbunden er en beregnet spilmodel, og havnenes bygningsdetaljer er stiliserede. [Datakilder og licenser](ASSETS.md)

Kysten ved Faaborg Fjord mod Dyreborg er fra GeoDanmark (© Klimadatastyrelsen og kommunerne, CC BY 4.0). Kajkanter, kanalen og resten af øhavet er stadig fra OpenStreetMap, fordi GeoDanmark ikke har en samlet kajlinje i havnene. Dybden i bugten er fra Geodatastyrelsen: indeholder data fra Geodatastyrelsen, Danmarks Dybdemodel, 50 m opløsning, hentet 29. december 2026. Model og data er ikke egnet til navigation. [Vilkår](https://dataforsyningen.dk/data/danmarks-dybdemodel).

Søkortet tegnes i ét målforhold (`ArchipelagoData.chartPoint`), selv om verdenen ikke er bygget i ét. Søerne på søkortet er fra GeoDanmark (© Klimadatastyrelsen og kommunerne, CC BY 4.0); de bages med `node scripts/bake-chart-water.cjs <mappe med GeoPackage-filer>` efter `extract-outer-map.cjs`.

### Et andet kort: Nivå Bugt til Helsingør (udkast)

Vælges under **Kort** på startskærmen eller i Menu, eller med `?kort=oeresund`. Kortet er i fuld størrelse (1:1) fra lidt syd for Rungsted til lidt nord for Kronborg, med Ven og den svenske kyst. `assets/regions.js` har listen over kort og henter kun kortets data, når det er valgt; `assets/oeresund-data.js` bygges af `scripts/build-oeresund.cjs`. [Datakilder](ASSETS.md). Ikke til navigation.

### Havne i 1:1

Målestokken er 1:1 inden for 300 m af midten af Faaborg Havn, 105 m i Dyreborg og 85 m ved Bjørnø Bro. Derfra trækkes kortet jævnt sammen og går over i kvartmålet henholdsvis 525, 180 og 175 spilmeter fra midten. Mod vest og nordvest rækker 1:1 i Faaborg ud til bugtens bredder, 1,2-1,9 km fra midten (`reach`), så bugten har sin rigtige facon; bag bredden trækkes landet tilsvarende hårdere sammen. `fromMetric` og `toMetric` i `assets/archipelago.js` er de eneste steder, hvor omregningen sker.

| Målt i OpenStreetMap | Anslået |
| --- | --- |
| Kajkanter, moler, broers placering og længde, bygningers grundplan, veje, parkering, pæle og fyr | Vinduesinddeling, broernes bredde, vanddybde, træer, lamper, pullerter, biler og fortøjede både |

Tagskæg og rygning på husene langs havnene i Faaborg er målt på to dronefotos, som er kalibreret mod grundplanerne (cirka 1 m usikkerhed). Højderne i Dyreborg og på Bjørnø er skønnet efter fotos, og klokketårnets 31 m er en oplyst højde. Værdierne står i `LOOKS` i `scripts/extract-harbours.cjs` og `TRAITS` i `assets/harbour-model.js`. Alle andre huse har skønnede højder og farver.

Kajerne er lodrette og har dybt vand helt ind til kanten. Både, broer, moler og pæle, som er tegnet, kan også påsejles. Uden for 1:1-zonen er der kun plads til et udvalg af husene; de har rigtig størrelse, men står tættere på havnen end i virkeligheden. Faaborgs store lystbådehavn i vest ligger i bugten, og dens broer har deres rigtige længde. Den har færre både end i virkeligheden.

`SeaChart.ports[].ferryBerth` angiver skibets midte og kurs, når det ligger med agterenden mod kajen, og det punkt på kajen, hvor rampen lander. `SeaChart.ferryRoute` er den kortlagte rute mellem Faaborg og Bjørnø.

Havnene bygges første gang, man nærmer sig, som højst fire samlede mesh pr. havn og skjules på afstand. Både og pæle dannes først inden for 240 m og kviste, biler og kajinventar inden for 60 m. Lav grafik udelader det sidste. Kør `node --test tests/harbours.test.js` for målestok, dybde, kollision og færgeruten. `scripts/extract-harbours.cjs` beskriver, hvordan data hentes og bygges igen.

Kystprofilerne fra spillets tidligere komprimerede kort er bevaret i de historiske målinger. Se den aktuelle [læprøve ved Dyreborg](http://localhost:4173/?proeve=lae) og [vindkortet](http://localhost:4173/assets/vindkort.html).


## Bølger

Ved beregning af flydehøjden genbruger spillet vandstanden ved hvert prøvepunkt, mens skroget flyttes lodret. Under sejlads bruger skrogets volumenceller også vandets lodrette hastighed og vandrette acceleration. Bundkontakt, ror og foils har fortsat adgang til hele bølgefeltet.

Skrogets volumenceller deler dybde, læ og bølgeretning inden for felter på 1,5 m, mens hver celle følger bølgernes fase og dybdedæmpning præcist. Celler over den højest mulige bølgetop springes over. Afvigelsen fra den fulde beregning var under en tusindedel millimeter efter ni sekunders sejlads.

En mast i vandet møder vandpartiklernes bevægelse i den aktuelle dybde. En bølgetops bevægelse hen over overfladen og vandpartiklernes hastighed er forskellige størrelser. På foilbådene trækkes både strøm og bølgebevægelse fra mastens hastighed, før modstanden beregnes. Se [MIT om bølgebevægelse](https://web.mit.edu/fluids-modules/www/potential_flows/LecturesHTML/lec19/n6.html) og [NASA om modstand og relativ fart](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/).

Se [vandgennemgangen](gennemgang/vand/README.md) for før/efter-lag, kontrolpunkter og sejlads i mod-, tværs- og medsø.

**Bølger** og **Chop** beskriver sammen ét havspektrum. Vindsøen har otte bølgetog på ca. 2,5–11 m ved moderat vind og bliver længere, når søen vokser. De lange bølger har ti bølgetog på 12–36 m med energien fordelt som i et JONSWAP-spektrum. Længderne ligger tæt nok til, at der ikke opstår huller eller gentagelser, som øjet fanger. Korte bølger spredes mere omkring vindretningen end lange. Højden følger perioden som i en vindsø med begrænset frit stræk (`H ~ T^1,5`), så høje bølger også er længere og ikke kun stejlere. Farvandet er lavvandet og afskærmet, og kort, stejl sø er derfor det normale. [NOAA om forskellen på vindbølger og dønning](https://www.ndbc.noaa.gov/waveobs.shtml)

De korte bølger fra ca. 6 m ned til 30 cm tegnes på ny for hvert billede i to felter på 41 og 10 m ([`assets/short-sea.js`](assets/short-sea.js)). Hvert af de 56 bølgetog i et felt løber med sin egen fart, så kamme mødes, vokser og går gennem hinanden, og kammene er spidsere end dalene ([Tessendorf om simuleret hav](https://people.computing.clemson.edu/~jtessen/reports/papers_files/coursenotes2004.pdf)). De findes kun i grafikken og flytter ikke båden. De mindste krusninger ligger i en beregnet normaltekstur ([`assets/water-detail.js`](assets/water-detail.js)), som driver med vinden. Vandets glans følger den hældning, vinden giver overfladen, så spejlingen bliver mattere i frisk vind. Skumtoppe kommer på de korte kamme, der rider oven på de lange, og først når vinden er kraftig nok. Farven er grågrøn som i Østersøen og ikke tropisk blå.

Vandshaderen og bådfysikken deler bølgefelterne og dybdekortet. Spillet beregner kortere bølgelængder over lavere bund med `ω² = gk tanh(kh)` og lægger faseændringen langs indfaldsretningen. Højden kan stige på vej over en banke, før meget lavt vand dæmper bølgerne. Fronterne bruger en repræsentativ periode for hver bølgefamilie. [WMO om bølger i lavt vand](https://www.imgw.pl/sites/default/files/2021-06/guidetowave-analysisandforecasting.pdf)

[Bølgeprøven med Turbåd 43](http://localhost:4173/?proeve=boelger) åbner cockpittet i bølger fra vest. [Bølgeprøven med Laserjolle](http://localhost:4173/?proeve=boelger&baad=laser) åbner sidekameraet ved 6,2 m/s og en målhøjde på 0,82 m på åbent vand.

Hver neddykket volumencelle får ud over lodret opdrift en vandret bølgekraft beregnet ud fra det fortrængte vands masse og bølgens lokale partikelacceleration. Bølgens forside kan drive skroget fremad, og bagsiden kan bremse det. Laserjollen og Racer 32 beregner planingsløft ud fra den lokale vandstrøm langs den våde skrogbund. Når planingsløftet bærer en del af vægten, falder skrogets egen bølgemodstand. Fartloggen viser fart relativt til middelstrømmen, mens ror, sværd og foils bruger den øjeblikkelige lokale vandbevægelse. `waveComponent` er en intern testmulighed til at isolere én regelmæssig komponent. [Forsøg med bølgekraft og surf](https://www.jstage.jst.go.jp/article/jjasnaoe1968/1982/152/1982_152_192/_article/-char/en)

De tidligere målinger og klip i `gennemgang/` viser den forrige bølgekalibrering i mod- og medsø, med og uden foils. De aktuelle browsertests kontrollerer tæt vindsø, bølgedæmpning ved land, bådrespons, fælles vejr i multiplayer og samme bølgehøjder i CPU og GPU.

## Instrumenter og laylines

**Detaljer** åbner tallene fra bådens instrumenter: fart og kurs over grund (SOG, COG), fart i vandet (STW), dybde (DPT), sand og relativ vind (TWS, AWS), fart mod vinden (VMG) og topfart. Med et mærke forude vises også afstand (DTW), pejling (BTW), tid til mærket (TTG) og afstand til laylinen. Dybden bliver orange, når der er lidt vand under kølen.

På kryds tegner kortet to laylines fra næste mærke. Grøn er sidste ben på styrbord halse, rød er bagbord halse. Vinklen er den kurs over grund, som gav bedst fart mod vinden i målinger med hver båd ved 4–10 m/s. Linjerne følger varige vindskift og ikke hvert vindpust.

Foilbådenes modstand stiger brat, når vandet begynder at kavitere omkring foilerne. Modellen sammenligner kavitationstallet med et skøn over foilens største undertryk. Det sætter en øvre grænse for farten.

## Trim og besætning

Hver sejler reagerer på sin egen plads i båden. Spillet beregner punktets hastighed som `v = v₀ + ω × r` og måler ændringen i verdenskoordinater. Når båden drejer med konstant fart, mærker besætningen derfor stadig en sideacceleration. Ved et bølgeslag kan stævnen bevæge sig op, mens agterenden bevæger sig ned. Overkroppens små reaktioner er animation. Vægten følger den fysiske kropsstilling. Se [MIT om bevægelse af et stift legeme](https://ocw.mit.edu/courses/16-07-dynamics-fall-2009/419be4d742e628d70acfbc5496eab967_MIT16_07F09_Lec25.pdf#page=8).

På **Let** beregner besætningen, hvor meget oprettende moment den kan tilføje ved at flytte sig ud. Beregningen bruger `ΔM = m · g · Δarm`, hvor armen måles vandret på tværs af den krængende båd og korrigeres for stævnens hældning. Skrogets og besætningens faktiske tyngdemomenter indgår én gang i fysikken. På **Svær** vælger spilleren selv side og stilling. Turbåd 43 har fire personer på 75 kg med hver 72 liter modelleret fortrængning ved fuld neddykning. Hver persons opdrift afhænger af vandstanden ved vedkommendes plads. Se [ORC's beregning af oprettende moment, afsnit 4.4](https://orc.org/uploads/files/ORCsy/2025/2025-VPP-Documentation.pdf#page=31).

Laserens sejler går under bommen med ansigtet mod stævnen. Hånden på rorpinden går forrest over på det nye sidedæk, og agterste fod går først. Skødet hales hjem med én hånd, og først når sejleren sidder, bytter hænderne. Det er kun det, du ser (`assets/laser-crew.js`). Vægten flyttes af fysikken og kan i en vending ligge op til 13 cm til siden for den tegnede krop. Forbilledet er [ILCA-klassens vending](https://ilcasailing.org/tacking/).

På både med storsejl ændrer en bevægelse på skyderens slække halvdel, 0–50 %, bommens frie vandring mere end på den stramme halvdel. Ved 0 % er skødet sluppet helt, så vinden kan føre sejlet ud, så langt riggen tillader. På læns kan sejlet stadig trække.

[Sejladsgennemgangen](gennemgang/haandtering/README.md) viser vindlæ ved Faaborg, Laserjollens stagvending med tastatur og den målte fartforskel til Racer 32.

Ved standard kontrolhastighed tager 50–100 % cirka 2,5 simulationssekunder i begge retninger. Under 50 % øges tempoet gradvist, og hver procent giver mere linevandring på et blødt sejl. Procentviseren følger den faktiske trim. Bommens bevægelse og sejlkraften afhænger af vind og båd.

Den assisterede position 2 flytter vægten gradvist gennem båden ved sideskift; position 3 holder den tidligere side, indtil spilleren vælger position 2. Totalmassen er konstant. En browserkontrol med påtvunget kæntring målte automatisk opretning på højst 4,4 aktive sekunder for kølbådene og foilbådene i de testede forhold. Laserjollens forløb står under styring nedenfor.

Gæstens kontrolpakker bærer hvert sit sekvensnummer og den faktiske type af trim- og rorinput. Efter genforbindelse venter gæsten på et autoritativt snapshot. Snapshots kvitterer for seneste behandlede input, hvorefter nyere input genafspilles. Dette er en forenklet klientforudsigelse; længere forløb med varierende forsinkelse og pakketab mangler stadig systematisk måling.

## Sejlmodel

Vindstyrken i vejrpanelet gælder for åbent vand to meter over middelvandstanden. I både solo og multiplayer beregnes vinden i højden `z` med `U(z) = U(2) · ln(z/z₀) / ln(2/z₀)`. Med den valgte ruhedslængde `z₀ = 0,0002 m` svarer 8 m/s ved instrumentet til omtrent 9,4 m/s i 10 meters højde uden læ og vindstød. Det giver høje rigge mere kraft og kan kræve tidligere rebning. Modellen forudsætter neutral atmosfære og konstant ruhed. To meter er spillets valg af målehøjde. Se [TU Delft, Offshore Wind Climate, formel 5](https://ocw.tudelft.nl/wp-content/uploads/Module_4_offshore_wind_climate.pdf#page=5).

Fritstående fysikforsøg uden `windReferenceHeight` bruger fortsat samme frie vind i alle højder. Brug `windReferenceHeight: 2` for at gentage spillets forhold. Bådprofiler og besætningens reaktionstider er tilnærmelser, som endnu mangler sammenligning med målinger om bord.

Vindfeltets vektorer beskriver luftens bevægelse **mod** en retning i verdenskoordinater; vindinstrumentet viser, hvor vinden kommer **fra**. Et sejlpunkt bruger luftens lokale hastighed minus punktets hastighed. Punktets hastighed indeholder bådens translation, rulning, pitch, yaw og for storsejlets angrebspunkter bommens bevægelse. Skrogets position bruges til vandkontakt og grafik. Fysikken integrerer translation og rotation om det aktuelle tyngdepunkt og omregner tilbage til skrogets bevægelse. Det er en forenklet model: de bløde jollers kraftintegral bruger de vandrette komponenter og medtager ikke fuld 3D-strømning rundt om sejlet.

Laserens storsejl og Racer 32's storsejl og fok er et net af tråde med vægt, som luften skubber til (`assets/simulation/sail-cloth.js`). Båden mærker dem kun gennem mast, stag og skøder. De andre bløde storsejl integreres over tre højdesektioner; hver får sin egen relative vind, angrebsvinkel, effektive dybde og belastning. Et separat forsejl tælles én gang. Lift- og dragkoefficienterne, stallovergangen, skødets maksimale fem graders elastiske overtræk og dæmpningen er spilparametre, ikke vindtunnelmålinger. Sektionsarealerne summerer til modellens referenceareal. Det stive katamaransejl beregnes som ét vingeareal med flap og separat fok, mens monohullens to synlige sejlduge tilsammen er ét hovedsejl. Foilriggene bruger ét repræsentativt angrebspunkt pr. sejl; der er ikke implementeret et fuldt sektionsintegral for dem.

`state.rig` opdateres ved hvert fysiktrin og indeholder sejlets side, sideskift, bug, twist og fyldning. Besætningens placering styres separat. Skødet begrænser bommens vinkel og kan kun trække, når det er stramt. Andre bådes bevægelser interpoleres mellem serverens opdateringer. Animationen følger simulationstiden og står stille ved pause.

[Se Laserjollen blafre og fylde sejlet igen](gennemgang/sejldug/sejldug.mp4). Storsejlets bug reagerer på vindtrykket med forskellig hastighed forneden, i midten og i toppen. Fokken reagerer på sit eget tryk. Når en del af sejlet mister trykket, bevæger folderne sig fra forlig til agterlig med en hastighed, der afhænger af den relative vind. De små folder påvirker lys og lyd. De giver ingen ekstra fremdrift oven i de beregnede sejlkræfter. Lav grafik bruger færre punkter til at tegne den samme bevægelse.

Folder fra skødbarmen, buler mellem sømmene og vandrende krusninger lægges på dugens belysning i shaderen. De følger sejlets last, vindstyrke og grad af blafren, men ændrer ikke sejlkræfterne.

På **Svær** kan et vindskift på læns slå en udslækket bom over. Skødet fanger bommen, og ændringen i bommens bevægelse påvirker bådens drejning. Vindpust og sejlets angrebsvinkel bestemmer, hvor meget den bløde dug blafrer. Den samme bevægelse påvirker sejlkræfter, grafik og lyd. Katamaranens vinge er stiv, mens fokken kan blafre. [RYA om kurser og ustabilitet på læns](https://www.rya.org.uk/training/do-you-know-your-points-of-sail/) · [North Sails om blafrende sejl og rorbalance](https://www.northsails.com/en-us/blogs/north-sails-blog/steering-upwind)

Modellen bruger samme lokale vindfelt i pust og på vandet, men er ikke en målt CFD- eller vindprofilmodel. Code 0 og spiler bruger ét repræsentativt angrebspunkt og en kalibreret blanding af løft og tryk. Se [NASA om relativ hastighed](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/velocity-effects/), [NASA om stall og modstand](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/inclination-effects-on-drag/), [North Sails om bomnedhal og twist](https://www.northsails.com/en-us/blogs/north-sails-blog/albacore-tuning-guide) og [UK Sailmakers om Code Zero](https://www.uksailmakers.com/racing/spinnakers/code-zero/). `tests/sail-state.test.js` kontrollerer blandt andet vindstille, relativ vind, kvadratisk kraft, spejling, sideskift og pause. `npm run test:six-rigs` anvender seks separate browserklienter og den lokale WebSocket-tjeneste til at kontrollere rigtilstande; den tester ikke et fuldt løb eller længere forsinkelse. Optagelser kan genskabes med `node scripts/record-sails.cjs`.

## Bådene og spileren

Sejlbådene er Laserjolle (4,23 m), Skiff 49 (4,99 m), Hobie 16 (5,05 m, strandkatamaran; farter og skrogenes løft er skøn), Nordisk Folkebåd (7,68 m), Racer 32 (9,75 m), Turbåd 43 (13,1 m), 12 Metre (21,2 m), foilmonohull og foilkatamaran. De gamle interne identiteter `dinghy` og `yacht` er bevaret i live-protokollen af hensyn til kompatibilitet. Racer 32 er en fiktiv 9,75 m kølbåd. Sejlklar masse er 2.034 kg inklusive 760 kg ballast og fire besætningsmedlemmer på hver 80 kg. Position 3 flytter besætningen ud i trapez. Deres led og masse indgår i tyngdepunkt og inerti. Turbådens model vejer 9.600 kg inklusive fire besætningsmedlemmer på tilsammen 300 kg og har separat ballast og inerti. Besætningens fire positioner indgår i tyngdepunktet og følger den samme animation hos alle spillere. Billederne `assets/model-*.webp` er optaget fra spillets egne 3D-modeller.

Folkebåden er 7,68 × 2,20 m, klinkbygget, vejer 1.930 kg med 1.000 kg jern i en lang køl og har 24 m² storsejl og fok uden spiler. Målene følger [klassereglerne](https://folkboats.com/wp-content/uploads/2025/03/NORDIC-FOLKBOAT-CLASS-RULES-2025-2028-incl-spinnaker.pdf); farten er sammenlignet med [klassens årbog](https://www.folkboats.com/yearbook2019/files/assets/basic-html/page28.html) og [Keel Index](https://keelindex.com/boat/nordic-folkboat). Hun har ingen motor i spillet.

12 Metre er en klassisk kapsejler efter Vim (US-15, 1939): 21,18 × 3,66 m, 13,7 m i vandlinjen, 2,7 m dybgang, 27,4 t og 179 m² sejl op mod vinden ([klasseforbundets tal](https://www.12mrclass.com/vim)), med spiler til læns, rat og elleve om bord. Hun har ingen motor i spillet. Skroglinjer, spilerens areal, fordelingen af vægten og farterne er skøn.

Turbåd 43 har tre ekstra forsejl. **Code 0** er et fladt sejl på 90 m² til skæring og halvvind i let vind. Den hvide **gennaker** på 130 m² har en rundere facon til slør. **Spiler** på 145 m² sættes med spilerbom til dybt slør og læns. Hvert sejl har sit eget arbejdsområde i den relative vind. Arealer og grænser er spilkalibrering. [UK Sailmakers om Code 0 og asymmetriske sejl](https://www.uksailmakers.com/2025/04/11/code-zero-reaching-spinnaker/) · [North Sails om gennaker og symmetrisk spiler](https://www.northsails.com/blogs/north-sails-blog/selecting-the-right-downwind-sails-for-your-multihull)

Racer 32 har én **gennaker** på 103 m², som sættes fra et bovspryd, der skydes ud under hejsningen. Den er stærkest omkring 130-150° fra vinden. Holder du for højt, eller blæser det for hårdt, krænger båden, og roret slipper, så hun skærer op. Slæk da gennakerens skøde helt, og fald af, eller tag sejlet ned. På let niveau venter besætningen i mere end cirka 11 m/s og tager sejlet ned, hvis båden bliver liggende.

Tryk **F**, eller på sejlets navn ved skødet, for at åbne sejlmenuen. Hvert sejl har sin egen skive, og båden står i en ring ovenover med de sejl, hun har oppe. Tryk på en skive, på sejlet i ringen eller på skivens tal for at sætte sejlet eller tage det ned: **1-3** er fuldt storsejl og de to reb, **4** fokken, **5** storsejlet, **6** gennakeren, **7** Code 0 og **8** spileren. Et nyt tryk undervejs vender sejlet om. Buen viser, hvor meget af sejlet der er oppe. **F** eller **Esc** lukker menuen. Hvert sejl sættes for sig: At sætte ét sejl tager ikke et andet ned. Er flere sejl oppe, vises de som små billeder ved skødet. Tryk på et billede, eller på **9** i sejlmenuen, for at vælge, hvilket sejl skødet styrer.

Besætningen trimmer det ekstra sejl, indtil du selv regulerer skødet. Slækker du for meget, krøller forliget først og falder så sammen. Hal hjem, eller fald af, for at fylde sejlet igen. Haler du for hårdt, staller det og trækker mindre. Sejlet åbner sig først, når det næsten er oppe, og giver et ryk i båden, når det fyldes. Under en bomning skifter spilerbommen side, mens sejlet står foran stævnen.

Slækker du storskødet helt på Racer 32 eller Turbåd 43, slækkes fokken også, så båden taber fart. Indstiller du fokkeskødet selv, bliver det stående.

Brug sejlmenuen til at tage storsejlet ned eller rulle fokken ind på alle både med de sejl. Et nedtaget storsejl ligger på bommen, og Laserjollens sejl rulles om masten. Begge dele giver stadig en smule vindmodstand. Katamaranens stive vinge kan ikke tages ned på vandet. Brug **Lav kraft** i stedet.

Vælg ét ekstra sejl ved skødet. Ved skift tages det første ned, før det næste sættes, for de deler fald. Hver sætning eller bjærgning tager fire simulationssekunder. Fokken bliver stående, til du selv ruller den ind. Bag et ekstra sejl får den kun lidt vind og tager lidt af det ekstra sejls kraft, så båden sejler bedst med fokken rullet ind. På **Svær** bliver det valgte sejl oppe ved kursændringer. Dugen blafrer og giver modstand, når den mister vinden. Fald af for at fylde sejlet igen, eller tryk på det valgte sejl for at tage det ned. På **Let** venter besætningen på en egnet kurs, bjærger sejlet efter fire sekunder uden for dets arbejdsområde og sætter det igen, når forholdene passer. Vælg **Reb storsejl** direkte i bundbjælken på Laserjollen, Racer 32 og Turbåd 43. På foilmonohullen hedder kontrollen **Reb begge sejl**. På foilkatamaranen reducerer **Vinge og fok** vingens belastning med fladere vingeflap og gør fokken mindre. Under **Instrumenter → Forsejl og skøde** kan du vælge mindre fok på Turbåd 43. På **Svær** vælger du her også, hvilket sejl skødet og piletasterne styrer.

Katamaranen har et opdelt stift vingeprofil med flap og en separat, blød fok. Vinge og fok tæller tilsammen 260 m² i kraftmodellen; flap og profil er dele af vingens areal og giver ikke et ekstra areal. Vingens flap, twist og fokkens vinkel skifter gradvist. Seksbrowserkontrollen bruger den rigtige live-tjeneste; bådkontakt er også kontrolleret med to rigtige klienter. Det fulde seksbådsløb brugte seks Laserjoller, mens den særskilte rigprøve omfattede alle fem bådtyper.

## Bådenes udstyr

Hver båd viser kun det udstyr, den har. Knapperne ligger i bundbjælken. Alt kan også trykkes på selve båden: Peg på en del, så lyser den op med sit navn. Et tryk åbner et kort med alt, delen kan. Sejl, der er nede, sættes fra det sted, de ligger: bommen, forstaget eller fordækket. Knappen med hånden viser navnene på alle dele. Den sidder på bjælkens kant og på en telefon i menuen. Så finder man også dem, der er skjult bag et sejl. En grå knap viser hvorfor, den ikke kan bruges nu. Hjælpen (H) viser listen for den valgte båd. Fanen på bjælkens kant eller tasten 7 skjuler bjælken. På en telefon bliver styreknapperne stående.

| Tast | Funktion | Laserjolle | Racer 32 | Turbåd 43 | AC75 og AC72 | Færgen |
| --- | --- | --- | --- | --- | --- | --- |
| F, Skift+F | Rul fok ind og ud | | ja | ja | | |
| L | Slip skøder | ja | ja | ja | ja | |
| I | Læg bi | | ja | ja | | |
| K, Skift+K | Kicker | ja | ja | ja | | |
| T, Skift+T | Skødevogn | | ja | ja | | |
| O | Bomsikring | | | ja | | |
| J | Sværd | ja | | | | |
| U | Ror op og ned | ja | | | | |
| M | Motor til og fra. Sejlene tages ned og sættes igen | | ja | ja | | altid til |
| P | Autopilot | | | ja | | ja |
| Y, 8, 9 | Anker, kortere og længere line | ja | ja | ja | ja | ja |
| 4 | Fortøj ved bro | ja | ja | ja | ja | M |
| 6 | Fendere | | ja | ja | | ja |
| 5 | Bøje | | | ja | | |
| Q E | Bovpropel, mens motoren er til | | ja | ja | | ja |

Når motoren er til, styres Turbåd 43 og Racer 32 som færgen: ↑ og ↓ flytter gashåndtaget og standser i neutral, N eller mellemrum er neutral, og X bremser. Håndtaget er det samme på begge både og ligger i `assets/ferry-bridge.js`; `assets/engine-lever.js` tilføjer sejlene. Trykker du M igen, sættes de sejl, der stod før, og blæser det 10 m/s eller mere, foreslår spillet et reb.

Når motoren er til, ligger alt til havnen fremme i bjælken: fendere, fortøjning, anker, bøje og autopilot har hver sin runde knap med sin tast. Det gælder også RIB, jetski, Mahogni og færgen. På en telefon ligger de mindst brugte bag Mere, og H åbner stadig hele gruppen. Under sejl er de samlet under Havn.

Q og E flytter vægten under sejl. For motor drejer de i stedet båden med bovpropellen, så længe tasten holdes: Q skubber vand mod bagbord, så stævnen drejer mod styrbord, og E gør det modsatte, ligesom på færgen. I vindstille drejer Turbåd 43 90° på 13 sekunder og Racer 32 på 10. I 14 m/s vind er turbåden 37 sekunder om det, og med fart i båden virker bovpropellen næsten ikke. Turbådens sidder i en tunnel i stævnen. Racerens klappes ned under skroget, når motoren startes. Tegningen ligger i `assets/bow-thruster.js`.

Værktøjerne står samlet i `assets/gear-panel.js`, og `assets/gear-view.js` tegner udstyret på båden. `assets/gear-dock.js` samler knapperne i bundbjælken: ét felt for hver gruppe (Sejltrim, Sværd og ror, Havn), som folder ud over bjælken ligesom Reb. `assets/part-grips.js` ved, hvor på båden hver del sidder, `assets/part-actions.js` giver en liste over alt, delen kan, og `assets/part-card.js` viser listen som et kort ved delen. Kræfterne er beskrevet i `docs/udstyr.md`, og ordrerne i `docs/udstyr-aftale.md`.

## Færgen Lillebjørn

M/F Lillebjørn sejler mellem Faaborg og Bjørnø. I spillet er den en motorbåd med sin egen kommandobro. Længden på 12,50 m, bredden på 4,23 m, dybgangen på 2,03 m og pladsen til 20 passagerer eller én lille bil er [offentliggjorte tal](https://www.ferry-site.dk/ferry.php?id=lillebj%C3%B8rn1994&lang=da). Motoren er én [Perkins M215C på 158 kW](https://www.faergejournalen.dk/Oe_faerger/lillebjoern_1994.html), og [AIS har vist 8,5 knob](https://shipinfo.net/topos/vessel/mmsi/219004145) på ruten på 3,3 km. Der er ingen offentliggjort topfart. Vægten på cirka 22 ton, skruens størrelse, bovpropellens kraft og rampens mål og tider er skøn.

I havnene dæmper moler og kajer bølgerne. Spillet ser efter åbent vand i 16 retninger fra hvert sted, og et bassin med land næsten hele vejen rundt får kun en tiendedel af søen udenfor. Færgens stivhed og dæmpning mod rulning er skøn ud fra vægt og bredde. Hun retter sig langsomt op uden at svinge over til den anden side. Med fuldt ror frem og tilbage ved 4 knob krænger hun højst cirka 1,3 grader, og et vindstød på 10 m/s giver under én grad.

| Tast | Virkning |
| --- | --- |
| ↑ ↓ | Gashåndtag frem og bak. Det standser i neutral. |
| N | Neutral: skruen kobles fra, og færgen glider videre |
| X | Brems: motoren bakker selv, til færgen ligger stille |
| ← → | Ror |
| Q E | Bovpropel. Q skubber vand mod bagbord, så stævnen drejer mod styrbord. E gør det modsatte. |
| F | Sænk eller hæv agterrampen |
| M | Fortøj eller kast los. Færgen kaster også selv los, når der gives gas frem |
| L K T | Lanterner, projektør og horn |

Færgen skal føles tung. I gear trækker skruen straks med tomgang, og motoren er 4-5 sekunder om at nå fuld kraft. Gearet går gennem neutral, og roret drejer 18° i sekundet. Når roret slippes med skruen i frem, stopper rorsmanden svinget, også ved lav fart. Færgen løber videre i over et minut, når skruen står stille. Bovpropellen virker bedst ved lav fart, og skruen trækker agterenden til siden, når der bakkes.

Læg til med agterenden mod kajen, fortøj, og sænk rampen. Så går passagererne i land én ad gangen, og nye går om bord og sætter sig. Hver tredje tur tager en bil. Den bakker om bord, så den kan køre forlæns i land. Rampen kan ikke sænkes over 2,5 knob.

Kræfterne ligger i `assets/simulation/ferry.js`, modellen i `assets/ferry-model.js`, betjeningen i `assets/ferry-bridge.js` og lyden i `assets/ferry-audio.js`. Skipperen, passagererne og bilerne bevæger sig i `assets/ferry-people.js`: hænderne holder om rattet eller gashåndtaget, og hvert færgeleje har sin egen vej til byen uden om huse, kran, pullerter og lygtepæle. Lemmen lægger sig på en kort rampe, som er skåret ned i kajen (`assets/ferry-landing.js`). Rampen er kun tegnet: et skrog møder stadig kajen langs dens kant. Skruestrøm, bovstråle og dieselrøg tegnes i `assets/ferry-effects.js`: strømmen følger skruens retning og rorets vinkel, og røgen bliver mørk, når motoren skal yde hurtigt. Kameraet **Styrehus** (C) ser ud gennem forruderne. Modellen er tegnet efter fotografier, som ikke indgår i spillet.

## RIB 600

En åben gummibåd med to påhængsmotorer på 300 hk. Den er 9,45 m lang og 2,70 m bred. Farten ved hvert omdrejningstal og tiderne til 20 og 30 knob er målt på en rigtig båd af samme størrelse. Spillet rammer dem alle inden for 5 %:

![Målt og simuleret fart](docs/billeder/rib-fart.svg)

| | Målt | Spillet |
| --- | --- | --- |
| Topfart, 2300 kg | 52,2 knob | 53,5 knob |
| Topfart, let last | ca. 55 knob | 54,8 knob |
| 0-20 knob | 5,1 s | 4,9 s |
| 0-30 knob | 6,8 s | 6,9 s |

Spillet begynder med let last. `npm run measure:rib` sejler målingerne igen og tegner grafen.

| Tast | Virkning |
| --- | --- |
| ↑ ↓ | Gashåndtag frem og bak. Det standser i neutral. |
| ← → | Rat. Begge motorer drejer. |
| Q E | Drej på stedet mod bagbord eller styrbord: den ene motor går frem, den anden bak |
| X | Brems, til båden ligger stille |
| N | Neutral |
| M | Fortøj eller kast los |
| U J | Vip motorerne helt op af vandet eller helt ned med ét tryk. Et tryk til standser dem undervejs. Med fart på går de kun til yderste trim |
| + − | Trim motorerne op og ned, så længe tasten holdes. Shift + ↑ ↓ virker også |
| O | Auto-trim til og fra |
| L T | Lanterner og horn |

Motorerne og rattet følger hinanden: op til 32° ved lav fart og cirka 10° ved fuld fart. Med fuldt rat lægger båden sig 25-30° ind i svinget og tegner en cirkel på 11-30 m, som på film. Trimmet hæver eller sænker stævnen. Trimmet ned er bedst til start og sving, cirka 5° op giver mest fart, og for højt hopper stævnen, og skruerne suger luft.

Bunden er delt i strimler på tværs af skroget. Hver strimmel møder vandet med sin egen fart og vinkel, så opdrift, pukkelfart, krængning i sving, hop og slag kommer af det samme tryk. Skruerne mister trykket, når de slår luft ned i vandet eller kommer fri af det. På Let tager rorsmanden selv gas af, når båden flyver. På Svær gør spilleren det, og fuld gas i høj sø kan vælte båden.

Kræfterne ligger i `assets/simulation/powerboat.js` og skrogets linjer i `assets/simulation/powerboat-lines.js`. Modellen er `assets/rib-model.js`, betjeningen `assets/craft-helm.js`, kameraerne `assets/craft-camera.js` og lyden `assets/outboard-audio.js`. `assets/fast-water.js` lægger propelstrømme, sprøjt og skum ud fra fart, tryk og våd bund. `assets/craft-kit.js` er byggeklodserne til modellen. Dele, der er lavet til RIB'en, kan bruges af de næste hurtige fartøjer.

## Jetski 320

En vandscooter på 3,66 m med 320 hk og én fører. Den vejer 367 kg tør. Topfarten er målt med GPS på en rigtig af samme slags. De 4 sekunder til 100 km/t er spillets mål. Den rigtige brugte 5,7 sekunder i den video, tallene kommer fra.

| | Mål | Spillet |
| --- | --- | --- |
| Topfart | 118,9 km/t (64 knob) | 119,8 km/t |
| 0-100 km/t | 4,0 s | 3,9 s |

| Tast | Virkning |
| --- | --- |
| ↑ | Gas, så længe tasten holdes. Slip, og motoren går i tomgang |
| ↓ | Brems, og bak bagefter: spanden går ned over strålen og vender den |
| ← → | Styr. Strålen drejer med |
| Q E | Læn dig mod bagbord eller styrbord |
| N | Hold gassen, hvor den er |
| + − | Trim dysen op og ned. Shift + ↑ ↓ virker også |
| X M | Brems til stop, fortøj |

Pumpen kaster vandet bagud hurtigere, end det kommer ind, og trykket er forskellen. Derfor drejer jetskien mindre uden gas, og derfor løber motoren op i omdrejninger, når indsuget kommer fri af vandet. Slipper man gassen i fart med styret drejet, holder motoren lidt kraft til svinget, som på en ny vandscooter. I et sving bider pladen under agterenden og finnerne på siden, til de suger luft, og skroget lægger sig cirka 26° indad. Føreren er med i vægten: hofterne glider ud over sædet, og benene tager stødene. I luften retter føreren jetskien op med kroppen, så den lander, som den skal. Vælter den, falder føreren af, snoren om håndleddet stopper motoren, og inden for syv sekunder er føreren oppe igen bagfra.

Fysikken ligger i `assets/simulation/jetski.js` og bruger samme V-bund som RIB'en i `assets/simulation/powerboat.js`. Modellen er `assets/jetski-model.js`.

## Mahogni V12

En lakeret mahognibåd på 8,45 x 2,60 m med to V12-motorer på 220 hk, aksler og ror. Mål, vægt og fart følger de italienske sportsbåde fra 1960'erne og 70'erne, som de står i salgsannoncer.

| | Mål | Spillet |
| --- | --- | --- |
| Vægt | ca. 2800 kg | 2805 kg |
| Dybgang | 0,60 m | 0,62 m |
| Topfart | 40 knob | 40,5 knob |
| Marchfart | ca. 32 knob | 32,6 knob ved 3800 omdrejninger |

| Tast | Virkning |
| --- | --- |
| ↑ ↓ | Gashåndtag frem og bak. Det standser i neutral |
| ← → | Rat. De to ror drejer |
| Q E | Drej på stedet: den ene motor går frem, den anden bak |
| X N | Brems til stop, neutral |
| M 6 | Fortøj eller kast los, fendere ud eller ind |
| L T | Lanterner og horn |

Akslerne sidder fast, så der er ingen trim. Rorene sidder i skruevandet og virker næsten ikke, før der løber vand forbi dem. I havn drejer man derfor med motorerne: 90° på cirka 12 sekunder næsten på stedet. Starten er rolig. Stævnen løfter sig til 6° ved 11 knob og falder igen, når båden planer, og 20 knob nås på 6,5 sekunder. Et halvt sving ved 32 knob tager 11 sekunder, og båden lægger sig 18° indad.

Bunden er flad agter, 12°. Vandet løber ud under plankerne og forlader hende ved kanten midtskibs som en bred, flad skumplade, og mellem pladen og skroget ligger mørkt, glat vand, som på film. Skroglinjer og motorer ligger i `assets/simulation/powerboat-lines.js`, og kræfterne er de samme som RIB'ens i `assets/simulation/powerboat.js`. Modellen er `assets/mahogni-model.js`.

## Skiff 49

En skiff til to med vinger, selvvendende fok og gennaker på sprit. Mål, vægt og sejl følger den olympiske tomandsskiff. De to sejlere vejer mere end båden, så deres plads afgør balancen.

| | Mål | Spillet |
| --- | --- | --- |
| Længde og bredde med vinger | 4,99 x 2,90 m | 4,99 x 2,90 m |
| Skrog, og sejlklar uden besætning | 94 kg, ca. 125 kg | 94 kg, 125 kg |
| Besætning | 150-170 kg | 160 kg |
| Sejl på kryds, og gennaker | 21,2 m², 38 m² | 21,2 m², 38 m² |
| Kryds i 10 knob vind | 7,9 knob | 8,0 knob |
| Med gennaker i 10 knob vind | 11,5 knob | 11,5 knob |
| Topfart med gennaker | ca. 25 knob | 24,7 knob i 24 knob vind |

Farten i 10 knob vind er [målt med GPS](https://doi.org/10.1017/S0373463325101355) på rigtige både. Fart i spillet på fladt vand:

| Vind, knob | 6 | 8 | 10 | 12 | 14 | 18 | 22 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kryds, 46° fra vinden | 5,0 | 6,6 | 8,0 | 9,0 | 9,9 | 10,5 | 8,6 |
| Med gennaker på bedste kurs | 7,3 | 9,8 | 12,4 | 14,8 | 16,9 | 20,7 | 24,2 |

| Tast | Virkning |
| --- | --- |
| 1 2 3 | Begge inde, den ene i trapez, begge i trapez |
| Q E | Flyt vægten til bagbord eller styrbord |
| Z X | Flyt vægten agter eller frem |
| F | Sejlmenuen, som på de andre både |
| N | Balancehjælp til og fra på **Svær**. På **Let** er den altid til |
| J K L Y 4 | Sværd, kicker, slip skøderne, anker, og fortøj ved bro |

Hun planer tidligt og uden en pukkel, hun skal over. På **Let** finder de to selv deres plads. På **Svær** sætter du selv vægten med 1, 2, 3 og Q/E. De giver sig lidt inden for trinnet, som man gør i trapezen ved at bøje i hofterne, men går aldrig et helt trin ind eller længere ud, end du har valgt. Det lille skridt inde i skroget tager de også selv, ellers lå hun på siden, så snart hun stopper. Sender du dem ud uden fart, vælter hun ind over dem. Med balancehjælpen (N) går de to selv indad, når vinden slipper, men aldrig længere ud, end du har valgt. Går de for langt frem i hårde bølger, graver stævnen sig ned, og hun stopper brat eller slår en kolbøtte. Efter en kæntring stiller de sig på sværdet og har hende oppe igen inden for syv sekunder.

Tal, vinger og balancehjælp ligger i `assets/simulation/skiff.js`, modellen i `assets/skiff-model.js` og lyden i `assets/skiff-audio.js`. Alle andre kræfter er de fælles i `physics.js`.

## Windsurfer

Et bræt på 2,20 x 0,95 m og 196 liter med sejl fra 4 til 9 m² og enten finne eller foil. Sejl og finne vælges på startsiden, eller med **4-9** og **F** på vandet, når brættet ligger stille.

| | Mål | Spillet |
| --- | --- | --- |
| Bræt | 11,25 kg | 11,25 kg |
| Mast ved 8 m² | ca. 4,9 m | 4,95 m |
| Topfart med finne | ca. 30 knob | 29,7 knob i 14 m/s |
| Topfart med foil | ca. 34 knob | 33,7 knob i 17 m/s, 35,2 i 18 m/s |

Fart med 8 m² på den bedste kurs, på fladt vand:

| Vind, m/s | 4 | 5 | 6 | 7 | 8 | 10 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Finne, knob | 4 | 6 | 8 | 22 | 24 | 27 | 29 |
| Foil, knob | 4 | 18 | 21 | 24 | 25 | 28 | 30 |

| Tast | Virkning |
| --- | --- |
| ↑ ↓ | Hal sejlet ind, eller slæk det |
| ← → | Drej. Sejleren tipper riggen frem for at falde af og bagud for at luffe |
| Q E | Læn dig mod bagbord eller styrbord. Væk fra sejlet hænger du lavt og langt ude og står imod et vindstød |
| Mellemrum T | Pump med sejlet, så længe tasten holdes |
| W S | Med foil på **Svær**: løft eller sænk brættet med vægten på fødderne. Ellers som ↑ og ↓ |
| X N | Slip sejlet, så det flagrer frit |
| P | Pause. På de andre både er det mellemrum |

Der er intet ror. Når riggen tippes frem, flytter sejlets tryk sig foran finnen, og brættet falder af. I fart lægger sejleren vægten på kanten og svinger på den. Fra cirka 6-7 m/s vind kommer brættet op at plane. Så går sejleren bagud i stropperne og hænger i trapezen. Med foil løfter vingen brættet fri af vandet, og kun mast og vinge er tilbage.

På **Let** slækker sejleren selv i vindstød. På **Svær** er håndtaget bommens vinkel. Haler man for meget ind, trækker sejlet sejleren over. I vind fra 5 m/s kommer han op igen med vandstart: riggen svømmes rundt mod vinden, og sejlet løfter ham op. I svagere vind kravler han op og haler sejlet op i snoren.

### Når det går galt

Årsagen afgør faldet. Først kommer et tegn, og på **Svær** kan man nå at redde den. På **Let** redder sejleren sig selv, men tegnene ses stadig.

| Det sker | Tegnet | Faldet | Det redder den |
| --- | --- | --- | --- |
| Vindstød i trapezen | Sejlet rykker ham op | Slynges frem over næsen med riggen | Slæk med ↓ |
| Vinden forsvinder | Han synker ned på hælene | Bagover til luv | Læn dig ind over brættet med Q eller E |
| Næsen graver sig ned | Sprøjt og brat fald i fart | Frem over næsen, og riggen vælter bagefter | Slæk, og fald ikke så langt af |
| Finnen slipper | Halen skrider ud | Brættet drejer væk under ham | Slæk, og fald lidt af |
| Foilen suger luft | Brættet står for højt | Vingen mister løftet, og brættet smækker ned | Sænk med S |

Uden reaktion giver ni minutter i 8-12 m/s med vindstød omkring 11 fald med finne. Den, der svarer på tegnene efter et halvt sekund, falder et par gange.

Faldene ligger i `assets/simulation/windsurf-falls.js`. De andre kræfter og bevægelser ligger i `assets/simulation/windsurf.js`, modellen i `assets/windsurf-model.js`, betjeningen i `assets/windsurf-helm.js` og lyden i `assets/windsurf-audio.js`. Sejlet har sin egen beregning af tryk og bruger ikke de andre bådes sejldug.

## Start på land

Med RIB 600 og Jetski 320 kan turen begynde på havnepladsen i Faaborg. Under **Fri sejlads begynder** på startsiden er der tre valg: **På vandet**, **Ved rampen med bil og trailer** og **Oppe i byen med bil og trailer**.

### Gennem byen

Fra den øvre by er der cirka 500 m ned til rampen: gennem de gamle gader, ned ad bakken til havnen og ad Kanalvej. Panelet viser et kort, der drejer med bilen, og hvor næste hjørne er. Ruten er kun et forslag. Bilen kan køre overalt på land inden for 300 m fra havnen.

Huse, parkerede biler, træer, bænke og kajkanter kan ikke køres igennem. På **Let** bremser føreren selv før en mur. På **Svær** rammer bilen den. Traileren skærer hjørnerne af, så de skal tages i en stor bue. Grus og græs giver mindre greb end asfalt.

Gader, huse og grundplaner kommer fra OpenStreetMap. Kanalen fra inderhavnen langs Kanalvej er skåret ind i Fyns kystlinje efter OpenStreetMap og luftfoto, med kajmure, træbro ved mundingen, rørføring under Kanalvej og småbåde langs nordmuren (`assets/kanal.js`). Kanalvej 17 er bygget op efter fotos og luftfoto (`assets/kanalvej.js`); højder og vinduer er aflæst med cirka 10 cm usikkerhed på hjørnehuset og mere på de andre fløje. De øvrige huse langs ruten har skønnede højder og farver.

### Ved rampen

Der er ingen trin og ingen bestemt rækkefølge. Bil, trailer, surringer, strop, line, motorer og håndbremse har hver sin tilstand og kan bruges når som helst. Kun fysikken sætter grænser.

**Hurtigt:** Slip håndbremsen med mellemrum, bak ned ad rampen med ↓, tryk **E**, når båden er i vandet, gå om bord med **B**, og sejl. **Grundigt:** Styr selv strop, spil, line og motorer med tasterne 1-7.

| Tast | I bilen |
| --- | --- |
| ↑ | Gas. Bremser, hvis bilen ruller baglæns |
| ↓ | Bremser og bakker derefter. Korte tryk flytter bilen en håndsbredde ad gangen |
| ← → | Rat. Bilen drejer mindre ved høj fart |
| Mellemrum | Håndbremse. Kan også trækkes i fart |
| E | Bruger det nærmeste: frigør båden, spænder den fast, kobler traileren til, går om bord, kaster en line eller trækker bilen op |
| B | Skifter mellem bil og båd, når de er højst 32 m fra hinanden |
| 1 2 | Surringer og strop, på og af |
| 3 4 | Spil ind og ud, så længe tasten holdes |
| 5 | Line fra båden til broen |
| 6 | Motorer op eller ned |
| 7 | Trailer til og fra krogen |
| C | Kamera: følg bilen, oppefra, bakkamera, fra broen |
| P | Bilen parkerer selv |
| R | Sæt tilbage |

Knapperne i panelet gør det samme. **Direkte i vandet** og **Sæt tilbage** virker altid. **Tip** og **Hjælpelinjer** kan slås fra.

På **Let** holder spillet traileren lige, når bilen bakker, og ← → siger, hvor traileren skal hen. På **Svær** er der ingen hjælp: Traileren går modsat rattet.

Hvert hjul har sin egen vægt og sit eget greb: 0,92 på tør beton og asfalt, 0,45 på våd og 0,25, hvor der gror alger. Firehjulstrækket slår til på rampen. Motor, gear, bremser og affjedring er sat, så bilen uden trailer når 100 km/t på 11,6 s og standser derfra på 45 m. Testede pickupper af samme størrelse ligger på 11-12 s og cirka 42 m. Med RIB'en på krogen er den omkring to og en halv gang så længe om det.

Det kan blandt andet gå sådan:

- En løs båd glider af, når man bremser hårdt på rampen, og plasker i vandet.
- Slippes båden på land, bliver den liggende. Spillet trækker den op igen.
- Uden håndbremse ruller bilen langsomt ned ad rampen.
- For langt ude flyder bilen kort, tager vand ind og går i stå. E trækker den op med et tov.
- Med surringerne på løfter båd og trailer sig sammen.
- En båd uden fører driver væk med vind og strøm. Hent den med linen.
- Sejl båden ind over traileren, tryk E, og kør den op. Ligger hun skævt, bakkes hun lidt ud og ledes lige ind.

Rampen ligger i `assets/simulation/slipway.js`, byens gader i `assets/simulation/town.js`, bilen i `assets/simulation/pickup.js`, traileren og båden på den i `assets/simulation/tow.js`. Modellerne er `assets/tow-model.js`, betjeningen `assets/launch.js`, kortet og kameraet i byen `assets/town-drive.js`, gaderne tæt på `assets/town-streets.js`, føreren `assets/launch-hand.js`, bilens motor og dæk `assets/pickup-audio.js` og de små lyde `assets/launch-audio.js`.

## Visuel kontrol og ydelse

**Grafikkvalitet** står på **Auto** som standard. Ved vedvarende lav billedhastighed forenkler spillet blandt andet sejldug og kystdetaljer. Det kan sænke 3D-opløsningen, selv når browseren mangler tidsmålinger fra grafikkortet. Detaljerne vender gradvist tilbage, når der er plads til dem. Du kan også vælge **Lav**, **Mellem** eller **Høj**. Alle niveauer bruger samme sejlfysik, vejrsigt, kystkonturer og synsafstand til andre både. Se [den tidligere ydelsesmåling](gennemgang/ydelse/README.md) for målemetode og billeder.

Bådenes geometri og animationer bygges i `index.html`. `gennemgang/modelkontrol/sammenlign.html` sammenstiller den aktuelle model med de valgte referencebilleder, herunder et manuelt justerbart overlay. Referencerne er kun til kontrol og er ikke spillets assets. `node scripts/boat-presentations.cjs` genskaber alle fem bådvælgerbilleder fra spillets scene, mens spillet kører lokalt på port 5173.

`node scripts/visual-qa.cjs` måler en otte sekunders scene med standardkamera, 1280 × 720 og høj grafik. Med `QA_VIDEO=1` optages også et forløb med besætningsskift og styreinput. Browsersti kan angives med `CHROME_PATH`. Måling, sammenligningsbilleder, optagelse og konkrete resterende afvigelser findes i `gennemgang/visuel-2026-11-19/`.

### Følsom foiling og trapez

Styr med piletasterne, eller hold en rorpil i bundbjælken nede. Et kort tryk giver et lille rorudslag. Et længere tryk drejer mere. Når du slipper, bliver roret stående, hvor du slap det. Tast **0** lægger det midtskibs. På **Svær** rører ingen andre end du ved roret, så en båd med lovgirighed drejer langsomt op, til du holder lidt ror imod. På **Let** holder rorsmanden kursen, når roret er midtskibs; det kan slås til og fra under Sejlhjælp. Styringen skifter først retning efter vedvarende bakfart gennem vandet. Rorbladet påvirkes løbende af den lokale strømhastighed og neddykning. Foilbådene reagerer hurtigere, når de løfter skroget fri af vandet. På **Let** flytter besætningen vægten automatisk, og sejlbakning i vindøjet kan vælges under **Sejlhjælp**.

I hård vind kan båden skære op, miste fart eller kæntre. Slæk med **↓**. Haler du Laserjollens skøde hårdt hjem på halvvind i 11 m/s, vælter den på få sekunder, hvis du holder fast. Slækker du inden for cirka et sekund, retter den sig op. Efter cirka 60° krængning kan den ikke længere rejse sig selv. Kølbådene lægger sig hårdt over, mister fart, skærer op i vinden og rejser sig igen. På foilkatamaranen løfter det ene skrog sig, og på bidevind kan den kæntre.

En kæntret Laserjolle rejses fra sværdet. Vælter den til læ, kravler sejleren tørskoet over den høje side og ned på sværdet. Vælter den til luv, fordi skødet slippes under fuld hængning, falder sejleren i vandet. Den tomme jolle kan rejse sig selv; så kravler sejleren ombord og sætter sig i cockpittet. Lægger jollen sig helt ned, svømmer sejleren uden om agterspejlet til sværdet. Derfra er forløbet ens: Sejleren læner sig bagud på sværdet, løfter masten fri og kravler ombord. Fra kæntringen til du igen har styringen, går der højst 7 sekunder på alle fem både. Det er hurtigere end i virkeligheden. Kølbådene rejser sig normalt selv på cirka 3 sekunder, når du slipper skødet. Holder du det i hård vind, kan de blive presset ned igen.

I en vending på Racer 32 og turbåden skifter besætningen side en efter en, og turbådens rorsmand går bag om rattet. På Racer 32 går hver af de fire over i menneskefart: bøjet under bommen, med én fod ad gangen og med hænderne på noget, de kan holde i. De går ind fra kanten et sekund før vindøjet, så ingen sidder tilbage, når bommen kommer. Fysikken flytter vægten hurtigere, end et menneske kan nå. På **Let** kan en sejler derfor ses op til 1,7 meter efter sin vægt et kort øjeblik i en vending, på **Svær** op til 1,4 meter. Når alle er på plads, er de to samme sted. På Turbåd 43 har to af de fire hver sit spil: Den ene kaster los, den anden haler fokken hjem, først med hænderne og så på håndsvinget, og går op til de andre, når skødet er hjemme. Det gør de også på **Svær**, mens vægten i fysikken ligger, hvor du har lagt den. Rorsmanden står bag rattet med begge hænder på det i vendingen. Uden forsejl bliver alle siddende. På **Let** sidder besætningen stille i svag vind, så de ikke rokker båden frem. Når du haler ind, klikker spillet eller skødeblokken.

På foilbådene bliver besætningen i sin egen side i vendingen, som på Luna Rossa i 2021. På foilmonohullen går bommen hen over dem, så de skubber sig tilbage på bænken og bøjer sig frem over hænderne, som bliver på håndsving og rat. De begynder 0,8 sekund, før bommen er der. Bommen er tegnet 41 centimeter højere, end fysikken regner med, for ellers går den ned i dækket. På de rigtige både ligger den skjult i dækket. På foilkatamaranen står grinderne to og to over for hinanden og kigger forbi hinandens skulder. I virkeligheden løber alle elleve over nettet i hver vending.

Bådene har udstyr efter fotografier af rigtige både: skinner, aflastere, fald, spil, luger, skridflader, rulletromle, radar, bagstag og trapez. Turbåden har teakdæk, badetrin i hækken, redningskrans og en blå sejltaske på bommen, hvor storsejlet ligger, når det er taget ned. Det meste er samlet i to figurer pr. båd, så det koster to tegnekald. Vindfanen drejer efter den relative vind, Dannebrog på turbåden slapper af i let vind, spilhåndtaget drejer, når der hales i storskødet, og grinderne på AC75 og AC72 arbejder hurtigere, når der trimmes.

**Folier i hård vind.** Når sejlet krænger mere, end læ folie kan bære, åbner besætningen toppen af storsejlet eller vingen. Toppen mister sin kraft først, så krængningen falder hurtigere end fremdriften. På **Let** kan de tage det hele. På de sværere trin tager de kun cirka en tredjedel, og resten skal du selv fire. Under en almindelig drejning bliver luv folie oppe. Den går først ned, når båden er på vej gennem vinden.

**Vindspring og pust.** Vinden svinger langsomt fra side til side over nogle minutter, cirka fem grader til hver side ved den normale indstilling. Et pust kommer brat, dør langsomt ud og drejer lidt til højre. Det kan bruges: vend, når vinden drejer imod dig.

**Fart i let vind.** Kølbådenes skrogmodstand følger nu vandets friktion og bølgemodstanden uden et ekstra led, der bremsede ved lav fart. Farten er sammenlignet med ORC-tal for Melges 32 og en offentliggjort farttabel for Hallberg-Rassy 412. Bådene i spillet er fiktive og har andre sejl, så tallene er et pejlemærke og ikke et facit.

**Læs vinden på vandet.** Krusningerne ligger på tværs af vinden og driver med den. Under cirka 2 m/s er vandet blankt. Et vindstød ses som et mørkere felt, der bevæger sig hen mod båden, fordi det er samme vindfelt, som rammer sejlene. Over cirka 8 m/s samler skummet sig i tynde striber langs vinden.

I kamera **Cockpit** og **Førsteperson** sætter skumsprøjt og regn dråber på linsen. I fælles kapsejlads viser søkortet stillingen: hvem der fører, og hvor mange meter de andre mangler.

På foilmonohullen kan du også rebe storsejl og fok med **Reb begge sejl** i bundbjælken.

Foilmonohullen kan stagvende på foils. Hold roret, til stævnen er gennem vinden. Besætningen sænker luvfoilen og flyver lavere i drejet. Tag fart på, før du vender: Under cirka 15 knob går skroget i vandet undervejs.

På Racer 32 læner besætningen sig ud i trapez i position 3. Se [fysikgennemgangen](gennemgang/fysik/README.md) for fart, krængning og måleforhold.

### Grafikkvalitet

**Menu → Grafikkvalitet** har fem trin. **Auto** skifter selv mellem Lav, Mellem og Høj efter computerens fart. **Ultra** vælges kun af spilleren og kræver et godt grafikkort. Det giver solglimt, der blænder, bløde skygger i hjørner (`assets/film.js`), de fineste krusninger på vandet, himmel i 8192 pixels bredde, træer med blade, marker og levende hegn på bakkerne, skarpere spejlinger og skygger, finere bølger og op til dobbelt skærmopløsning. Den ekstra himmel på cirka 1 MB hentes først, når Ultra vælges.

### Vægt og kamera

Alle tre besætningsvalg flytter faktisk masse og ændrer tyngdepunkt og rullemoment. Mindre bevægelser i hoved, arme og ben er visuelle og ændrer ikke den fysiske massefordeling. På turbåden bliver rorgængeren ved rattet, mens de tre andre flytter sig gradvist fra cockpit mod luv. På Laserjollen bremser det, hvis vægten er så langt fremme eller agterude, at båden trimmer skævt i forhold til vandet. På foilbådene flytter besætningen sig inden for arbejdspladserne, så hvert valg giver en særskilt modvægt. Størrelsen af virkningen afhænger af bådens og besætningens masse. Kamera skiftes trinvis med knappen i menuen til højre eller med C. Kortets størrelse gemmes lokalt og kan ændres med hjørnehåndtaget under multiplayer. Vejr og personlige indstillinger vises hver for sig.

På **Svær** hænger sejleren som udgangspunkt selv ud, går ind og skifter side med samme fart og rækkevidde som ved tastetryk. Knappen **Auto** lyser, mens det sker. Tryk **1–3**, **Q/E** eller **Z/X** for at overtage vægten, og **4** eller **Auto** for at give den tilbage. Under **Menu → Sejlhjælp** kan refleksen slås helt fra.

På **Svær** vælger du vægtpositionen med **1–3**. Trykket placerer besætningen mod den lokale vind i forhold til stævnen. Tryk **2** i vindøjet under en stagvending for at flytte besætningen til den nye side. Ved vind lige for eller agter samt vindstille kan du vælge side med **Q/E** eller de tilsvarende touchknapper. **Z** flytter vægten agterud og **X** fremad. Tryk for et trin, eller hold tasten nede for at flytte vægten længere. Besætningen beholder den valgte placering, når du slipper tasten. Samme indstilling findes som skyder under **Detaljer**. På foilbådene er bevægelsen begrænset til 15 cm frem eller tilbage inden for arbejdspladsen. **↓** slipper skødet hurtigt. Brug **1** til at få vægten ind, hvis jollen er på vej over mod den side, du hænger på. Roret bruger vandstrømmen langs den del af bladet, der er neddykket.


Fysikkens aktuelle definitioner, kilder, kalibrering og kendte begrænsninger beskrives i [fysikoversigten](gennemgang/fysik/README.md).

## Læ bag øer og kyst

Spillet beregner et lokalt læfelt ud fra de samme håndtegnede kystpolygoner som landkontakten. For et punkt på vandet følges en linje mod den retning, vinden eller bølgerne kommer fra; land på den linje reducerer påvirkningen på læsiden. Effekten er størst nær land og aftager gradvist ud over vandet. Vindlæets styrke tager desuden højde for øernes forenklede højder; højere land bag en lav ø kan fortsat give det stærkeste læ. Vindens lokale styrke bruges til instrumenter, vindspor, vandets små lyskrusninger og sejlenes kraftpunkter; læet bliver mindre højere over vandet. Bølgemodellen beregner særskilt læ for dønning og vindbølger efter deres respektive indfaldsretninger. Den lokale dæmpning indgår i bølgehøjde, hældning, vandoverfladens hastighed og vandets partikelbevægelse. Vandets shader bruger de samme felter som bådfysikken.

Dette er en deterministisk spiltilnærmelse, ikke en meteorologisk eller kysthydraulisk beregning. Feltet beregnes på et 96 × 96 gitter, retninger afrundes til hele grader, og bølger i læ dæmpes uden at forsvinde helt. Det sidste er en forenklet repræsentation af, at bølger kan brede sig omkring en hindring; modellen simulerer ikke egentlig diffraktion, refleksion eller detaljeret turbulens. Uden for feltets dækningsområde bruges åbent vand. Øernes og kystens placeringer er fortsat komprimerede spildata. Fænomenet bølgediffraktion er blandt andet beskrevet i [US Army Corps of Engineers' kystordliste](https://www.publications.usace.army.mil/Portals/76/Publications/EngineerManuals/EM_1110-2-1100_App_A.pdf?ver=2014-03-10-140035-443).

`npx playwright test tests/shelter.test.js --workers=1` kontrollerer læ bag Bjørnø, vindens aftagende læ med højde, forskellige vind- og dønningretninger samt sammenhæng mellem den beregnede bølge og GPU-vandoverfladen.
