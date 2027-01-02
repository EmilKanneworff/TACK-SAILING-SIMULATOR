# TACK: regler for alle opgaver

Sejlsimulator i browseren. Vercel udgiver `main`. Svar ejeren kort og på dansk.

## Fast regel (ejerens, gælder også hjælpere)

Det, I laver og lærer, skal gøre det nemmere og hurtigere at udvide spillet med nye både, kort og huse.

1. **Fælles kode først:** virker for alle både. Forskelle styres af bådens data, ikke af dens navn. Undtagelser begrundes.
2. **Ryd op undervejs:** flyt særregler til data, når det er småt og sikkert. Ingen stor ombygning uden ejerens ja.
3. **Gem læringen:** ret i [docs/UDVIDELSE.md](docs/UDVIDELSE.md) i stedet for kun at tilføje.
4. **Test for alle:** en fundet fejl bliver til en hurtig test, der kører på alle både.
5. **Mål fremskridtet:** for hver ny båd: filer, særregler og tid i guidens tabel. Tallene skal falde.
6. **Aflevering:** slut med én linje: `Genbrugeligt nu: … / Stadig særkode: …`

Læs [docs/UDVIDELSE.md](docs/UDVIDELSE.md), før du rører en båd, et kort eller huse.

## Test

- Hurtig port, altid før landing (alle både): `node --test tests/all-boats-finite.test.js tests/all-boats-start.test.js`
- Ændringens egne tests: `node --test tests/<navn>.test.js`
- Alle node-tests: `npm test` (over en halv time på en travl maskine). Browser: `npm run test:browser`.
  Testfiler findes af sig selv; skriv dem ikke i `package.json`.
- Playwright med systemets Chrome:

  ```js
  test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
  ```

- Kendte fejl på main (tjek dem på main, før din ændring får skylden):
  rapporteret 30. dec. i PR-tekster, ikke genkørt her: `backed-jib`, `stern-calm` (node); `archipelago.test.js:68` og `:109`,
  `sailing-ui-balance:5` og `:55`, `experience-layout:332` og `:372`, tests i `render-quality`/`fine-water`/`foam-map` (`wave-crew-experience` rettet 2. jan);
  "flung-off light craft" i kontakttesten. Ret listen her, når en er rettet.
- Efter tests: `git checkout -- gennemgang`.

## Pas på

- Rør ikke port 9333. Stop kun processer, du selv har startet.
- `Lydkilder/`, nøgler og rå kortdata må ikke i git.
- Hæv ikke versionen i `assets/live-protocol.js` uden udgivelse af serveren på Render.
- Synlige ændringer kræver ejerens ja ud fra før og efter.
