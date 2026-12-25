'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {trainsFor,PIECES,TRAINS}=require('../assets/short-sea.js');

test('the pieces of short sea repeat without a seam and follow the wind',()=>{
  for(const piece of [0,1])for(const bearing of [0,.9,2.4,-2]){
    const {side,from,to}=PIECES[piece],trains=trainsFor(piece,bearing);
    assert.ok(trains.length>TRAINS*.7&&trains.length<=TRAINS,`${trains.length} trains`);
    assert.equal(new Set(trains.map(w=>w.key)).size,trains.length);
    let along=0,across=0,energy=0;
    for(const w of trains){
      // Whole waves along both sides, or the edges would not meet.
      assert.ok(Number.isInteger(w.i)&&Number.isInteger(w.j));
      const length=side/Math.hypot(w.i,w.j);assert.ok(length>from*.8&&length<to*1.35,`${length} m`);
      const slope=w.goal*w.number,turn=Math.atan2(w.j,w.i)-bearing;
      energy+=slope*slope/2;along+=slope*slope/2*Math.cos(turn);across+=slope*slope/2*Math.sin(turn);
    }
    // Slope of one in all, most of it running with the wind.
    assert.ok(Math.abs(energy-1)<1e-9);
    assert.ok(along>.62&&Math.abs(across)<.2,`${along} ${across}`);
  }
});

test('the same wind always raises the same short sea',()=>{
  assert.deepEqual(trainsFor(0,1.1),trainsFor(0,1.1));
  assert.notDeepEqual(trainsFor(0,1.1).map(w=>w.key),trainsFor(0,2.1).map(w=>w.key));
});

// Cox and Munk (1954): slope variance .003+.00192 U across the wind and .00316 U
// along it, so .7 to .9 as much. The longer piece keeps more to the wind.
test('the short sea slopes across the wind too, so its crests stay short',()=>{
  for(const [piece,least] of [[0,.33],[1,.55]])for(const bearing of [0,.7,1.9,-2.6]){
    let along=0,across=0;
    for(const w of trainsFor(piece,bearing)){const turn=Math.atan2(w.j,w.i)-bearing,slope=(w.goal*w.number)**2;along+=slope*Math.cos(turn)**2;across+=slope*Math.sin(turn)**2;}
    assert.ok(across/along>least&&across/along<.95,`piece ${piece}: ${across/along}`);
  }
});
