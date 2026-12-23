const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const assets = path.join(__dirname, '../../android/app/src/main/assets/ride');
const samples = [0,-0.04,1,0, 0,0,61,0, 0,0.04,121,0];
const place = {kind:'place',name:'Test Crossing',points:[0,0.012]};

function makeElement() {
  return {
    textContent:'', hidden:false, disabled:false, dataset:{},
    classList:{add(){},remove(){}}, setAttribute(){}, append(){}, replaceChildren(){}
  };
}

// Keep a record of the source and visible labels of each copied bitmap at draw time.
function makeCanvas(id) {
  const canvas = Object.assign(makeElement(),{id,width:780,height:410,labels:[],copies:[]});
  const context = {
    fillRect(x,y,w,h) {
      if (!x && !y && w === canvas.width && h === canvas.height) {
        canvas.labels = [];
        canvas.copies = [];
      }
    },
    fillText(label) { canvas.labels.push(String(label)); },
    drawImage(source) { canvas.copies.push({source:source.id,labels:source.labels.slice()}); },
    measureText(label) { return {width:String(label).length*10}; },
    save(){}, restore(){}, clearRect(){}, beginPath(){}, moveTo(){}, lineTo(){},
    closePath(){}, fill(){}, stroke(){}, arc(){}, setLineDash(){}, strokeText(){}
  };
  canvas.getContext = () => context;
  canvas.toDataURL = () => 'data:image/png;base64,'+
      Buffer.from(JSON.stringify({copies:canvas.copies,labels:canvas.labels})).toString('base64');
  return canvas;
}

function setup() {
  const elements = new Map([['route',makeCanvas('route')],['chart',makeCanvas('chart')]]);
  const pages = [], requests = [];
  function el(id) {
    if (!elements.has(id)) elements.set(id,makeElement());
    return elements.get(id);
  }
  el('map-credit').textContent='© OpenStreetMap contributors · ODbL';
  const scope = vm.createContext({
    setTimeout, clearTimeout,
    document:{
      getElementById:el, querySelector:el,
      createElement:tag=>tag==='canvas'?makeCanvas('export'):makeElement()
    },
    Ride:{
      requestMap(...args) { requests.push(args.at(-1)); },
      picturePage(action,index,count,encoded) {
        pages.push({action,index,count,...JSON.parse(Buffer.from(encoded,'base64').toString())});
        return true;
      },
      cancelPictures() { assert.fail('Unexpected cancellation'); }
    }
  });
  for (const file of ['stats.js','ride-map.js','screen.js'])
    vm.runInContext(fs.readFileSync(path.join(assets,file),'utf8'),scope);
  return {scope,el,pages,requests};
}

test('late place names update only the label and a new ride clears it', () => {
  const {scope,el,requests}=setup();
  scope.showRide(samples);
  el('next').onclick();
  assert.equal(el('pager').dataset.pageIndex,'1');
  scope.showRidePlaces({start:'Pagsanjan',end:'Lumban'});
  assert.equal(el('places').textContent,'Pagsanjan → Lumban');
  assert.equal(el('pager').dataset.pageIndex,'1');
  assert.equal(requests.length,1);
  scope.showRide(samples);
  assert.equal(el('places').hidden,true);
  assert.equal(el('places').textContent,'');
});

test('saved title, local ride date and resolved place reach the exported activity', async () => {
  const {scope,el,pages,requests}=setup();
  const start=1700000000;
  const dated=samples.map((v,i)=>i%4===2?start+v-1:v);
  const title='Ride <after rain>';
  scope.showRide(dated,{},title);
  assert.equal(el('heading').textContent,title);
  const label=el('ride-date').textContent;
  assert.ok(label.includes('2023'));
  scope.showRideMap({token:requests.at(-1),coverage:'none',features:[]});
  scope.showRidePlaces({start:'Philippines',end:'Philippines'});
  await el('save').onclick();
  const cover=pages[0].labels.join(' ');
  for(const value of [title,label,'Philippines'])assert.ok(cover.includes(value));
  scope.showRide([0,0,0,0,0,.01,0,0]);
  assert.equal(el('ride-date').hidden,true);
  assert.equal(el('heading').textContent,'Recorded ride');
});

test('finding a lap crosses page boundaries and focuses the final partial lap', () => {
  const {scope,el}=setup(), list=el('laps'), rows=new Map();
  const picker=el('lap-picker'), input=el('lap-number');
  let focused;
  list.replaceChildren=()=>rows.clear();
  list.append=row=>{
    row.focus=()=>{focused=row;};
    row.scrollIntoView=()=>{};
    rows.set(row.dataset.lap,row);
  };
  list.querySelector=selector=>rows.get(selector.match(/"(\d+)"/)[1]);
  picker.showModal=()=>{picker.open=true;};
  picker.close=()=>{picker.open=false;};
  for(const id of ['lap-number','jump-heading','jump-open']){
    el(id).focus=()=>{focused=el(id);};
  }
  input.removeAttribute=()=>{};
  const endLongitude=306370/6371000*180/Math.PI;
  scope.showRide([0,0,100,0,0,endLongitude,200,0]);
  for(const [number,index] of [[6,0],[7,1],[36,1],[37,2],[307,11]]){
    el('jump-open').onclick();
    input.value=String(number);
    el('jump-form').onsubmit({preventDefault(){}});
    assert.equal(picker.open,false);
    assert.equal(el('pager').dataset.pageIndex,String(index));
    assert.equal(focused,rows.get(String(number)));
  }
  el('jump-open').onclick();
  input.value='308';
  el('jump-form').onsubmit({preventDefault(){}});
  assert.equal(picker.open,true);
  assert.equal(focused,input);
  assert.match(el('jump-error').textContent,/1 to 307/);
  assert.equal(scope.dismissRideOptions(),true);
  assert.equal(focused,el('jump-open'));
});

for (const coverage of ['available','partial','none']) {
  test('Save and Share copy the current '+coverage+' map after its callback', async() => {
    const {scope,el,pages,requests} = setup();
    scope.showRide(samples);
    const firstToken = requests.at(-1);
    scope.showRide(samples);
    const token = requests.at(-1);
    assert.notEqual(firstToken,token);
    for (const action of ['save','share']) assert.equal(el(action).disabled,true);
    scope.showRideMap({token:firstToken,coverage:'available',features:[{...place,name:'Old map'}]});
    for (const action of ['save','share']) assert.equal(el(action).disabled,true);
    assert.equal(pages.length,0);

    const attribution = coverage === 'partial' ? 'Custom map provider · © OpenStreetMap contributors' : undefined;
    scope.showRideMap({token,coverage,features:coverage==='none'?[]:[place],attribution});
    const labels = [...el('route').labels];
    assert.ok(labels.includes('Start') && labels.includes('Finish'));
    assert.equal(labels.includes(place.name),coverage!=='none');
    assert.ok(!labels.includes('Old map'));
    // A late callback must also leave an already resolved cover untouched.
    scope.showRideMap({token:firstToken,coverage:'none',features:[]});
    assert.deepEqual(el('route').labels,labels);

    for (const action of ['save','share']) {
      pages.length=0;
      assert.equal(el(action).disabled,false);
      await el(action).onclick();
      assert.deepEqual(pages.map(p=>[p.action,p.index,p.count]),[[action,0,2],[action,1,2]]);
      assert.deepEqual(pages[0].copies,[{source:'route',labels}]);
      assert.deepEqual(pages[1].copies,[]);
      const coverCredit = pages[0].labels.join(' ');
      assert.equal(coverCredit.includes('© OpenStreetMap contributors'),coverage!=='none');
      if (attribution) assert.ok(coverCredit.includes(attribution));
      const lapLabels = pages.flatMap(p=>p.labels.filter(label=>/^Lap \d/.test(label)));
      assert.deepEqual(lapLabels.map(label=>label.match(/^Lap (\d+)/)[1]),
                       ['1','2','3','4','5','6','7','8','9']);
      assert.ok(pages[1].labels.includes('Partial lap'));
    }
  });
}
