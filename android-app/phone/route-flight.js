// Injected in the phone game in place of its accelerated inter-airport leg.
function beginCruise(){
 const r=routeSession;if(!r||r.phase!=='departure')return;
 const geo=navPosition();
 r.phase='cruise';r.lat=geo.lat;r.lon=geo.lon;
 // Start from the actual point of departure, even if the runway faces away
 // from the destination. Preserve current altitude, airspeed and pitch.
 r.start=[null,null,null,null,geo.lat,geo.lon];r.legKm=R.distance(r.start,r.to);
 r.progress=0;r.km=r.legKm;r.level=SkyPerformance.routeAltitude(SkyPerformance.get(variant),r.km);
 r.arrival=Math.max(0,E.airport(r.to[0])?.sample(r.to[4],r.to[5])||0);
 Object.assign(state,{x:0,z:0,y:state.y+airportDatum,gear:false,flaps:0,ground:false,stage:0,ap:false,spoiler:0});
 state.thr=SkyPanels.setCommon(panelState,.76);
 cruiseScenery(true);sync();R.setFlight(r);if(WX)WX.locationChanged();
 say('RUTE 1× • naik bertahap. Buka PETA / RUTE untuk langsung mendekati tujuan.',8);
}
function cruiseSim(dt,availableThr=SkyPanels.effective(panelState)){
 const s=state,r=routeSession,p=SkyPerformance.get(variant),h=speedAltitude(s);
 const left=r.km*(1-r.progress),command=SkyLocal.profile(p,h,left,r.level,r.arrival);
 const wind=wxData?WX.localWind(WX.windAt(wxData,h),W.heading||0):{x:0,z:0};
 const course=R.bearing({lat:r.lat,lon:r.lon},R.point(r.start,r.to,Math.min(1,r.progress+.0002)))-rad(W.heading||0);
 const maxV=SkyPerformance.target(p,h,availableThr,s.flaps,s.gear,s.spoiler);
 const goal=Math.min(command.goal,maxV);
 const delta=(goal-s.v)*(1-Math.exp(-p.response*dt));
 s.v=Math.max(0,s.v+clamp(delta,-1.45*p.airAccel*dt,p.airAccel*dt));
 const lift=clamp(speedIAS(s)/p.approach,0,1);
 s.vs=mix(s.vs,Math.min(command.vs,Math.max(0,availableThr-.32)*34)*lift-(1-lift)*8,dt*.65);
 integrateAltitude(s,dt,Math.min(s.y,170));
 s.p=Math.asin(clamp(s.vs/Math.max(1,s.v),-.30,.30));
 const track=SkyLocal.track(s.v,s.vs,course,wind);
 s.gs=track.gs;s.h=wrap(track.heading);s.r=mix(s.r,0,dt*1.4);
 R.advance(r,s.gs,dt);s.airTime+=dt;
 if(r.km*(1-r.progress)<=3)beginApproach();
 if(showMsg>0)showMsg-=dt;
}
