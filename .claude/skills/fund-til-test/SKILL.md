---
name: fund-til-test
description: Use when a bug has been found in TACK (fejl, NaN, kæntring, vending, vand om skroget, sprøjt gennem båden) and before fixing it, to turn it into a fast test that runs on every boat.
---

# Fund til test

1. Genskab fejlen i node: `require('../assets/simulation/node').createSimulation()`. Browser kun, hvis den kun ses i billedet.
2. Skriv testen over `require('./boats.cjs').ids`, så nye både kommer med af sig selv.
   Forbilleder: `tests/all-boats-finite.test.js`, `tests/all-boats-start.test.js`.
3. Grænser regnes af bådens data, aldrig en tabel pr. navn.
4. Testen skal fejle før rettelsen og bestå efter. Under 30 sekunder.
5. Ret i den fælles kode, ikke for én båd.
6. Læg én linje i "Fejl vi har set" i `docs/UDVIDELSE.md` (ret en gammel, hvis den dækker det samme).
