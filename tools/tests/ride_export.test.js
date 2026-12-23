const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

for (const total of [0, 1, 6, 7, 36, 37, 307]) {
  test('save and share include every lap for '+total+' laps', async () => {
    const pages = [];
    const buttons = {};
    function canvas() {
      const labels = [];
      const ctx = {fillRect(){},fillText(text,x,y){
        assert.ok(y < 1350);
        labels.push(text);
      }};
      return {width:1080,height:1350,getContext:()=>ctx,
        toDataURL:()=>'data:image/png;base64,'+Buffer.from(JSON.stringify(labels.splice(0))).toString("base64")};
    }
    const sandbox = vm.createContext({
      document:{getElementById:id=>buttons[id]??={}, createElement:canvas},
      Ride:{picturePage:(action,page,count,png)=>{pages.push({action,page,count,labels:JSON.parse(Buffer.from(png,"base64").toString())});return true;}},
      setTimeout, laps:Array.from({length:total},(_,i)=>({meters:i===total-1?370:1000,seconds:90+i})),
      duration:String, cover:canvas()
    });
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../../android/app/src/main/assets/ride/screen.js'),'utf8'),sandbox);
    for (const action of ['save','share']) {
      pages.length=0;
      await vm.runInContext("drawLapPage(cover,laps,0);exportRide('"+action+"',cover,laps)",sandbox);
      const expected=1+Math.ceil(Math.max(0,total-6)/30);
      assert.equal(pages.length,expected);
      pages.forEach((p,i)=>{assert.equal(p.action,action);assert.equal(p.page,i);assert.equal(p.count,expected);});
      assert.deepEqual(pages.flatMap(p=>p.labels.filter(text=>/^Lap \d/.test(text))),
                       sandbox.laps.map((_,i)=>'Lap '+(i+1)));
      if (total) {
        assert.ok(pages.at(-1).labels.includes('Partial lap'));
        assert.ok(pages.at(-1).labels.includes('0.37 km'));
      }
    }
  });
}

