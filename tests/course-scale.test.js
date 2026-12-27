'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { RoomSimulation, Sim, roomWeather } = require('../server/room');
const editor = require('../assets/course-editor-model');

const classes = ['laser','dinghy','yacht','ac75','ac72'];
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const along = (a,b,axis) => (a.x-b.x)*axis.x + (a.y-b.y)*axis.y;
const close = (actual,expected) => assert.ok(Math.abs(actual-expected)<1e-6,`${actual} ≠ ${expected}`);

test('all four standard layouts scale the real marks, lines, approach and turns for each boat', () => {
  for (const type of ['gates','triangle']) for (const courseVariant of ['short','long']) {
    let previous;
    for (const boatId of classes) {
      const {model:m,config} = new Sim.Course({boatId,direction:37,courseVariant},'course',type);
      const buoy = id => m.buoys.find(b => b.id===id);
      const length = distance(m.gateGroups[0],buoy('mark-1'));
      const gate = distance(buoy('gate-left'),buoy('gate-right'));
      const line = distance(m.startLine.a,m.startLine.b);
      const reach = -along(m.route[1],m.origin,m.right)/length;
      const setback = along(m.startLine.centre,m.spawn,m.axis);
      assert.equal(m.meta.scaleBoatId,boatId);
      close(length,m.meta.length);
      close(gate,m.meta.gateWidth);
      close(line,m.meta.startLineWidth);
      close(distance(m.finishLine.a,m.finishLine.b),line);
      close(setback,m.meta.startSetback);
      assert.ok(setback>=Math.max(24,2.4*config.length)-1e-6);
      assert.ok(m.roundingRadius>config.length && gate>2*m.roundingRadius);
      assert.ok(Sim.Course.geometry.wholeHullBefore(m.spawn,config,m.startLine));
      const sizes = {length,gate,line,reach,setback,turn:m.roundingRadius};
      if (previous) for (const [key,size] of Object.entries(sizes)) {
        assert.ok(size>previous[key],`${boatId} ${type} ${key}`);
      }
      previous = sizes;
    }
  }
});

test('shared previews match the largest entrant and all six boats start clear of each other', () => {
  const env = {...roomWeather({speed:7,direction:65,waveHeight:0,gusts:0}),shelter:false};
  for (const fleet of [...classes.map(id=>Array(6).fill(id)), [...classes,'laser']]) {
    const players = new Map(fleet.map((boat,i)=>[String(i),{id:String(i),boat}]));
    const room = new RoomSimulation(env);
    room.configure({mode:'course',courseType:'triangle',courseVariant:'long'});
    room.start(players);
    const scaleBoat = fleet.includes('ac72') ? 'ac72' : fleet[0];
    const preview = new Sim.Course({...env,boatId:fleet[0],courseVariant:'long',courseScaleBoatId:scaleBoat},'course','triangle');
    assert.deepEqual(room.model,preview.model);
    const entries = [...room.boats].map(([id,state])=>({id,state}));
    for (const {id,state} of entries) {
      const race = room.races.get(id);
      assert.equal(race.config.id,players.get(id).boat);
      assert.equal(race.model,room.model);
      assert.ok(Sim.Course.geometry.wholeHullBefore(state,race.config,room.model.startLine));
      close(along(room.model.startLine.centre,state,room.model.axis),room.model.meta.startSetback);
      // Surveyed water off Dyreborg is 8-14 m here; the deepest keel needs far less.
      assert.ok(Sim.terrain.heightAt(state.x,state.y)<=-6);
    }
    assert.equal(Sim.resolveContacts(entries).pairs.length,0);
  }
});

test('changing boat keeps the coordinates of a saved editor course', () => {
  const {model} = new Sim.Course({boatId:'laser',direction:40},'course','triangle');
  const draft = editor.draftFrom(model,{direction:40,speed:5},'saved','Min trekant');
  const positions = boatId => {
    const custom = editor.compile(draft,Sim.Course.geometry.rounding,Sim.profiles.get(boatId));
    const course = new Sim.Course({boatId},'course','triangle',custom);
    return course.model.buoys.map(({id,x,y})=>({id,x,y}));
  };
  assert.deepEqual(positions('laser'),positions('ac72'));
});

test('start forecast uses the leading hull and only predicts a crossing between the two buoys',()=>{
  for(const boatId of classes){
    const c=new Sim.Course({boatId,direction:0},'course','gates');
    const {centre,normal:n}=c.model.startLine;
    const boat={x:centre.x-35*n.x,y:centre.y-35*n.y,theta:Math.atan2(n.y,n.x),vx:3*n.x,vy:3*n.y};
    assert.equal(c.startApproach(boat),null);
    c.beginCountdown(0,boat);
    const result=c.startApproach(boat);
    assert.ok(result.distance>0&&result.distance<35,boatId);
    close(result.distance/3,result.seconds);
    close(result.margin,30-result.seconds);
    assert.equal(c.startApproach({...boat,vx:0,vy:0}).seconds,null);
    assert.equal(c.startApproach({...boat,x:boat.x+1000*n.y,y:boat.y-1000*n.x}).seconds,null);
    const over=c.startApproach({...boat,...centre});
    assert.ok(over.distance<0&&over.seconds===null);
    assert.equal(c.phase,'countdown');
  }
});
