'use strict';
// The start line gives every starter room: about one and a half lengths for each
// boat (World Sailing, Race Management Manual). Found 31 Dec: eight computer
// boats lay in three rows on a 36 m line and took 40 s to get across.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Sim } = require('../server/room');
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const lineOf = (boatId,starters) => {
  const {model:m,config:c} = new Sim.Course({boatId,direction:37,courseVariant:'short',starters},'course','gates');
  return {line:distance(m.startLine.a,m.startLine.b),length:c.length};
};

test('alone or unknown, the line is as it was', () => {
  for (const boatId of ['laser','dinghy','yacht','ac75']) {
    const base = lineOf(boatId).line;
    assert.equal(lineOf(boatId,1).line,base,`${boatId}: one starter changes the line`);
  }
});

test('eight starters get one and a half lengths each, and never less than before', () => {
  for (const boatId of ['laser','dinghy','yacht','ac75']) {
    const base = lineOf(boatId).line, {line,length} = lineOf(boatId,8);
    assert.ok(line >= base, `${boatId}: the line got shorter`);
    assert.ok(line >= 1.5*length*8 - 1, `${boatId}: ${line.toFixed(1)} m for eight boats of ${length} m`);
  }
});
