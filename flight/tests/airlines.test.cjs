const test=require('node:test'),assert=require('node:assert/strict'),A=require('../airlines.js'),D=require('../deck.js');
test('24 real airlines in 7 Indonesian and 17 international choices; all 11 models are available',()=>{
 assert.equal(A.rows.length,25);assert.equal(A.rows.filter(r=>r.country==='Indonesia').length,7);
 assert.equal(A.rows.filter(r=>!['Indonesia','Simulasi'].includes(r.country)).length,17);
 assert.equal(new Set(A.rows.map(r=>r.id)).size,25);assert.equal(A.get('sky').types.length,11);
 const all=new Set();for(const r of A.rows.slice(1)){assert.ok(r.types.length&&r.trim&&r.accent);for(const t of r.types){assert.ok(D.profiles[t]);assert.ok(A.names[t]);all.add(t)}}
 assert.equal(all.size,11);
});
test('airlines cannot select incompatible planes, specific families and operator are preserved',()=>{
 assert.deepEqual(A.get('ga').types,['B737-800','A330','B777']);assert.deepEqual(A.get('qg').types,['A320']);
 assert.deepEqual(A.get('ek').types,['A350','B777','A380']);assert.equal(A.choose('ga','A380'),'B737-800');
 assert.equal(A.choose('ek','A380'),'A380');assert.equal(A.choose('qg','B747'),'A320');assert.equal(A.choose('sky','B747'),'B747');
 assert.equal(A.get('__proto__').id,'sky');assert.equal(A.nameFor('qf','A220'),'QantasLink');assert.equal(A.nameFor('qf','A380'),'Qantas');
});
