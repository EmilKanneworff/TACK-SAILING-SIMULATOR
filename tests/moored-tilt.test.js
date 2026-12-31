'use strict';
// A moored boat rolls with a passing wake, by the owner's stronger roll, but
// never further than a real hull at her berth: some 5-15 degrees for a 6-8 m
// keelboat in a 10-20 cm motorboat wake. Found 31 Dec: a Mahogni at 8 knots
// tipped the masts beside the channel 44 degrees.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const W=require('../assets/simulation/node').createSimulation().boatWater;

test('the most a moored boat tips is that of a real hull in a wake',()=>{
  const deg=Math.atan(W.MOORED_TILT)*180/Math.PI;
  assert.ok(deg>=5&&deg<=15,`moored boats may tip ${deg.toFixed(1)} degrees`);
});

test('the harbour shader holds every moored boat to it, after the owner\'s roll',()=>{
  const src=fs.readFileSync(path.join(__dirname,'../assets/harbour-model.js'),'utf8');
  const roll=src.indexOf('TUNE.roll'),cap=src.indexOf('MOORED_TILT');
  assert.ok(roll>0&&cap>roll,'the cap comes after the roll is applied');
  assert.match(src.slice(cap-120,cap+200),/length\(slope\)/,'the cap measures the whole slope, both ways');
});
