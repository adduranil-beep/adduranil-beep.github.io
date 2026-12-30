// Compact public OSM Overpass JSON extracts for optional offline scenery.
// Usage: node flight/tools/build_airport_layouts.cjs DIRECTORY
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),A=require('../airport-layout.js');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../airports.js'),'utf8'),ctx);
const all={};for(const file of fs.readdirSync(process.argv[2]).filter(f=>/^[A-Z0-9]{3}\.json$/.test(f)).sort()){
 const code=file.slice(0,3),ap=ctx.window.SKY_AIRPORTS.find(a=>a[0]===code);if(!ap||code==='CGK')continue;
 const d=A.compact(JSON.parse(fs.readFileSync(path.join(process.argv[2],file),'utf8')),ap);if(!d)continue;
 // Preserve every shared taxi junction; remove only near-collinear intermediate points.
 const count=new Map();for(const l of d.taxi)for(const p of l){const k=p.join();count.set(k,(count.get(k)||0)+1)}
 function simplify(l,keep){if(l.length<=2)return l;const out=[l[0]];for(let i=1;i<l.length-1;i++){const a=out.at(-1),b=l[i],c=l[i+1],dx=c[0]-a[0],dy=c[1]-a[1],den=dx*dx+dy*dy,f=den?Math.max(0,Math.min(1,((b[0]-a[0])*dx+(b[1]-a[1])*dy)/den)):0;if(keep(b)||Math.hypot(b[0]-a[0]-dx*f,b[1]-a[1]-dy*f)>1.1)out.push(b)}out.push(l.at(-1));return out}
 d.taxi=d.taxi.map(l=>simplify(l,p=>count.get(p.join())>1));d.apron=d.apron.map(l=>simplify(l,()=>false)).filter(l=>l.length>=4);d.terminal=d.terminal.map(([n,l,h])=>[n,simplify(l,()=>false),h]).filter(([,l])=>l.length>=4);
 all[code]=d;console.log(code,d.taxi.length,d.apron.length,d.terminal.length,d.stands.length,d.gates.length)
}
fs.writeFileSync(path.join(__dirname,'../airport-layout-data.js'),'/* © OpenStreetMap contributors, ODbL 1.0; public map extracts, not certified aviation data. */\nwindow.SKY_AIRPORT_LAYOUTS='+JSON.stringify(all)+';\n');
