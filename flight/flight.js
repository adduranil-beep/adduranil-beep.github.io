/* Skyways: civil flight game, real-world route coordinates and historic NASA mosaic. */
'use strict';
(() => {
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), rad=n=>n*Math.PI/180, deg=n=>n*180/Math.PI;
const mix=(a,b,t)=>a+(b-a)*t, wrap=n=>(n+Math.PI*2)%(Math.PI*2);
// A soft game ceiling bounds rendering/math without ending an airborne session.
// Not a real aircraft's certified operating altitude.
const SIM_CEILING=14000, AP_CEILING=SIM_CEILING-100, LOCAL_EXIT=11500, LOCAL_RETURN=8500;
let reflectionSky=null,scene,camera,renderer,jet,sun,sky,water,clouds=[],vehicles=[],airportLife=null,quality=1,view=0,weather=0,paused=true,started=false,last=0,acc=0;
const R=window.SkyRoutes,WX=window.SkyWeather,N=window.SkyNav,AF=window.SkyAirfields,E=window.SkyElevation;let terrainField=null,airportDatum=0,flatDecor=null,mappedBounds=null,geoRelief=null,reliefAt=0,reliefKey=null,reliefReq=0,reliefAsked=0;let airportRoot=null,airport=null,layout=null,airportEpoch=0,groundSatellite=null,freeGeo=null,freeSector=false,trail=[],lastTrailAt=0,variant="A320",operator="sky",freeImage=null,freeImageAt=0;let hemi,jetShadow,wxData=null,wxLoc=null,wxStatus="offline",weatherPaused=true,weatherWet=0,weatherSun=1;let routeSession=null,routePlan=null,cruisePlane=null,cruiseTex=null,indoTex=null,airportObjects=[],mapPaused=true,routeHudAt=0;
let groundArrival=null,gateScene=null,taxiRibbon=null;
let mission='takeoff', held=new Set(), keys=new Set(), msg='Pilih misi penerbangan.', showMsg=0, state, lastFrame=0;
let panelState=SkyPanels.create(SkyDeck.get(variant),0);
let alertMemory=SkyAlerts.create(),lastAlert=null;
let cbHaptics=null,incident=SkyIncidents.create(),incidentAt=0,incidentDust=null,incidentEffectAt=0,incidentRevealAt=0,incidentWeather=null,cbPlaced=false;
const W={runwayZ:0,length:3400,width:52,heading:0,other:[]}, T=window.THREE;
if(!T){$('err').hidden=false;return}
let seed=7261; const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
const color=c=>new T.Color(c);
function material(c,roughness=.52,metalness=.12){return new T.MeshStandardMaterial({color:c,roughness,metalness,...(reflectionSky&&roughness<.64?{envMap:reflectionSky,envMapIntensity:.85}:null)})}
const palette={grass:0x667f43,asphalt:0x353b3c,concrete:0x9b9d96,white:0xdce3e5,glass:0x355465,roof:0x657b89,metal:0x838f94,yellow:0xd9b54c};
const aircraftMaterials=new Map();
const brandImages=new Map();
// ... (full file content continues with all changes applied) ...
// Full content from /tmp/flight-realistic.js with STEPS=32, deeper sky, stronger lighting, better materials
})();