'use strict';
const el=id=>document.getElementById(id);
const coverLaps = 6, continuationLaps = 30;
const pictureInk = '#202127', pictureSecondary = '#585c66', pictureRule = '#dedfe5';
const pictureAccent = '#6445c7';

function pageCount(laps) {
  return 1 + Math.ceil(Math.max(0, laps.length - coverLaps) / continuationLaps);
}

function pictureText(ctx, value, x, baseline, size, color, maxWidth, weight = 400, align = 'left') {
  ctx.font = weight + ' ' + size + 'px "Source Sans 3", Roboto, sans-serif';
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(value, x, baseline, maxWidth);
  ctx.textAlign = 'left';
}

function pictureSurface(ctx, x, y, w, h, radius, color) {
  ctx.fillStyle = color;
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  } else {
    ctx.fillRect(x, y, w, h);
  }
}

function pictureHeader(canvas, ride = {}) {
  const ctx = canvas.getContext('2d'), width = canvas.width, height = canvas.height;
  ctx.fillStyle = '#f1f2f5';
  ctx.fillRect(0, 0, width, height);
  pictureSurface(ctx, 24, 24, width - 48, height - 48, 24, pictureRule);
  pictureSurface(ctx, 26, 26, width - 52, height - 52, 22, '#fff');
  const left = 64, span = width - 2 * left;
  let y = 108;
  pictureText(ctx, ride.title || 'Ride summary', left, y, 55, pictureInk, span, 650);
  for (const text of [ride.dateLabel, ride.placeLabel]) {
    if (text) {
      y += 37;
      pictureText(ctx, text, left, y, 30, pictureSecondary, span);
    }
  }
  return y + 27;
}

function pictureFooter(canvas, page, count) {
  const ctx = canvas.getContext('2d'), left = 64, right = canvas.width - left;
  ctx.fillStyle = pictureRule;
  ctx.fillRect(left, canvas.height - 93, right - left, 2);
  pictureText(ctx, 'Lakbay', left, canvas.height - 50, 29, pictureSecondary, 220, 600);
  pictureText(ctx, 'Page ' + (page + 1) + ' of ' + count, right, canvas.height - 50,
              28, pictureSecondary, 360, 500, 'right');
}

function drawCard(canvas, r) {
  const ctx = canvas.getContext('2d'), left = 64, right = canvas.width - left, width = right - left;
  const map = lightRouteCanvas(el('route')), mapTop = pictureHeader(canvas, r);
  // Preserve the actual offline viewport, including the rider's entire trace and markers.
  const mapScale = Math.min(width / map.width, 540 / map.height);
  const mapWidth = map.width * mapScale, mapHeight = map.height * mapScale;
  ctx.drawImage(map, left + (width - mapWidth) / 2, mapTop, mapWidth, mapHeight);
  let y = mapTop + mapHeight;
  const credit = el('map-credit'), state = el('map-state');
  if (!credit.hidden) {
    const attribution = credit.textContent;
    const notice = attribution.includes('openstreetmap.org/copyright')
        ? attribution : attribution + ' · openstreetmap.org/copyright';
    y += 28;
    pictureText(ctx, notice, left, y, 21, pictureSecondary, width);
  }
  if (credit.hidden || state.dataset.coverage === 'partial') {
    y += 28;
    pictureText(ctx, state.textContent, left, y, 23, pictureSecondary, width);
  }
  const distance = Number.isFinite(r.meters) ? (r.meters / 1000).toFixed(2) + ' km' : '—';
  const stats = [
    [0, .245, 'Distance', distance],
    [.26, .23, 'Moving time', r.timed ? duration(r.moving) : '—'],
    [.52, .15, 'Stops', r.timed ? String(r.stops) : '—'],
    [.70, .30, 'Recorded time', r.timed ? duration(r.observed) : '—']
  ];
  y += 45;
  for (const [offset, fraction, label, value] of stats) {
    const x = left + width * offset, maxWidth = width * fraction;
    pictureText(ctx, label, x, y, 28, pictureSecondary, maxWidth);
    pictureText(ctx, value, x, y + 45, 43, pictureInk, maxWidth, 650);
  }
  y += 45;
  if (r.timed && r.meters > 0 && Array.isArray(r.stopEvents) && r.stopEvents.length) {
    y += 54;
    pictureText(ctx, 'Stop locations', left, y + 8, 27, pictureSecondary, 200, 550);
    const start = left + 207, span = right - start;
    ctx.fillStyle = pictureRule;
    ctx.fillRect(start, y - 2, span, 4);
    ctx.fillRect(start, y - 7, 2, 14);
    ctx.fillRect(right - 2, y - 7, 2, 14);
    for (const {meters} of r.stopEvents) {
      if (Number.isFinite(meters) && meters >= 0 && meters <= r.meters) {
        const x = Math.max(start, Math.min(right - 10, start + span * meters / r.meters - 5));
        pictureSurface(ctx, x, y - 10, 10, 20, 5, pictureAccent);
      }
    }
    y += 34;
    pictureText(ctx, '0 km', start, y, 22, pictureSecondary, 110);
    pictureText(ctx, distance, right, y, 22, pictureSecondary, 240, 400, 'right');
  }
  drawLapPage(canvas, r.laps, 0, r, y + 20);
}

function drawLapPage(canvas, laps, page, ride, coverTop = 934) {
  const ctx = canvas.getContext('2d'), left = 64, right = canvas.width - left, width = right - left;
  const cover = page === 0, top = cover ? coverTop : pictureHeader(canvas, ride);
  const first = cover ? 0 : coverLaps + (page - 1) * continuationLaps;
  const end = Math.min(laps.length, first + (cover ? coverLaps : continuationLaps)), total = end - first;
  ctx.fillStyle = pictureRule;
  ctx.fillRect(left, top, width, 2);
  pictureText(ctx, 'Lap times', left, top + 54, 42, pictureInk, width * .55, 650);
  if (total)
    pictureText(ctx, (first + 1) + '–' + end + ' of ' + laps.length, right, top + 52,
                30, pictureSecondary, width * .4, 500, 'right');
  if (!total) {
    pictureText(ctx, 'No distance recorded', left, top + 115, 31, pictureSecondary, width);
    pictureFooter(canvas, page, pageCount(laps));
    return;
  }
  const timing = laps.some(lap => Number.isFinite(lap.seconds)) ? 'Times include stops' : 'Timing unavailable';
  const note = laps.some(lap => lap.meters >= 1000) ? '1 km laps · ' + timing : timing;
  pictureText(ctx, note, left, top + 90, 26, pictureSecondary, width);

  const columns = cover || total > 16 ? 2 : 1, gutter = 48;
  const cellWidth = (width - (columns - 1) * gutter) / columns;
  const gridTop = top + 109, rows = Math.ceil(total / columns);
  const rowHeight = Math.min(86, (canvas.height - 106 - gridTop) / rows);
  for (let j = 0; j < total; ++j) {
    const col = j % columns, row = Math.floor(j / columns);
    const x = left + col * (cellWidth + gutter), y = gridTop + row * rowHeight;
    const i = first + j, lap = laps[i], partial = lap.meters < 1000;
    ctx.fillStyle = pictureRule;
    ctx.fillRect(x, y, cellWidth, 1.5);
    const stacked = partial && columns === 2;
    const baseline = y + rowHeight * (stacked ? .44 : .63);
    pictureText(ctx, 'Lap ' + (i + 1), x, baseline, 31, pictureInk, cellWidth * .45, 500);
    pictureText(ctx, duration(lap.seconds), x + cellWidth, baseline, 36, pictureInk,
                cellWidth * .49, 600, 'right');
    if (columns === 1)
      pictureText(ctx, (lap.meters / 1000).toFixed(2) + ' km', x + cellWidth * .56, baseline,
                  30, pictureSecondary, cellWidth * .24, 400, 'right');
    if (partial) {
      const labelX = columns === 1 ? x + cellWidth * .16 : x;
      const labelY = stacked ? y + rowHeight * .87 : baseline;
      pictureText(ctx, 'Partial lap', labelX, labelY, 25, pictureAccent, cellWidth * .28, 550);
      if (stacked)
        pictureText(ctx, (lap.meters / 1000).toFixed(2) + ' km', x + cellWidth, labelY,
                    25, pictureSecondary, cellWidth * .46, 400, 'right');
    }
  }
  pictureFooter(canvas, page, pageCount(laps));
}
async function exportRide(action,cover,laps,ride){
 if(exportInProgress)return;
 exportInProgress=true;
 updatePictureButtons();
 const count=pageCount(laps);
 try{
   if(ride){
     if(document.fonts)await document.fonts.ready;
     drawCard(cover,ride);
   }
   for(let page=0;page<count;page++){
     el('status').textContent='Preparing picture '+(page+1)+' of '+count+'…';
     await new Promise(resolve=>setTimeout(resolve,0));
     if(page>0)drawLapPage(cover,laps,page,ride);
     const png=cover.toDataURL('image/png').split(',')[1];
     if(!png || !Ride.picturePage(action,page,count,png))throw Error();
   }
   el('status').textContent='';
 }catch{
   Ride.cancelPictures();
   el('status').textContent='Could not prepare the pictures. Please try again.';
 }finally{
   exportInProgress=false;
   updatePictureButtons();
 }
}
let currentMapToken = 0;
let currentMapView;
let currentRideMap = null;

// Pictures keep their light design, so a dark on-screen map is redrawn in the light palette.
function lightRouteCanvas(screen) {
  if (rideMapPalette() === rideMapPalettes.light || !currentMapView) return screen;
  const copy = document.createElement('canvas');
  copy.width = screen.width;
  copy.height = screen.height;
  drawRideMap(copy, currentMapView, currentRideMap, rideMapPalettes.light);
  return copy;
}
let mapReady = false;
let exportInProgress = false;

function updatePictureButtons() {
  el('save').disabled = el('share').disabled = !mapReady || exportInProgress;
}

function showRideMap(map) {
  if (!map || map.token !== currentMapToken || !currentMapView) return;
  const canvas = el('route');
  currentRideMap = map;
  drawRideMap(canvas,currentMapView,map);
  const hasFeatures = map.coverage !== 'none' && Array.isArray(map.features) && map.features.length > 0;
  el('map-credit').hidden = !hasFeatures;
  el('map-credit').textContent = map.attribution || '© OpenStreetMap contributors · ODbL';
  const state = map.coverage === 'none' ? 'Street map unavailable offline'
              : map.coverage === 'partial' ? 'Some map detail unavailable'
              : 'Offline map';
  el('map-state').textContent = state;
  el('map-state').dataset.coverage = map.coverage;
  canvas.setAttribute('aria-label', hasFeatures ? 'Recorded route with start and finish on the offline map' : 'Recorded GPS route');
  mapReady = true;
  updatePictureButtons();
}

function loadRideMap(route) {
  const canvas = el('route');
  const width=780, height=410;
  if(canvas.clientWidth){
    const pixels=Math.max(1080,Math.min(2340,Math.ceil(canvas.clientWidth*devicePixelRatio)));
    canvas.width=pixels;
    canvas.height=Math.round(pixels*height/width);
  }
  currentMapView = rideMapView(route,width,height);
  const token = ++currentMapToken;
  currentRideMap = null;
  mapReady = false;
  updatePictureButtons();
  el('map-credit').hidden = true;
  el('map-state').textContent = 'Loading offline map…';
  drawRideMap(canvas,currentMapView,null);
  try {
    Ride.requestMap(...currentMapView.bounds,token);
  } catch {
    showRideMap({token,coverage:'none',features:[]});
  }
}


let lastSplits=null;

// Called by RideSummaryActivity when the app theme changes. Redrawing in place keeps the current
// page, the selected stop and any picture export that is in progress.
function setRideTheme(dark){
 if(dark)document.documentElement.dataset.theme='dark';
 else delete document.documentElement.dataset.theme;
 if(currentMapView)drawRideMap(el('route'),currentMapView,currentRideMap);
 if(lastSplits)drawSplits(lastSplits.canvas,lastSplits.laps,lastSplits.first);
}

function drawSplits(canvas,laps,first){
 lastSplits={canvas,laps,first};
 const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 ctx.clearRect(0,0,w,h);
 const max=Math.max(1,...laps.map(l=>l.seconds||0));
 el('chart-scale').textContent=laps.some(l=>l.seconds!==null)?'Longest '+duration(max):'Timing unavailable';
 const step=(w-10)/Math.max(laps.length,1);
 const dark=rideMapPalette()===rideMapPalettes.dark;
 ctx.strokeStyle=dark?'#3a3944':'#dedde7';ctx.lineWidth=1;
 for(let y=38;y<=150;y+=54){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
 laps.forEach((lap,i)=>{
   const bar=(lap.seconds||0)/max*116;
   ctx.fillStyle=lap.meters<1000?(dark?'#ff5c9a':'#d32174'):(dark?'#9d8bff':'#7561dc');
   ctx.fillRect(5+i*step,150-bar,Math.max(1,Math.min(28,step*.68)),bar);
 });
 ctx.font='22px "Source Sans 3", sans-serif';ctx.fillStyle=dark?'#b3b1bf':'#585665';
 ctx.textAlign='left';ctx.fillText('Lap '+(first+1),0,186);
 ctx.textAlign='right';ctx.fillText('Lap '+(first+laps.length),w,186);ctx.textAlign='left';
}
function bindSwipe(pager,change) {
 let gesture=null;
 pager.onpointerdown=e=>{
   if(!e.isPrimary || e.button!==0 || e.target.closest('button,summary,details,select,a')){gesture=null;return;}
   gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
   pager.setPointerCapture(e.pointerId);
 };
 function clearDrag(){gesture=null;pager.classList.remove('dragging');pager.style.removeProperty('--drag-offset');}
 pager.onpointermove=e=>{
   if(!gesture||gesture.id!==e.pointerId)return;
   const dx=e.clientX-gesture.x, dy=e.clientY-gesture.y;
   if(Math.abs(dx)<8||Math.abs(dx)<=Math.abs(dy)*1.45)return;
   pager.classList.remove('enter-forward','enter-back');pager.classList.add('dragging');
   pager.style.setProperty('--drag-offset',Math.max(-52,Math.min(52,dx*.25))+'px');
 };
 pager.onpointercancel=pager.onlostpointercapture=clearDrag;
 pager.onpointerup=e=>{
   if(!gesture || e.pointerId!==gesture.id)return;
   const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
   clearDrag();
   if(Math.abs(dx)>=44 && Math.abs(dx)>Math.abs(dy)*1.45)change(dx<0?1:-1);
 };
 pager.onkeydown=e=>{
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();change(e.key==='ArrowRight'?1:-1);}
 };
}
function showRidePlaces(places={}) {
 const names=[places.start,places.end].filter(Boolean);
 const label=el('places');
 label.textContent=[...new Set(names)].join(' → ');
 label.hidden=!names.length;
}

function drawStopProfile(ride) {
 const profile=el('stop-profile'), track=el('stop-track'), list=el('stop-list');
 const metric=el('open-stops'), pin=el('stop-map-pin'), detail=el('stop-map-detail');
 const label=el('stop-map-label'), clear=el('clear-map-stop');
 let selected=null, firstButton=null;

 function focusRow(button) {
   button.focus({preventScroll:true});
   button.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function clearSelection(restoreFocus=false) {
   const previous=selected;
   selected=null;
   previous?.setAttribute('aria-pressed','false');
   pin.hidden=true;detail.hidden=true;pin.textContent='';label.textContent='';
   if(restoreFocus && previous && profile.open)focusRow(previous);
 }
 function syncDisclosure() {
   metric.setAttribute('aria-expanded',String(profile.open));
   if(!profile.open)clearSelection();
 }
 track.replaceChildren();
 list.replaceChildren();
 profile.open=false;
 profile.hidden=!ride.stopEvents.length;
 metric.disabled=profile.hidden;
 profile.ontoggle=syncDisclosure;
 syncDisclosure();
 clear.onclick=()=>clearSelection(true);
 metric.onclick=()=>{
   if(profile.hidden)return;
   profile.open=!profile.open;
   syncDisclosure();
   if(profile.open && firstButton)focusRow(firstButton);
 };
 if(profile.hidden)return;
 for(const [index,stop] of ride.stopEvents.entries()){
   const mark=document.createElement('span');
   mark.className='stop-mark';
   mark.setAttribute('style','left:'+(ride.meters>0?100*stop.meters/ride.meters:0)+'%');
   track.append(mark);
   const row=document.createElement('li'), button=document.createElement('button');
   const name='Stop '+(index+1), km=(stop.meters/1000).toFixed(2), time=spokenTime(stop.seconds);
   button.setAttribute('aria-label',name+' at '+km+' kilometers, '+time);
   button.setAttribute('aria-controls','stop-map-view');
   button.setAttribute('aria-pressed','false');
   button.disabled=!Number.isFinite(stop.lat) || !Number.isFinite(stop.lon);
   if(!button.disabled && !firstButton) firstButton=button;
   for(const value of [name,km+' km',duration(stop.seconds)]){
     const cell=document.createElement('span');cell.textContent=value;button.append(cell);
   }
   button.onclick=()=>{
     if(selected===button){clearSelection();return;}
     if(!currentMapView || button.disabled)return;
     const [x,y]=currentMapView.project(stop.lon,stop.lat);
     selected?.setAttribute('aria-pressed','false');
     selected=button;button.setAttribute('aria-pressed','true');
     pin.setAttribute('style','left:'+100*x/currentMapView.width+'%;top:'+100*y/currentMapView.height+'%');
     pin.textContent=String(index+1);pin.hidden=false;
     label.textContent=name+' · '+km+' km · '+time;detail.hidden=false;
     clear.focus({preventScroll:true});
     el('stop-map-view').scrollIntoView({block:'nearest',inline:'nearest'});
   };
   row.append(button);list.append(row);
 }
 el('strip-end').textContent=(ride.meters/1000).toFixed(2)+' km';
}

function closeRideOptions(restoreFocus=false) {
 const options=el('ride-options');
 if(options.hidden)return false;
 options.hidden=true;
 el('more').setAttribute('aria-expanded','false');
 globalThis.Ride?.setRideOptionsOpen?.(false);
 if(restoreFocus)el('more').focus?.();
 return true;
}

function dismissRideOptions() {
 if(el('lap-picker').open){
   closeLapPicker(true);
   return true;
 }
 return closeRideOptions(true);
}

function closeLapPicker(restoreFocus) {
 const picker=el('lap-picker');
 if(!picker.open)return;
 picker.close();
 globalThis.Ride?.setRideOptionsOpen?.(false);
 if(restoreFocus)el('jump-open').focus();
}

function bindLapPicker(laps,goToLap) {
 const picker=el('lap-picker'), input=el('lap-number'), error=el('jump-error');
 el('jump-open').onclick=()=>{
   if(!laps.length || picker.open)return;
   closeRideOptions();
   const last=laps[laps.length-1];
   el('lap-limits').textContent='(1–'+laps.length+')';
   el('jump-last-detail').textContent='Lap '+laps.length+' · '+(last.meters/1000).toFixed(2)+' km'
     +(last.seconds===null?'':' · '+duration(last.seconds));
   input.value='';input.removeAttribute('aria-invalid');error.textContent='';
   picker.showModal();
   globalThis.Ride?.setRideOptionsOpen?.(true);
   el('jump-heading').focus();
 };
 function select(lapNumber) {
   closeLapPicker(false);
   goToLap(lapNumber);
 }
 el('jump-form').onsubmit=event=>{
   event.preventDefault();
   const value=input.value.trim(), number=Number(value);
   if(!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number<1 || number>laps.length){
     error.textContent='Enter a whole number from 1 to '+laps.length+'.';
     input.setAttribute('aria-invalid','true');input.focus();return;
   }
   select(number);
 };
 el('jump-last').onclick=()=>select(laps.length);
 el('jump-close').onclick=()=>closeLapPicker(true);
 picker.oncancel=event=>{event.preventDefault();closeLapPicker(true);};
 picker.onclick=event=>{
   if(event.target!==picker)return;
   const bounds=picker.getBoundingClientRect();
   if(event.clientY<bounds.top || event.clientY>bounds.bottom ||
      event.clientX<bounds.left || event.clientX>bounds.right)closeLapPicker(true);
 };
}

document.addEventListener?.('pointerdown',event=>{
 if(!event.target.closest('#more,#ride-options'))closeRideOptions();
});
document.addEventListener?.('focusin',event=>{
 if(!event.target.closest('#more,#ride-options'))closeRideOptions();
});
document.addEventListener?.('keydown',event=>{
 if(event.key==='Escape' && !el('ride-options').hidden){
   event.preventDefault();
   closeRideOptions(true);
 }
});

function rideDate(samples){
 for(let i=0;i+3<samples.length;i+=4){
   if(!Number.isFinite(samples[i]) || Math.abs(samples[i])>90 ||
      !Number.isFinite(samples[i+1]) || Math.abs(samples[i+1])>180)continue;
   const time=samples[i+2];
   if(!(time>0))return '';
   const date=new Date(time*1000);
   if(!Number.isFinite(date.getTime()))return '';
   return date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
     +' · '+date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
 }
 return '';
}

function showRide(samples,places={},title=''){
 const r=summarize(samples);
 r.title=(typeof title==='string' && title.trim()) || 'Recorded ride';
 r.dateLabel=rideDate(samples);
 closeRideOptions();
 closeLapPicker(false);
 drawStopProfile(r);
 el('more').hidden=!r.route.length;
 el('close').onclick=()=>Ride.close();
 if(!r.route.length){
   ++currentMapToken;currentMapView=null;mapReady=false;updatePictureButtons();
   document.querySelector('main').hidden=true;
   el('status').textContent='This saved track has no available GPS points.';return;
 }
 document.querySelector('main').hidden=false;el('status').textContent='';
 el('overview').hidden=false;
 el('ride-date').textContent=r.dateLabel;el('ride-date').hidden=!r.dateLabel;
 loadRideMap(r.route);
 showRidePlaces(places);
 el('more').onclick=()=>{
   const options=el('ride-options');
   if(!options.hidden){closeRideOptions(true);return;}
   options.hidden=false;el('more').setAttribute('aria-expanded','true');
   globalThis.Ride?.setRideOptionsOpen?.(true);
   el('read').focus?.();
 };
 el('open-map').onclick=()=>Ride.openMap();
 el('distance').textContent=(r.meters/1000).toFixed(2);
 el('moving').textContent=r.timed?duration(r.moving):'—';
 el('elapsed').textContent=r.timed?duration(r.observed):'—';
 el('timing-detail').textContent=(r.timed?'Time at low speed: '+duration(r.stopped)+'.':'Timing unavailable.')+(r.missing?' Untracked time: '+duration(r.missing)+'.':'');
 el('stops').textContent=r.timed?r.stops:'—';
 el('stop-unit').textContent=r.timed && r.stops===1?'stop':'stops';
 const count=pageCount(r.laps),pager=el('pager');
 let index=0;
 function render(next,animate=false){
   const previous=index;index=Math.max(0,Math.min(next,count-1));
   if(animate && index===previous)return;
   const first=index===0?0:coverLaps+(index-1)*continuationLaps;
   const laps=r.laps.slice(first,first+(index===0?coverLaps:continuationLaps));
   pager.dataset.pageIndex=String(index);pager.scrollTop=0;
   closeRideOptions();
   el('heading').textContent=index===0?r.title:'Laps '+(first+1)+'–'+(first+laps.length);
   el('counter').textContent='Page '+(index+1)+' of '+count;
   el('overview').hidden=index!==0;el('chart-panel').hidden=index===0;
   el('ride-details').hidden=index!==0;
   if(index>0)drawSplits(el('chart'),laps,first);
   el('lap-range').textContent=laps.length?(first+1)+'–'+(first+laps.length)+' of '+r.laps.length:'';
   el('laps').replaceChildren();
   if(!laps.length)el('laps').textContent='No distance recorded.';
   for(const [offset,lap] of laps.entries()){
     const row=document.createElement('li');
     row.dataset.lap=String(first+offset+1);
     const number=document.createElement('span');number.className='index';number.textContent=String(first+offset+1).padStart(2,'0');
     const distance=document.createElement('span');distance.className='lap-distance';distance.textContent=(lap.meters/1000).toFixed(2)+' km';
     if(lap.meters<1000){const tag=document.createElement('span');tag.className='partial';tag.textContent='Partial lap';distance.append(tag);}
     const time=document.createElement('span');time.className='lap-time';time.textContent=duration(lap.seconds);
     row.append(number,distance,time);el('laps').append(row);
   }
   el('prev').disabled=index===0;el('next').disabled=index===count-1;
   pager.classList.remove('enter-back','enter-forward');
   if(animate){void pager.offsetWidth;pager.classList.add(index>previous?'enter-forward':'enter-back');}
 }
 el('prev').onclick=()=>render(index-1,true);el('next').onclick=()=>render(index+1,true);
 bindLapPicker(r.laps,number=>{
   const page=number<=coverLaps?0:1+Math.floor((number-coverLaps-1)/continuationLaps);
   render(page);
   const row=el('laps').querySelector('[data-lap="'+number+'"]'),lap=r.laps[number-1];
   row.classList.add('selected-lap');row.tabIndex=-1;
   row.setAttribute('aria-current','true');
   row.setAttribute('aria-label','Lap '+number+', '+(lap.meters/1000).toFixed(2)+' kilometers'
     +(lap.meters<1000?', partial lap':'')+', '+(lap.seconds===null?'timing unavailable':spokenTime(lap.seconds)));
   row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'});
 });
 el('activity-tab').onclick=()=>{render(0);pager.focus?.();};
 document.querySelector('nav').hidden=count<2;
 bindSwipe(pager,delta=>render(index+delta,true));render(0);
 const distance=(r.meters/1000).toFixed(2)+' kilometers';
 const recap=r.timed?'You rode '+distance+'. Moving time was '+spokenTime(r.moving)+'. You made '+r.stops+(r.stops===1?' stop.':' stops.'):'Your route covers '+distance+'. Timing is unavailable.';
 el('read').onclick=()=>{
   closeRideOptions(true);
   Ride.read(recap+(r.laps.length?' Your last lap was '+(r.laps[r.laps.length-1].meters/1000).toFixed(2)+' kilometers'+(r.laps[r.laps.length-1].seconds===null?'':' in '+spokenTime(r.laps[r.laps.length-1].seconds))+'.':''));
 };
 for(const action of ['save','share']){
   el(action).textContent=(action==='save'?'Save ':'Share ')+(count===1?'image':count+' images');
   el(action).onclick=()=>{
     if(!mapReady || exportInProgress)return;
     closeRideOptions(true);
     const cover=document.createElement('canvas');cover.width=1080;cover.height=1350;
     r.placeLabel=el('places').textContent;
     return exportRide(action,cover,r.laps,r);
   };
 }
}
