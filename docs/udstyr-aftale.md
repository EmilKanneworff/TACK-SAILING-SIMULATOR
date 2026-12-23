# Aftale mellem fysik og betjening for bådenes udstyr

Filen `assets/simulation/gear.js` ejer fysikken. `assets/gear-panel.js` ejer værktøjslinjen og `assets/gear-view.js` det, der ses på båden.

## Hvad en båd har
`SailingGear.list(boatId)` giver navnene på det udstyr, båden har: `board`, `rudder`, `anchor`, `release`, `heaveTo`, `vang`, `traveller`, `preventer`, `pilot`, `mooring`, `engine`, `furl`.
`SailingGear.available(state, env, navn)` giver `{ok, reason}`. `reason` er en kort dansk forklaring, når `ok` er falsk.

## Spillerens ordre: `controls.gear`
Alle felter kan udelades. Uden `gear` sejler båden præcis som før.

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

## Det, båden faktisk gør: `state.gear`
Findes først, når noget er rørt eller afviger fra det normale. Læs den gennem `SailingGear.read(state, env)`, som altid giver alle felter:
`board, rudderDown (0-1), anchor:{phase:'stowed'|'dropping'|'down'|'weighing', x, y, depth, rode, wanted, holding, dragging, load, capacity, bottom, line:[{x,y,height}…]}, release, heaveTo:{on, settled}, vang, traveller, preventer:{on, load}, pilot:{mode, value, steer}, mooring:{phase:'free'|'fast', buoy, distance}, engine:{order, rpm, thrust}, furl`.
Koordinater er spillets `x` (øst) og `y` (nord) i meter, og højder er over middelvandstand.
`SailingGear.buoys` er listen `{id, name, x, y}` over fortøjningsbøjer.
