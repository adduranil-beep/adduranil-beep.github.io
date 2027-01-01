'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {photoPlan}=require('../pro-ultra.js');
const tile=(width,span)=>({image:{width,height:width},bounds:{north:span,south:-span,west:-span,east:span}});
test('nadir view uses the finest complete image, preserves scale and covers rotated corners',()=>{
 const wide=tile(2048,2),near=tile(4096,.10);
 for(const a of [0,.45,Math.PI/2]){
  const p=photoPlan([wide,near],0,0,844,390,a,5000,1);
  assert.equal(p.image,near.image);
  assert.ok(p.width>=844*Math.abs(Math.cos(a))+390*Math.abs(Math.sin(a)));
  assert.equal(p.x,-p.width/2);
  assert.equal(p.y,-p.height/2);
 }
 const edge=photoPlan([near,wide],0,.098,844,390,0,5000,1);
 assert.equal(edge.image,wide.image);
 assert.equal(photoPlan([near],0,14,844,390,0,5000,1),null);
});
test('photo sampling limits overzoom by default and respects the explicit zoom control',()=>{
 const im=tile(2048,2);
 const plan=z=>photoPlan([im],0,0,844,390,.18,1000,z);
 assert.ok(plan(1).width<2048*1.6);
 assert.ok(plan(2).width>plan(1).width);
 assert.equal(photoPlan([null],0,0,0,0,0,1,1),null);
});
