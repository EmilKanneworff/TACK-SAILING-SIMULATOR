/* What the helm, the course and the wind say about a tack, told in one place.
   It only reads the boat's state and never steers her. The memory is the
   caller's own, so the drawing of each boat has her own tack. */
(function (global) {
  'use strict';
  // HELM: rudder towards the wind that means "ready about". NEAR: only from
  // courses this close to the wind. CLOSE: the bow is on its way through it.
  // SLIP and HAUL: seconds after the wind has crossed the bow.
  const HELM=.2,NEAR=1.4,CLOSE=.66,SLIP=1.2,HAUL=4.6,ASIDE=.05;

  // phase: saet (settled), klar, drejer, slip, hal. `at` is when it began.
  function read(memory,s){
    const m=memory,t=s.time??0;
    if(m.time===t)return m;
    if(m.time===undefined||t<m.time||t-m.time>2)Object.assign(m,{lee:Math.sign(s.boom||0)||1,crossed:-99,came:-99,phase:'saet',at:t,side:0,slipped:-99,eased:0,time:t});
    const dt=t-m.time;m.time=t;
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

    const to=phase=>{m.phase=phase;m.at=t;m.eased=0;};
    const tack=Math.abs(awa)>ASIDE?Math.sign(awa):0,helm=(s.rudder||0)*Math.sign(twa);
    if(s.capsized||s.ashore){to('saet');m.side=tack;return m;}
    // The wind has crossed the bow: the old sheet is let go.
    const across=tack&&m.side&&tack!==m.side&&off<NEAR;
    if(m.phase==='saet'){
      if(across){to('slip');m.slipped=t;m.side=tack;}
      else{
        if(tack)m.side=tack;
        if(m.side&&off<NEAR&&helm>HELM&&Math.hypot(s.vx||0,s.vy||0)>.5)to('klar');
      }
    }else if(m.phase==='klar'||m.phase==='drejer'){
      if(across){to('slip');m.slipped=t;m.side=tack;}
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
    return m;
  }

  global.TackPhase={read,HELM,NEAR,CLOSE,SLIP,HAUL};
  if(typeof module!=='undefined'&&module.exports)module.exports=global.TackPhase;
})(globalThis);
