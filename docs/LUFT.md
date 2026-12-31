# Luft: fartøjer der flyver

Helikopteren "Libel" ligger her nu. Vandflyveren kommer på grenen update/luft-vandfly. Begge bruger den samme kerne og spilleside.

## Filer
| Fil | Hvad |
|---|---|
| `assets/simulation/air.js` | Fælles kerne (`TackAir`): stift legeme i 6 frihedsgrader, kvaternioner, vinge med stall og flaps, jordeffekt, propel, vind med grænselag, kontakt med jord og vand, kortkant og højdeloft. Ingen DOM og ingen three.js. |
| `assets/simulation/air-helicopter.js` | Helikopterens kort (`CARD`) og fysik (`TackHelicopter`). |
| `assets/air-mode.js` | Spillets side (`TackAirMode`): gruppen "Luft" i bådvalget, taster og mus, kamera, instrumenter, verden fra spillets hav, vind, land, huse og kajer, og spærring i multiplayer. |
| `assets/heli-model.js` | Helikopterens 3D-model, instrumenttal, lyd og rotorsprøjt. Registrerer `TackAirCraft.libel`. |
| `assets/rotor-voice.js` | Lyd til rotorfartøjer ud fra deres egne tal. |
| `tests/air.test.js`, `tests/air-helicopter.test.js` | Kernen og helikopteren fløjet efter et manuskript. |

## Et nyt fartøj
Et fartøj er data plus ét register. `air-mode.js` kender ikke noget fartøj ved navn.

```js
TackAirCraft.<id> = {
  physics: { CARD, create(world, at), step(s, input, world, dt, env), hud(s, world) },
  build(scene) → { group },      // modellen i fartøjets akser: x frem, y venstre, z op
  update(model, s, dt, mode),
  readings(h) → [[navn, værdi, klasse]],
  keys, help, about,              // tekster til instrumenter, besked og bådvalg
  eye: [x, y, z],                 // cockpitkameraet
  tap(code, s, mode),             // egne taster (fx flaps), valgfri
  spray(scene, s, world, env, dt, boat), sound(voice, s, scene, mode)  // valgfri
};
```

- **Kortet** (`CARD`) har `kind:'air'` og en `type` (`helicopter` eller `seaplane`). Alle tal ligger i kortet: masse, inerti, rotor, motor, meder, grænser for landing og havari og hjælpen på Let.
- **Input** er beskrevet over `world()` i `air.js`:
  - pitch, roll og yaw går fra -1 til 1
  - climb er W/S
  - collective sættes af musehjulet på Svær
  - engine er `'start'` eller `'stop'`
- **Fly er ikke både.** De ligger ikke i `SailingBoats.CONFIGS`. Derfor er bådtests, bådregister og multiplayer-serveren uændrede.
- **Vand og sprøjt** kommer fra spillets egen kode, nemlig `SailingPhysics.waveHeightAt`, `waveAt` og `scene.shedDrops`. Ingen kopi af havet.

## Helikopterens fysik
Forlægget er en Robinson R22 Beta II, men uden navn og mærker.

| Del | Model |
|---|---|
| Maskine | 622 kg, rotor 7,67 m med 2 blade ved 510 o/min, 98 kW, 4-cylindret motor ved 2.652 o/min. |
| Rotor | Bladelementer med impulsteori (Leishman). CT og CQ regnes ud fra pitch, vrid, fremadhastighed (μ) og gennemstrømning (λ). Gennemstrømningen løses med fikspunkt og forsinkes 0,12 s. Fremadhastigheden giver løft ved fart og blowback. |
| Jordeffekt | 1/(1−(R/4z)²), højst 1/0,72 (Cheeseman–Bennett). |
| Vortex ring | Når helikopteren synker med 0,25-1,5 gange sin egen nedvask og har lidt fart på tværs, mister rotoren op til 35 % af trækket og ryster (Johnson, NASA). |
| Omdrejninger | En regulator holder rotorens omdrejninger, og motorstop giver autorotation. Rotorens inerti er 140 kg·m². Det er et skøn. |
| Halerotor | Gearet fra hovedrotoren. Pedalerne ændrer pitch, og drejningsmomentet drejer kabinen. |
| Kontakt | Meder på land. På vand flyder den kort og synker så. |
| Havari | Hård landing, væltet over 28°, rotoren rammer jord eller vand, i vandet, huse, kajer, broer og master. |

| Let | Svær |
|---|---|
| W/S beder om stig- og synkefart, og pilene om stilling. | Collectiven bliver, hvor man slipper den, og pinden fjedrer tilbage. Ingen hjælp. |
| Ved lav fart synker den langsomt, så den ikke kommer i vortex ring. | Den kan komme i vortex ring. |
| A/D krænger den ind i et koordineret sving, når den har fart. | |
| Ved motorstop flyver den selv autorotationen: glid ved 28 m/s, flare og pude ved jorden. | Autorotationen er pilotens opgave. |

Testene viser:
- autorotation ved 7,4 m/s synk og 26 m/s fart; en rigtig R22 synker cirka 8,5 m/s ved 33 m/s
- en hvirvelring, der giver cirka 8 m/s synk, når collectiven sænkes lidt i lodret nedstigning

### Kilder
1. Robinson R22 Pilot's Operating Handbook, afsnit 1-4.
2. FAA-H-8083-21, Helicopter Flying Handbook: autorotation, vortex ring, jordeffekt og løft ved fart.
3. J. G. Leishman, *Principles of Helicopter Aerodynamics*: bladelementer og impulsteori.
4. W. Johnson, NASA (AHS 2004): model af vortex ring.
5. FAA-H-8083-23, Seaplane Handbook: til vandflyveren.

## Kendte forenklinger
- **Rotoren:** én skive uden enkelte bladslag. Indstrømningen er ens over skiven, og der er ingen blad-stall ved høj fart.
- **Halerotoren:** simpel impulsteori.
- **Huse:** kasser ud fra husfabrikkens fodaftryk med en anslået taghøjde.
- **Tage:** helikopteren kan ikke lande på tage uden for Faaborg.
- **Støv over land:** der kommer ingen støv fra rotoren.
