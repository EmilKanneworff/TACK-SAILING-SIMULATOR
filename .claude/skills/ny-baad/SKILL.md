---
name: ny-baad
description: Use when adding a new boat or craft to TACK (ny båd, fartøj), or copying one boat into a variant. Step-by-step checklist that ends with the all-boats tests and the measurement row.
---

# Ny båd

1. Læs "Sådan tilføjer du en båd", "Fælles kode" og "Fejl vi har set" i `docs/UDVIDELSE.md`.
2. Noter starttidspunktet. Vælg forælder og tjek målene mod klasse- eller producentdata.
3. Egen worktree og gren. Kør `grep -rnw <forælder> assets index.html tests` for at se alle steder.
4. Gå guidens punkter igennem. Læg tal på kortet (`boat-cards.js`) frem for nye navneregler.
5. Ny særregel nødvendig? Lav et datafelt i stedet; ellers skriv hvorfor ved linjen.
6. Test: `node --test tests/all-boats-finite.test.js tests/all-boats-start.test.js tests/boat-register.test.js tests/boat-cards.test.js tests/<båd>.test.js`, derefter `npm test` og de berørte browsertests.
7. Vis ejeren før/efter; intet live uden ja.
8. Udfyld en række i "Måling pr. ny båd", ret forældede punkter i guiden, og slut med `Genbrugeligt nu: … / Stadig særkode: …`.
