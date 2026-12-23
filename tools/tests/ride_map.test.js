const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../../android/app/src/main/assets/ride/ride-map.js'), 'utf8');
const scope = vm.createContext({});
vm.runInContext(script, scope);
const {rideMapView, drawRideMap} = vm.runInContext('({rideMapView,drawRideMap})', scope);

test('map bounds keep separate ride segments near one another across the dateline', () => {
  const route = [
    [[10, 179.98], [10.005, -179.99]],
    [[10.006, -179.985], [10.012, -179.97]]
  ];
  const [west, south, east, north] = rideMapView(route, 780, 410).bounds;
  assert.ok(east > west && east - west < 1, 'viewport should fit the local ride');
  assert.ok(south <= 10 && north >= 10.012);
  for (const [, longitude] of route.flat()) {
    const unwrapped = longitude + 360 * Math.round(((west + east) / 2 - longitude) / 360);
    assert.ok(unwrapped >= west && unwrapped <= east, 'a ride point fell outside the map');
  }
  assert.ok(Math.abs(rideMapView(route, 780, 410).project(180, 10)[0] -
                     rideMapView(route, 780, 410).project(-180, 10)[0]) < 1e-6);
});

// Record geometry as well as paint order. This keeps the assertions independent of the palette.
function render(view, map) {
  const paints = [];
  let shape = [];
  const ctx = {
    save() {}, restore() {}, setLineDash() {}, beginPath() { shape = []; },
    moveTo(x,y) { shape.push(['move',x,y]); }, lineTo(x,y) { shape.push(['line',x,y]); },
    closePath() { shape.push(['close']); }, arc(x,y) { shape.push(['arc',x,y]); },
    fillRect() {}, strokeText() {}, measureText(s) { return {width:s.length * 12}; },
    fillText(text,x,y) { paints.push({type:'text',text,x,y}); },
    fill(rule) { paints.push({type:'fill',rule,shape:shape.slice()}); },
    stroke() { if (shape.length) paints.push({type:'stroke',shape:shape.slice()}); }
  };
  drawRideMap({width:780,height:410,getContext:()=>ctx}, view, map);
  return paints;
}

function startsAt(paint, point) {
  const first = paint.shape?.[0];
  return first?.[0] === 'move' && Math.hypot(first[1] - point[0], first[2] - point[1]) < 1e-6;
}

const route = [[[0,-0.1],[0,-0.05]],[[0,0.05],[0,0.1]]];
const view = rideMapView(route,780,410);
const water = {kind:'water',rings:[
  [-0.04,0.02, -0.02,0.02, -0.02,0.04, -0.04,0.04],
  [-0.035,0.025, -0.025,0.025, -0.03,0.035]
]};
const park = {kind:'park',points:[-0.06,-0.02, -0.04,-0.02, -0.05,-0.01]};
const road = {kind:'road',points:[-0.02,-0.03, 0.02,0.03]};
const place = {kind:'place',name:'Riverside',points:[0.01,0.04]};
const data = {coverage:'available',features:[place,road,water,park]};

test('areas, roads, labels, segmented trace and endpoint markers stack in order', () => {
  const paints = render(view,data);
  const findShape = (feature, type) => paints.findIndex(paint =>
    paint.type === type && startsAt(paint,view.project(...(feature.rings?.[0] || feature.points).slice(0,2))));
  const parkAt = findShape(park,'fill'), waterAt = findShape(water,'fill'), roadAt = findShape(road,'stroke');
  const labelAt = paints.findIndex(paint => paint.text === place.name);
  const traceAt = paints.findIndex(paint => paint.type === 'stroke' && startsAt(paint,view.route[0][0]));
  const startAt = paints.findIndex(paint => paint.text === 'Start');
  const finishAt = paints.findIndex(paint => paint.text === 'Finish');
  assert.ok(parkAt >= 0 && parkAt < waterAt && waterAt < roadAt && roadAt < labelAt);
  assert.ok(labelAt < traceAt && traceAt < startAt && traceAt < finishAt);
  assert.deepEqual(paints[parkAt].shape.map(v => v[0]),['move','line','line','close']);
  assert.equal(paints[waterAt].rule,'evenodd');
  assert.equal(paints[waterAt].shape.filter(v => v[0] === 'close').length,2);
  assert.deepEqual(paints[traceAt].shape.map(v => v[0]),['move','line','move','line']);
});

test('missing map coverage preserves only ride context, while partial coverage uses available features', () => {
  const missing = render(view,{coverage:'none',features:data.features});
  assert.deepEqual(missing,render(view,undefined));
  assert.ok(missing.some(paint => startsAt(paint,view.route[0][0])));
  assert.ok(missing.some(paint => paint.text === 'Finish'));
  assert.ok(!missing.some(paint => paint.text === place.name));
  assert.ok(render(view,{...data,coverage:'partial'}).some(paint => paint.text === place.name));
});

test('an empty ride has no bounds and a closed ride has one start/finish marker', () => {
  assert.equal(rideMapView([[]],780,410),null);
  assert.deepEqual(render(null,data),[]);
  const pointRide = rideMapView([[[14.5,121]]],780,410);
  assert.ok(Number.isFinite(pointRide.kmPerPixel) && pointRide.kmPerPixel > 0);
  assert.equal(render(pointRide,undefined).filter(paint => paint.text === 'Start / finish').length,1);
});
