const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c={window:{},location:{hostname:'appassets.androidplatform.net'},Image:class{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../navigation.js'),'utf8'),c);
const nav=c.window.SkyNav;
test('NAV zoom changes geographic range independently and clamps both ends',()=>{
 assert.ok(Math.abs(nav.zoomRange(.06,1.5)-.04)<1e-10);
 assert.equal(nav.zoomRange(.06,.5),.12);
 assert.equal(nav.zoomRange(.06,100),.015);
 assert.equal(nav.zoomRange(.06,.00001),6);
 for(const v of [0,-1,NaN,Infinity])assert.equal(nav.zoomRange(.06,v),.06);
 assert.equal(nav.scaleLabel(.015),'1.7 km');
 assert.equal(nav.scaleLabel(6),'667 km');
});
test('wide NAV maps request supported imagery spans with bounded extent',()=>{
 assert.equal(nav.wantedSpan(.06,600,300),.24);
 assert.equal(nav.wantedSpan(.06,300,600),.12);
 assert.equal(nav.wantedSpan(6,1000,200),6);
 for(const view of [[320,800],[844,390],[640,360]])for(const range of [.015,.06,.24,1.2,6])
  assert.ok([.035,.06,.12,.24,.48,1.2,3,6].includes(nav.wantedSpan(range,...view)));
});

test('dash rendering clips extremely long segments to the viewport',()=>{
 const q=nav.clipSegment(-10000000,100,10000000,100,400,300);
 assert.ok(q&&Math.abs(q[0]+8)<.001&&Math.abs(q[2]-408)<.001);
 assert.equal(nav.clipSegment(0,-1000,100,-900,400,300),null);
});
