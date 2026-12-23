'use strict';
function summarize(samples) {
  const route = [], laps = [], stopEvents = [];
  let meters=0, moving=0, stopped=0, observed=0, missing=0, timed=false;
  let pendingStop=null;
  let lapSeconds=0, lapKnown=true, last=null, line=null;
  function finishStop() {
    if (pendingStop && pendingStop.seconds>=10) stopEvents.push(pendingStop);
    pendingStop=null;
  }
  for (let i=0;i<samples.length;i+=4) {
    const [lat,lon,t,segment]=samples.slice(i,i+4);
    if (!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180) {
      finishStop(); last=null; continue;
    }
    const dt=last?t-last.t:0;
    const hasTimes=last && t>0 && last.t>0;
    const gap=hasTimes && (dt<=0 || dt>120);
    if (!last || segment!==last.segment || gap) {
      if(last && t>0 && last.t>0 && dt>0) missing+=dt;
      finishStop(); line=[]; route.push(line);
    } else {
      const rad=Math.PI/180;
      const h=Math.sin((lat-last.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(last.lat*rad)*Math.sin((lon-last.lon)*rad/2)**2;
      const distance=12742000*Math.asin(Math.sqrt(Math.min(1,h)));
      if(hasTimes){
        timed=true; observed+=dt;
        if(distance/dt>=1){moving+=dt;finishStop();}
        else {
          if(!pendingStop) pendingStop={meters,lat:last.lat,lon:last.lon,seconds:0};
          stopped+=dt;pendingStop.seconds+=dt;
        }
      } else {finishStop();lapKnown=false;}
      let remaining=distance, seconds=hasTimes?dt:0;
      while (meters+remaining >= (laps.length+1)*1000) {
        const boundary=(laps.length+1)*1000, used=boundary-meters;
        const portion=remaining>0?seconds*used/remaining:0;
        laps.push({meters:1000,seconds:lapKnown&&hasTimes?lapSeconds+portion:null});
        remaining-=used;seconds-=portion;meters=boundary;lapSeconds=0;lapKnown=!!hasTimes;
      }
      lapSeconds+=seconds; meters+=remaining;
    }
    line.push([lat,lon]); last={lat,lon,t,segment};
  }
  finishStop();
  const tail=meters-laps.length*1000;
  if(tail>0.01) laps.push({meters:tail,seconds:lapKnown&&timed?lapSeconds:null});
  else if(laps.length && laps[laps.length-1].seconds!==null) laps[laps.length-1].seconds+=lapSeconds;
  return {route,laps,meters,moving,stopped,stops:stopEvents.length,stopEvents,observed,missing,timed};
}
function duration(sec){
 if(sec===null)return '—';
 const n=Math.round(sec), pad=v=>String(v).padStart(2,'0');
 return n>=3600?Math.floor(n/3600)+':'+pad(Math.floor(n/60)%60)+':'+pad(n%60):Math.floor(n/60)+':'+pad(n%60);
}
function spokenTime(s){
 const n=Math.round(s);
 const parts=[[Math.floor(n/3600),'hour'],[Math.floor(n/60)%60,'minute'],[n%60,'second']];
 return parts.filter(([value])=>value>0)
   .map(([value,unit])=>value+' '+unit+(value===1?'':'s')).join(' ') || '0 seconds';
}
if(typeof module!=='undefined')module.exports={summarize,duration,spokenTime};

