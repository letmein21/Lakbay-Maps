'use strict';

// Both the local map query and every layer on screen use this single viewport.
function rideMapView(route, width, height) {
  const radians = Math.PI / 180;
  const mercator = lat => Math.asinh(Math.tan(Math.max(-85.0511, Math.min(85.0511, lat)) * radians)) / radians;
  const latitude = y => Math.atan(Math.sinh(y * radians)) / radians;
  const unwrap = (lon, near) => lon + 360 * Math.round((near - lon) / 360);
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  let previous;
  const segments = [];
  for (const segment of route) {
    const points = [];
    for (const [lat, lon] of segment) {
      const x = unwrap(lon, previous ?? lon), y = mercator(lat);
      previous = x;
      west = Math.min(west, x); east = Math.max(east, x);
      south = Math.min(south, y); north = Math.max(north, y);
      points.push([x, y]);
    }
    if (points.length) segments.push(points);
  }
  if (!segments.length) return null;
  const scale = Math.min(width * (628 / 780) / Math.max(.002, east - west),
                         height * .82 / Math.max(.002, north - south));
  const cx = (west + east) / 2, cy = (south + north) / 2;
  const pixel = (x, y) => [width / 2 + (x - cx) * scale, height / 2 - (y - cy) * scale];
  return {
    width, height,
    bounds: [cx - width / (2 * scale), latitude(cy - height / (2 * scale)),
             cx + width / (2 * scale), latitude(cy + height / (2 * scale))],
    route: segments.map(line => line.map(([x,y]) => pixel(x,y))),
    project: (lon, lat) => pixel(unwrap(lon, cx), mercator(lat)),
    kmPerPixel: 111.195 * Math.cos(latitude(cy) * radians) / scale
  };
}

// Saved and shared pictures always use the light palette; the screen follows the app theme.
const rideMapPalettes = {
  light: { land:'#f0eff1', water:'#a6d8f1', park:'#c9dfbd', river:'#96cde9', roadCase:'#cac9ce', road:'#ffffff',
           rail:'#b7b0ac', majorCase:'#c9c0b2', major:'#fff2ce', halo:'#fffdf6', waterHalo:'#d8edf5',
           label:'#625f68', labelStrong:'#43434c', waterLabel:'#376982', routeCase:'#fff', routeOuter:'#7936af',
           routeInner:'#f32985', markerOutline:'white', start:'#128342', finish:'#bf1d66',
           scaleBox:'rgba(255,255,255,.84)', scaleLine:'#45505a', scaleText:'#34414c' },
  dark:  { land:'#1d1e23', water:'#1d3a4c', park:'#26442e', river:'#2e5b73', roadCase:'#121317', road:'#4b4b54',
           rail:'#6d6872', majorCase:'#5b503d', major:'#8f7c55', halo:'#141519', waterHalo:'#0f2230',
           label:'#b9b8c2', labelStrong:'#e3e3e9', waterLabel:'#8fc3e0', routeCase:'#0d0d11', routeOuter:'#a46ae0',
           routeInner:'#ff4f9e', markerOutline:'white', start:'#2fbf6c', finish:'#ff5c9a',
           scaleBox:'rgba(22,23,27,.86)', scaleLine:'#b6bec6', scaleText:'#d6dde3' }
};

function rideMapPalette() {
  // Tests load this file without a DOM, which means the light palette.
  return globalThis.document?.documentElement?.dataset?.theme === 'dark' ? rideMapPalettes.dark : rideMapPalettes.light;
}

function drawRideMap(canvas, view, map, palette = rideMapPalette()) {
  const c = palette;
  const ctx = canvas.getContext('2d'), w = view?.width ?? canvas.width, h = view?.height ?? canvas.height;
  ctx.save();
  if(canvas.width!==w || canvas.height!==h)ctx.scale(canvas.width/w,canvas.height/h);
  ctx.fillStyle = c.land;
  ctx.fillRect(0, 0, w, h);
  if (!view) { ctx.restore(); return; }
  const features = map && map.coverage !== 'none' ? map.features || [] : [];
  const labels = [];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  function path(coords, from, end) {
    for (let i = from; i + 1 < end; i += 2) {
      const [x,y] = view.project(coords[i], coords[i + 1]);
      if (i === from) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
  }
  for (const kind of ['park','water']) {
    ctx.fillStyle = kind === 'water' ? c.water : c.park;
    for (const f of features) {
      if (f.kind !== kind) continue;
      ctx.beginPath();
      if (f.rings) {
        for (const ring of f.rings) { path(ring,0,ring.length); ctx.closePath(); }
        ctx.fill('evenodd');
      } else {
        for (let i = 0; i + 5 < f.points.length; i += 6) {
          path(f.points,i,i + 6);
          ctx.closePath();
        }
        ctx.fill();
      }
    }
  }
  function lines(kind, color, width) {
    ctx.beginPath();
    for (const f of features) if (f.kind === kind) path(f.points,0,f.points.length);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  lines('river',c.river,2.8);
  lines('road',c.roadCase,3.6);
  lines('road',c.road,2.3);
  ctx.setLineDash([6,5]);
  lines('rail',c.rail,1.8);
  ctx.setLineDash([]);
  lines('major',c.majorCase,5.4);
  lines('major',c.major,3.6);

  const start = view.route[0][0], last = view.route[view.route.length - 1], finish = last[last.length - 1];
  const closeEnds = Math.hypot(start[0] - finish[0], start[1] - finish[1]) < 40;
  const markerY = point => point[1] >= 54 && (point[1] < h / 2 || point[1] > h-42)
      ? point[1]-42 : point[1]+24;
  // Reserve the scale and trip endpoints before placing street labels.
  const occupied = [[w-134,h-64,w,h]];
  for (const point of [start,finish]) {
    const y = markerY(point);
    occupied.push([point[0]-42,Math.min(point[1]-32,y-17),point[0]+42,Math.max(point[1]+5,y+9)]);
  }
  // Keep labels out of the recorded line even where GPS samples are far apart.
  const cell = 12, cols = Math.ceil(w/cell), rows = Math.ceil(h/cell);
  const trackCells = new Uint8Array(cols * rows);
  for (const line of view.route) {
    for (let i = 1; i < line.length; i++) {
      const [x,y] = line[i-1], dx = line[i][0]-x, dy = line[i][1]-y;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx,dy)/(cell/2)));
      for (let j = 0; j <= steps; j++) {
        trackCells[Math.floor((y+dy*j/steps)/cell)*cols + Math.floor((x+dx*j/steps)/cell)] = 1;
      }
    }
  }
  function labelFits(box) {
    const [left,top,right,bottom] = box;
    if (left<5 || right>w-5 || top<4 || bottom>h-4 ||
        occupied.some(([l,t,r,b]) => left<r && right>l && top<b && bottom>t)) return false;
    for (let y=Math.floor(top/cell); y<=Math.floor(bottom/cell); y++)
      for (let x=Math.floor(left/cell); x<=Math.floor(right/cell); x++)
        if (trackCells[y*cols+x]) return false;
    return true;
  }
  for (const f of features) {
    if (!f.name) continue;
    let location = f.label || (f.kind === 'place' ? f.points : null);
    if (!location && (f.kind === 'major' || f.kind === 'road') && f.points.length >= 4) {
      const middle = 2 * Math.floor(f.points.length / 4);
      location = f.points.slice(middle,middle + 2);
    }
    if (location) labels.push({kind:f.kind, name:f.name, at:view.project(...location), rank:f.rank ?? 100});
  }
  const priority = {water:0, place:2, major:3, park:5, river:6, road:7};
  const labelOrder = label => label.kind === 'place' && label.rank >= 12 ? 4 : priority[label.kind] ?? 8;
  labels.sort((a,b) => labelOrder(a) - labelOrder(b) || a.rank - b.rank);
  const used = new Set();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const label of labels) {
    if (used.has(label.name)) continue;
    const significant = label.kind === 'water' || label.kind === 'place';
    ctx.font = significant ? '600 22px sans-serif' : '17px sans-serif';
    const half = ctx.measureText(label.name).width / 2, [x,anchorY] = label.at;
    const offsets = label.kind === 'place' ? [0, -19, 19] : [0];
    const box = offsets.map(d => [x-half-5,anchorY+d-13,x+half+5,anchorY+d+13]).find(labelFits);
    if (!box) continue;
    const y = (box[1]+box[3])/2;
    ctx.lineWidth = significant ? 4 : 3;
    ctx.strokeStyle = label.kind === 'water' ? c.waterHalo : c.halo;
    ctx.strokeText(label.name,x,y);
    ctx.fillStyle = label.kind === 'water' ? c.waterLabel : significant ? c.labelStrong : c.label;
    ctx.fillText(label.name,x,y);
    used.add(label.name);
    occupied.push(box);
  }

  ctx.beginPath();
  for (const line of view.route) {
    line.forEach(([x,y],i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
  }
  ctx.strokeStyle = c.routeCase; ctx.lineWidth = 12; ctx.stroke();
  ctx.strokeStyle = c.routeOuter; ctx.lineWidth = 8.5; ctx.stroke();
  ctx.strokeStyle = c.routeInner; ctx.lineWidth = 4.8; ctx.stroke();
  function marker(point, caption, color) {
    const [x,y] = point;
    ctx.beginPath();
    ctx.moveTo(x,y); ctx.lineTo(x-12,y-15);
    ctx.arc(x,y-18,12.4,Math.PI*.92,Math.PI*.08+2*Math.PI);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = c.markerOutline; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(x,y-18,4.2,0,2*Math.PI);ctx.fillStyle='white';ctx.fill();
    ctx.fillStyle=color;
    ctx.font = 'bold 20px sans-serif'; ctx.strokeStyle = c.halo; ctx.lineWidth = 5;
    ctx.strokeText(caption,x,markerY(point)); ctx.fillText(caption,x,markerY(point));
  }
  if (!closeEnds) marker(start,'Start',c.start);
  marker(finish,closeEnds ? 'Start / finish' : 'Finish',c.finish);
  const rough = view.kmPerPixel * 90, order = 10 ** Math.floor(Math.log10(rough));
  const km = ([5,2,1].find(n => n * order <= rough) || 1) * order;
  const length = km / view.kmPerPixel, right = w-18, base = h-17;
  ctx.fillStyle = c.scaleBox; ctx.fillRect(right-length-8,base-31,length+16,38);
  ctx.strokeStyle = c.scaleLine; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(right-length,base-6); ctx.lineTo(right-length,base); ctx.lineTo(right,base); ctx.lineTo(right,base-6); ctx.stroke();
  ctx.font = '16px sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = c.scaleText;
  ctx.fillText(km>=1 ? km+' km' : Math.round(km*1000)+' m',right,base-17);
  ctx.restore();
}
