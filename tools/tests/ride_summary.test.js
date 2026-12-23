const assert = require('node:assert/strict');
const test = require('node:test');
const {summarize,spokenTime} = require('../../android/app/src/main/assets/ride/stats.js');
const point = (meters, time, segment=0) => [0, meters/6371000*180/Math.PI, time, segment];
function close(a,b) { assert.ok(Math.abs(a-b)<1e-6, a+' differs from '+b); }

test('the spoken recap reads singular and plural durations naturally', () => {
  assert.equal(spokenTime(0),'0 seconds');
  assert.equal(spokenTime(3661),'1 hour 1 minute 1 second');
  assert.equal(spokenTime(4022),'1 hour 7 minutes 2 seconds');
});

test('one kilometer laps interpolate the crossing and include a stop', () => {
  const r=summarize([point(0,100),point(600,160),point(600,180),point(1200,240)].flat());
  close(r.meters,1200);close(r.moving,120);close(r.stopped,20);assert.equal(r.stops,1);
  close(r.laps[0].seconds,120);close(r.laps[1].seconds,20);close(r.laps[1].meters,200);
});
test('gaps and separate track segments are not joined as movement or stops', () => {
  const r=summarize([point(0,1),point(50,11),point(800,311),point(850,321),point(1000,350,1),point(1030,360,1)].flat());
  close(r.meters,130);assert.equal(r.route.length,3);assert.equal(r.missing,329);
  assert.equal(r.moving,30);assert.equal(r.stops,0);
});
test('untimed track has a route but no invented lap times', () => {
  const r=summarize([point(0,0),point(1200,0)].flat());
  assert.equal(r.timed,false);assert.deepEqual(r.laps.map(l=>l.seconds),[null,null]);
});
test('a brief slowdown is not counted as a stop', () => {
  const r=summarize([point(0,1),point(0,6),point(100,16)].flat());
  assert.equal(r.stops,0);assert.equal(r.stopped,5);assert.equal(r.moving,10);
});
test('stop markers use ride distance at the beginning of each qualifying pause', () => {
  const ride=summarize([
    point(0,1),point(0,11),point(100,21),point(104,31),point(106,41),
    point(900,200),point(900,206),point(2000,0,1),point(2220,0,1)
  ].flat());
  assert.equal(ride.stops,2);
  assert.deepEqual(ride.stopEvents.map(s=>[Math.round(s.meters),s.seconds]),[[0,10],[100,20]]);
  assert.deepEqual(summarize([point(0,0),point(30,0)].flat()).stopEvents,[]);
});
test('a stop keeps its first recorded coordinates even while the GPS drifts', () => {
  const ride=summarize([
    [14.60,121.10,10,0], [14.60,121.101,30,0],
    [14.60001,121.10101,40,0], [14.60002,121.10102,50,0],
    [14.601,121.102,60,0],
  ].flat());
  assert.equal(ride.stopEvents.length,1);
  const stop=ride.stopEvents[0];
  assert.deepEqual([stop.lat,stop.lon,stop.seconds],[14.60,121.101,20]);
  close(stop.meters,summarize([14.60,121.10,10,0,14.60,121.101,30,0]).meters);
});
test('each stop after a time gap, segment change or invalid fix uses its own start', () => {
  const ride=summarize([
    [14.60,121.10,1,0], [14.60,121.10,7,0],
    [14.61,121.11,200,0], [14.61,121.11,210,0],
    [14.62,121.12,215,1], [14.62,121.12,230,1],
    [NaN,121.12,231,1],
    [14.63,121.13,232,1], [14.63,121.13,244,1],
  ].flat());
  assert.deepEqual(ride.stopEvents.map(({lat,lon,seconds})=>[lat,lon,seconds]),[
    [14.61,121.11,10], [14.62,121.12,15], [14.63,121.13,12],
  ]);
});
test('long edges cross multiple kilometer boundaries and retain the final partial lap', () => {
  const r=summarize([point(0,1),point(2500,101)].flat());
  assert.deepEqual(r.laps.map(l=>Math.round(l.seconds)),[40,40,20]);
});

