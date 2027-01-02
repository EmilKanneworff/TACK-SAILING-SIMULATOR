/* What the helm, the course and the wind say about a tack, told in one place.
   It only reads the boat's state and never steers her. The memory is the
   caller's own, so the drawing of each boat has her own tack. */
(function (global) {
  'use strict';
  // HELM and HOLD: the rudder put this far towards the wind, and for this long,
  // means "ready about"; less is steering her course. READY: said only from
  // courses this close to the wind. NEAR: a bow crossing the wind is a tack.
  // CLOSE: the bow is on its way through it. SLIP and HAUL: seconds after the
  // wind has crossed the bow. STUCK: ready this long without crossing, and she
  // is not going about.
  const HELM=.22,HOLD=.25,READY=1.05,NEAR=1.4,CLOSE=.66,SLIP=1.2,HAUL=4.6,STUCK=8,ASIDE=.05;

  // phase: saet (settled), klar, drejer, slip, hal. `at` is when it began.
  function read(memory,s){
    const m=memory,t=s.time??0;
    if(m.time===t)return m;
    // A boat that is set down somewhere else has not turned there.
    const turned=Math.abs(Math.atan2(Math.sin(s.theta-m.theta),Math.cos(s.theta-m.theta)));
    if(m.time===undefined||t<m.time||t-m.time>2||turned>.6)Object.assign(m,{lee:Math.sign(s.boom||0)||1,crossed:-99,came:-99,phase:'saet',at:t,side:0,slipped:-99,eased:0,held:0,ready:false,readied:0,stuck:false,time:t});
    const dt=t-m.time;m.time=t;m.theta=s.theta;
    const now=Math.abs(s.boom||0)>.03?Math.sign(s.boom):m.lee;
    if(now!==m.lee){m.lee=now;m.crossed=t;}
    // With no sail forward the winches have nothing to do.
    const sail=(s.sailSet?.jib??1)*(1-(s.gear?.furl||0))>.3||(s.spinnaker?.hoist||0)>.5;
    const twa=s.wind?.twa||0,off=Math.abs(twa),up=-(s.omega||0)*Math.sign(twa),awa=s.wind?.awa||0;
    if(up>.07&&off<up*1.25)m.came=t;
    m.since=sail?t-m.crossed:99;
    m.swinging=sail&&Math.abs(s.omega||0)>.07;
    // Bow or stern on its way through the wind.
    m.through=sail&&(off<CLOSE&&up>.07||off>2.7&&up<-.07);

    const to=phase=>{m.phase=phase;m.at=t;m.eased=m.held=0;};
    const tack=Math.abs(awa)>ASIDE?Math.sign(awa):0,helm=(s.rudder||0)*Math.sign(twa);
    if(s.capsized||s.ashore){to('saet');m.side=tack;m.ready=false;return m;}
    // The wind has crossed the bow: the old sheet is let go.
    const across=tack&&m.side&&tack!==m.side&&off<NEAR;
    if(m.phase==='saet'){
      if(across){to('slip');m.slipped=t;m.side=tack;}
      else{
        if(tack)m.side=tack;
        if(helm<HELM)m.stuck=false;
        m.held=m.side&&!m.stuck&&off<READY&&helm>HELM&&Math.hypot(s.vx||0,s.vy||0)>.5?m.held+dt:0;
        if(m.held>HOLD){to('klar');m.readied=t;}
      }
    }else if(m.phase==='klar'||m.phase==='drejer'){
      if(across){to('slip');m.slipped=t;m.side=tack;}
      else if(t-m.readied>STUCK){to('saet');m.stuck=true;}
      else if(m.phase==='klar'&&up>.07&&off<CLOSE)to('drejer');
      else{
        // The helm eased and no longer turning up: she did not go about.
        m.eased=helm<HELM/2&&up<.07?m.eased+dt:0;
        if(m.eased>.6)to('saet');
      }
    }else{
      // Fallen back onto the old tack.
      if(tack&&tack!==m.side){to('saet');m.side=tack;}
      else if(t-m.slipped>=HAUL)to('saet');
      else if(m.phase==='slip'&&t-m.slipped>=SLIP)to('hal');
    }
    // The helm is down and the sheet still holds: the crew makes ready.
    m.ready=sail&&(m.phase==='klar'||m.phase==='drejer');
    return m;
  }

  global.TackPhase={read,HELM,HOLD,READY,NEAR,CLOSE,SLIP,HAUL,STUCK};
  if(typeof module!=='undefined'&&module.exports)module.exports=global.TackPhase;
})(globalThis);
