---
name: husfabrik-omraade
description: Use when adding or refreshing houses in TACK for an area (huse, by, havn, husfabrik) with the house factory scripts.
---

# Huse i et nyt område

1. Læs "Sådan tilføjer du huse" i `docs/UDVIDELSE.md`.
2. Tilføj området i `AREAS` i `scripts/husfabrik.cjs` (havn eller by på spilkortet).
3. Mål billeder pr. sekund og tegnekald før.
4. `node scripts/husfabrik.cjs <alle gamle områder> <nyt område> --spil`. Nævn altid alle områder.
5. Tjek i `git diff`, at gamle huse ikke forsvandt, og at beskyttede huse er urørte.
6. Fejl på et hus: ret reglen i fabrikken; kun ellers en linje i `scripts/husfabrik-rettelser.json` med `hvorfor`.
7. `node --test tests/house-factory.test.js tests/harbours.test.js tests/all-boats-finite.test.js`.
8. Kreditér kilder i `ASSETS.md`, vis ejeren før/efter, ret guiden, og slut med `Genbrugeligt nu: … / Stadig særkode: …`.

Nøglen til Dataforsyningen må aldrig skrives ud eller i git.
