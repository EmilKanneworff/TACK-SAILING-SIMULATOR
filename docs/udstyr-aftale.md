# Aftale mellem fysik og betjening for bådenes udstyr

Filen `assets/simulation/gear.js` ejer fysikken. `assets/gear-panel.js` ejer værktøjslinjen og `assets/gear-view.js` det, der ses på båden.

## Hvad en båd har
`SailingGear.list(boatId)` giver navnene på det udstyr, båden har: `board`, `rudder`, `anchor`, `release`, `heaveTo`, `vang`, `traveller`, `preventer`, `pilot`, `mooring`, `engine`, `furl`, `berth`, `fenders`.
`SailingGear.available(state, env, navn)` giver `{ok, reason}`. `reason` er en kort dansk forklaring, når `ok` er falsk.

## Spillerens ordre: `controls.gear`
Alle felter kan udelades. Udeladt og `null` betyder normalstillingen, så ankeret hentes hjem, når `anchor` fjernes igen. Uden `gear` sejler båden præcis som før.
En ordre, der ikke kan lade sig gøre endnu (`anchor`, `mooring`, `berth`, `heaveTo`, `preventer`, `pilot`), venter, til betingelsen er opfyldt.

| Felt | Værdi |
|---|---|
| `board` | 0 (oppe) til 1 (nede) |
| `rudderUp` | true/false |
| `anchor` | true (ud) / false (ind) |
| `rode` | ønsket linelængde i meter |
| `release` | true: alle skøder slippes |
| `heaveTo` | true: læg bi |
| `vang` | 0 til 1 |
| `traveller` | -1 (bagbord) til 1 (styrbord) |
| `preventer` | true/false |
| `pilot` | `{mode:'off'|'course'|'wind', value}` i radianer. `course` er `theta`, `wind` er vinklen til den sande vind med fortegn |
| `mooring` | true: fang bøjen / false: slip |
| `engine` | -1 til 1 |
| `furl` | 0 (fuldt forsejl) til 1 (rullet ind) |
| `berth` | true: fortøj ved nærmeste bro eller kaj / false: kast los |
| `fenders` | true: ud / false: ind |

## Det, båden faktisk gør: `state.gear`
Findes først, når noget er rørt eller afviger fra det normale. Læs den gennem `SailingGear.read(state, env)`, som altid giver alle felter:
`board, rudderDown (0-1), anchor:{phase:'stowed'|'dropping'|'down'|'weighing', x, y, depth, rode, wanted, holding, dragging, load, capacity, bottom, line:[{x,y,height}…]}, release, heaveTo:{on, settled}, vang, traveller, preventer:{on, load}, pilot:{mode, value, steer}, mooring:{phase:'free'|'fast', buoy, distance}, engine:{order, rpm, thrust}, furl`.
Koordinater er spillets `x` (øst) og `y` (nord) i meter, og højder er over middelvandstand.
`berth:{phase:'free'|'taking'|'fast', name, distance, lines:[{from:{x,y,z} i skrogets koordinater, to:{x,y,height} i verden, tension}]}` og `fenders:{out (0-1), load, side}`. `side` er 1 for styrbord og -1 for bagbord. `load` er kraften i newton.

Tilføjet under arbejdet:
- `fenders.press` er hver fenders klem (0-1, bagbord først, agter til for), `slide` er bådens fart langs det, den ligger mod, i m/s, og `jammed` er sand, når der ikke er plads til at få dem ned. Steder og mål står i `SailingGear.fenderPlaces(profil)` og `SailingGear.FENDER`.
- `state.touch` findes først, når båden har rørt noget: `{n, at, hull, energy, load, slide, last, marks}`. `n` tæller stød, og `last` er det seneste: `{soft, against, side, x, speed, energy, mass, force, kick, nx, ny, marked}`. `soft` er sand, når kun fenderne rørte. `against` er `quay`, `mole`, `pier`, `pile`, `moored` eller `boat`. `marks` er skrammer: `{x, z, side, length, deep}` i skrogets koordinater. Alt er SI.
- `anchor.stage` siger, hvor langt ankeret er: `falling` (falder), `paying` (linen løber ud), `slack` (linen er slæk), `tightening` (linen strammer), `digging` (graver sig ned), `holding` (holder), `dragging` (drager), `shortening` (linen hales kortere), `hauling` (båden hales op til ankeret), `breaking` (brækkes løs), `lifting` (fri af bunden) og `stowed` (oppe). `tight` (0-1) er den del af linen, der er løftet fri af bunden, `run` er linens fart i m/s (minus er ind), og `uplift` er trækkets vinkel ved ankeret i radianer. Alt, der viser eller fortæller om ankeret, læser `stage`.
- `anchor.scope` er line ude delt med højden fra stævnrullen til bunden, og 0, mens ankeret ikke ligger på bunden.
- `anchor` har også `bottomName` (dansk navn på bunden), `capacity` (det, ankeret kan holde nu) og `set` (0-1, hvor dybt det har gravet sig). Mens det graver sig ned, er både `holding` og `dragging` falske.
- `heaveTo.back` (0-1) er, hvor langt fokken er bakket, `pilot.dropped` er `'hand'`, `'slow'` eller `'capsize'`, når autopiloten selv har sluppet, og `mooring.load` er kraften i linen.
- `engine` har også `wash` (skruestrømmens fart i m/s) og `shaft` (-1 til 1). `rpm` er 0, når motoren er slukket. `engine: 0` er frigear i tomgang, og `null` slukker den.
- `bow` er ordren til bovpropellen på Racer 32 og Turbåd 43, fra -1 (stævnen mod bagbord) til 1 (mod styrbord). Den virker kun, mens `engine` er til. `engine.bow` er, hvor langt den er kommet op, og `engine.bowForce` er kraften i N.
- `berth.reason` er en kort dansk forklaring, når linerne efter 25 sekunder ikke har fået båden ind, og ellers tom. `phase` er kun `'fast'`, når båden ligger ved broen, og går tilbage til `'taking'`, hvis hun kommer mere end 1,2 m fra den. `berth.distance` er den rigtige afstand under fortøjningen.
- En ordre gennem `TackGear.order` lige efter en genstart online gemmes og gives til den nye båd.
- Autopiloten slår fra, når spilleren styrer. `index.html` fjerner så selv `gearCommand.pilot`.

`SailingGear.buoys` er listen `{id, name, x, y}` over fortøjningsbøjer.
