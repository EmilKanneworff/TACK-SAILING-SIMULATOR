# Kapsejladsregler for computerbådene

Kilde: Kapsejladsreglerne 2025-2028, Dansk Sejlunion. Det er World Sailings regler på dansk.
Den officielle PDF ligger på dansksejlunion.dk. Den er ikke lagt i projektet.
Koden ligger i `assets/race-rules.js` (`TackRaceRules`), og testen ligger i `tests/race-rules.test.js`.
Funktionerne er rene: de læser position, kurs, fart og skroglængde, aldrig bådens navn.

## Ord

- **Halse:** den side, vinden kommer ind over. Ved plat læns gælder i stedet den side, storsejlet ikke står i.
- **Klar agter:** hele båden er agten for en linje tværs ud fra den andens agterste punkt. Ellers **overlapper** bådene.
- **Luv og læ båd:** når bådene overlapper på samme halse, er den, der ligger mod vinden, luv båd.
- **Zone:** tre skroglængder om et mærke, målt med længden af den båd, der er nærmest mærket.
- **Rigtig kurs:** den hurtigste kurs i banen, hvis de andre både ikke var der.

## Hvem viger (del 2, afsnit A)

| Regel | Situation | Hvem holder klar | Hvad computerbåden gør |
| --- | --- | --- | --- |
| 10 | Modsatte halser | Båden på bagbord halse | Går agten om den anden. På kryds vender den, hvis den ville nå først frem, men uden nok plads (læ-bov) |
| 11 | Samme halse med overlap | Luv båd | Luffer væk |
| 12 | Samme halse uden overlap | Båden klar agter | Går uden om på den side, den allerede er på. Ligger den lige bag, sænker den farten |
| 13 | Under stagvending | Den båd, der vender, fra vindøjet til bidevind. Vender begge, viger den, der ligger på den andens bagbord side eller agter | Sænker farten |

## Begrænsninger (afsnit B)

- **14:** alle skal undgå berøring. Båden med retten til vejen holder sin kurs, indtil det er åbenlyst, at den anden ikke viger. Det er sat til 2,5 sekunder før det tætteste punkt. Så drejer den væk.
- **15 og 16:** en båd, der får retten til vejen eller ændrer kurs, skal give den anden plads til at vige. Computerbåden holder derfor sin kurs.
- **17:** en læ båd, der har fået overlap bagfra inden for to skroglængder, må ikke gå højere end sin rigtige kurs. Svaret har så `limit`.

## Ved mærker (afsnit C, regel 18)

- Regel 18 gælder, når mindst én båd er i zonen. Den gælder ikke mellem både på modsatte halser på kryds (18.1(a)(1)) eller mellem en båd på vej mod mærket og en på vej væk (18.1(a)(3)).
- Når den første båd når zonen, bestemmes mærke-pladsen. Overlapper de, giver den udvendige båd den indvendige plads. Overlapper de ikke, giver den båd, der ikke er i zonen endnu.
- Mærke-pladsen holder, selv om overlappet senere brydes. Kalderen gemmer svaret fra `markRoomAtZone` og giver det tilbage som `ctx.markRoom`.
- Retten ophører, hvis båden med mærke-plads vender (18.2(b)).
- Den båd, der skal give plads, er den, der handler (`keepClear`, regel `18`). `sectionA` viser stadig, hvem afsnit A siger, skal vige.

## Start (regel 26, 29 og 30)

| Tid fra varselssignal | Signal | Minutter tilbage |
| --- | --- | --- |
| 0 s | Varsel: klasseflag op | 5 |
| 60 s | Klarsignal: P, I, Z, U eller sort flag op | 4 |
| 240 s | Et-minut: klarsignalet ned | 1 |
| 300 s | Start: klasseflaget ned | 0 |

- **29.1:** er en del af skroget over linjen ved startsignalet, skal båden helt tilbage på startsiden og så starte igen (`ocs`).
- **30.1, I-flag:** er båden over linjen i det sidste minut, skal den rundt om en af linjens ender (`mustRoundEnds`).
- **30.2-30.4, Z, U og sort flag:** inde i trekanten mellem linjens ender og første mærke i det sidste minut. Z giver 20 % pointstraf, U giver diskvalifikation, og sort flag giver diskvalifikation, også ved omstart.
- **Starte:** båden starter, når den fra helt bag linjen krydser den mellem enderne.

## Straf (regel 44)

- Del 2 (regel 10-24): to-rundestraf.
- Berøring af mærke (regel 31): en-rundestraf. Brydes begge i samme hændelse, tages kun de to runder.
- Hver runde har én stagvending og én bomning i samme retning, og båden skal være klar af andre både.
- Skade på personer eller alvorlig skade, eller en betydelig fordel trods straffen: båden udgår.

## Forenklet i forhold til virkeligheden

- Bådene regnes som streger med deres længde. Bredde, bom og udstyr udenbords tæller ikke med i overlap.
- "Holde klar" er et sikkerhedsafstand-tal. Krydser bådene, kræves den halve sum af længderne plus en halv længde af den største båd mellem midterne. Ved overlap kræves en halv længde. Afstanden regnes på bådenes nuværende kurs og fart 20 sekunder frem.
- Regel 15, 16.2, 18.3 (vende i zonen), 18.4 (bomme ved mærket), 19 og 20 (hindringer og praj) er ikke med.
- Regel 17 og 18 kræver hukommelse (hvordan overlappet opstod, og hvem der havde ret ved zonen). Den holder kalderen.
- Generel tilbagekaldelse, protester og høringer er ikke med.
