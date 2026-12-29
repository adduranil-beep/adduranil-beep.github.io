const test=require('node:test'),assert=require('node:assert/strict'),A=require('../airlines.js'),D=require('../deck.js');
test('33 airline choices (11 Indonesian, 22 international); all 17 models are available',()=>{
 assert.equal(A.rows.length,34);assert.equal(A.rows.filter(r=>r.country==='Indonesia').length,11);
 assert.equal(A.rows.filter(r=>!['Indonesia','Simulasi'].includes(r.country)).length,22);
 assert.equal(new Set(A.rows.map(r=>r.id)).size,34);assert.equal(A.get('sky').types.length,17);
 const all=new Set();for(const r of A.rows.slice(1)){assert.ok(r.types.length&&r.trim&&r.accent);for(const t of r.types){assert.ok(D.profiles[t]);assert.ok(A.names[t]);all.add(t)}}
 assert.equal(all.size,17);
});
test('airlines cannot select incompatible planes, specific families and operator are preserved',()=>{
 assert.deepEqual(A.get('ga').types,['B737-800','A330','B777']);assert.deepEqual(A.get('qg').types,['A320','ATR72-600']);
 assert.deepEqual(A.get('ek').types,['A350','B777','A380']);assert.equal(A.choose('ga','A380'),'B737-800');
 assert.equal(A.choose('ek','A380'),'A380');assert.equal(A.choose('qg','B747'),'A320');assert.equal(A.choose('sky','B747'),'B747');
 assert.equal(A.get('__proto__').id,'sky');assert.equal(A.nameFor('qf','A220'),'QantasLink');assert.equal(A.nameFor('qf','A380'),'Qantas');
});
const B=require('../brand-assets.js');
test('every selectable operator has a local referenced mark',()=>{
 for(const a of A.rows.slice(1)){
  const key=A.brandKey(a.id,a.types[0]);
  assert.ok(B[key],key)
  assert.match(B[key].logo,/^data:image\/webp;base64,/);
  assert.match(B[key].source,/^https:\/\//);
 }
 assert.equal(Object.keys(B).length,33);
 assert.equal(A.brandKey('sky','A220'),'sky');assert.equal(B.sky,undefined);
 assert.equal(A.brandKey('qf','A220'),'ql');assert.equal(A.brandKey('qf','B787'),'qf');
 assert.notEqual(B.ql.logo,B.qf.logo);
 assert.equal(Object.values(B).filter(x=>x.tail).length,12);
});
test('brand decal fits bounds without distorting aspect ratio',()=>{
 for(const [w,h] of [[320,50],[200,200],[75,160]]){const f=A.fitLogo(w,h,600,84);assert.ok(f.w<=600&&f.h<=84);assert.ok(Math.abs(f.w/f.h-w/h)<1e-9)}
});
const I=require('../indonesia-livery.js');
test('every Indonesian airline has a distinct full livery and complete title',()=>{
 const ids=A.rows.filter(r=>r.country==='Indonesia').map(r=>r.id);
 assert.ok(ids.every(id=>id==='ga-atr'?I.get('ga'):I.get(id)));
 for(const id of ids){
  const key=id==='ga-atr'?'ga':id,p=I.get(key);assert.ok(p.shell&&p.tip&&p.engine&&p.w>=600&&p.h>=120);
  assert.match(B[key].logo,/^data:image\/webp;base64,/);
  if(p.tail==='asset')assert.match(B[key].tail,/^data:image\/webp;base64,/);
  else assert.ok(['nature','batik','ribbon','parent','trigana','tenun','mark'].includes(p.tail));
 }
 assert.equal(I.get('sq'),null);assert.equal(I.get('__proto__'),null);
 assert.match(B.qz.bodyLogo,/^data:image\/webp;base64,/);
 assert.equal(I.get('qz').shell,'#d30e27');assert.equal(I.get('id').engine,'#c90031');
});
test('paint functions support regional patterns, and leave asset/mark handling to renderer',()=>{
 const ctx={createLinearGradient:()=>({addColorStop(){}}),fillRect(){},beginPath(){},moveTo(){},lineTo(){},bezierCurveTo(){},closePath(){},fill(){},stroke(){},strokeRect(){},save(){},restore(){},translate(){},rotate(){},scale(){},clip(){}};
 for(const id of Object.keys(I.profiles)){assert.equal(I.fin(ctx,512,512,id),!['asset','parent','mark'].includes(I.get(id).tail));I.body(ctx,1024,2048,id)}
 assert.equal(I.fin(ctx,512,512,'sq'),false);
});

test('ATR fleet families and historical options are explicit',()=>{assert.deepEqual(A.get('iw').types,['ATR72-500','ATR72-600']);assert.equal(A.choose('qg','ATR72-600'),'ATR72-600');assert.equal(A.choose('ek','ATR72-600'),'A350');assert.deepEqual(A.get('jc').types,['ATR42-600','ATR72-600']);assert.match(A.get('tn-atr').name,/historis/);assert.match(A.get('ga-atr').name,/historis/);assert.equal(A.brandKey('ga-atr','ATR72-600'),'ga')});

test('regional logo references, parent tail mappings and historic logo attribution are complete',()=>{for(const k of ['iw','il','tn-atr','nz','pg','fy','6e','jc'])assert.ok(B[k]?.logo&&I.get(k));assert.match(B['tn-atr'].credit,/CC BY-SA 3.0/);assert.equal(I.get('iw').tail,'parent');assert.equal(I.get('il').tail,'trigana');assert.equal(I.get('tn-atr').tail,'tenun');assert.equal(I.get('jc').tail,'parent')});
