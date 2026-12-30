'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const src=fs.readFileSync(require.resolve('../flight.js'),'utf8');
const pure=src.slice(src.indexOf('function runwayVisualLightPlan('),src.indexOf('function buildRunwayGuidance('));
const c={window:{},Math,Number,clamp:(x,a,b)=>Math.max(a,Math.min(b,x))};
vm.createContext(c);
vm.runInContext(fs.readFileSync(require.resolve('../airports.js'),'utf8')+fs.readFileSync(require.resolve('../runways.js'),'utf8')+pure,c);
const counts=p=>Object.fromEntries(Object.entries(p.groups).map(([k,v])=>[k,v.length]));
test('all 1250 airport selections have finite guide geometry on every modeled runway',()=>{
 let airports=0,actual=0,fallback=0,runwayCount=0;
 for(const ap of c.window.SKY_AIRPORTS){const l=c.window.SkyAirfields.get(ap),rs=[{...l,x:0,z:0,angle:0},...l.other],plan=c.runwayVisualLightPlan(rs);airports++;if(l.actual)actual++;else fallback++;
  assert.equal(plan.summary.length,rs.length,ap[0]);runwayCount+=rs.length;
  for(const x of plan.summary)assert(x.points>=30,ap[0]+x.id);
  for(const pts of Object.values(plan.groups))for(const p of pts)assert(Number.isFinite(p.x)&&Number.isFinite(p.z),ap[0]);
 }
 assert.equal(airports,1250);assert.equal(actual,1156);assert.equal(fallback,94);assert.equal(runwayCount,1813);
});
test('guide colors follow rotated runway geometry and include unlighted data',()=>{
 const rw={x:2000,z:3000,angle:Math.PI/2,length:2100,width:45,le:'09',he:'27',leThreshold:120,heThreshold:0,lighted:false};
 const p=c.runwayVisualLightPlan([rw]),n=counts(p);for(const k of ['edge','center','green','red','approach','warm'])assert(n[k]>0,k);
 assert.equal(p.summary[0].publishedLighted,false);
 for(const q of p.groups.edge)assert(Math.abs(Math.abs(q.z-3000)-(45/2+1.5))<1e-8);
 for(const q of p.groups.center)assert(Math.abs(q.z-3000)<1e-8);
 assert(p.groups.green.some(q=>Math.abs(q.x-(2000+1050-120-3))<.01));
});
test('approach bars do not cross other runway footprints',()=>{
 const a={x:0,z:0,angle:0,length:1200,width:50,le:'36',he:'18',lighted:true},b={x:0,z:850,angle:Math.PI/2,length:1800,width:60,le:'09',he:'27',lighted:true};
 const p=c.runwayVisualLightPlan([a,b]);
 for(const v of p.groups.approach.filter(x=>x.runway==='36/18'))assert(!(Math.abs(v.z-850)<42&&Math.abs(v.x)<912));
});
test('mapped and generic airfields share the runway guide; photo mode keeps it visible',()=>{
 assert.match(src,/runways.forEach\(drawRunway\);\s*buildRunwayGuidance\(root,runways\);\s*if\(mapped\)/);
 assert.match(src,/o===root.userData.runwayLights\?\.group/);
 assert.match(src,/updateFlightHaptics\(s,t\);updateRunwayGuidance\(\)/);
 assert.match(src,/sizeAttenuation:false,transparent:true,opacity:halo/);
 assert.match(src,/LAMPU RUNWAY SIM/);
});
