/* The middle of the dock: the sheet and the helm. trim-guide.js finds where the
   sail pulls best. Five ways to show and steer it are on trial with ?skoede=1
   to 5, and one will stay. The keys, the sheet's range and the orders are the
   same as before; only what the player sees and touches is new. */
(function(global){
  'use strict';
  const FACES=['boat','lever','gauge','follow','dial'],DEG=180/Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const slot=id=>`<i data-slot="${id}"></i>`;
  const boat=ring=>`<svg class="sf-boat" viewBox="-62 -62 124 124" aria-hidden="true">
    ${ring?'<circle r="58" class="sf-ring"/><path class="sf-port" d="M0-58A58 58 0 0 0 0 58"/><path class="sf-star" d="M0-58A58 58 0 0 1 0 58"/>':''}
    <g class="sf-windarm"><path class="sf-wind" d="M0-40l-8-17h16z"/></g>
    <path class="sf-hull" d="M0-44C13-26 16-8 15 14L11 38H-11L-15 14C-16-8-13-26 0-44Z"/>
    <g transform="translate(0-12)"><path class="sf-good"/><path class="sf-boom" d="M0 0V46"/><circle r="3" class="sf-mast"/></g>
    <g transform="translate(0 38)"><path class="sf-rudder" d="M0 0V15"/></g></svg>`;
  const lever=`<div class="sf-lever">${slot('haulKey')}<div class="sf-track"><i class="sf-zone"></i><i class="sf-thumb"></i></div>${slot('easeKey')}</div>`;
  const helm=`<div class="sf-helm">${slot('steerLeftKey')}<div class="sf-rud"><i></i></div>${slot('steerRightKey')}</div><span class="sf-small">${slot('helmIntent')}</span>`;
  const word='<b class="sf-word" role="status"></b>';
  const LEVELS=['Slip','Løs','Rigtigt','Stram','Helt ind'];
  const HTML={
    boat:`<div class="sf-side">${boat(false)}</div><div class="sf-col">${word}<div class="sf-keys">${slot('haulKey')}${slot('steerLeftKey')}${slot('easeKey')}${slot('steerRightKey')}</div><span class="sf-small">Træk i bommen</span></div>`,
    lever:`${lever}<div class="sf-col">${word}<span class="sf-small sf-percent"></span>${helm}</div>`,
    gauge:`<div class="sf-gauge">${slot('easeKey')}<svg viewBox="-100 -92 200 100" aria-hidden="true"><path class="sf-loose" d="M-78.8-13.9A80 80 0 0 1-34.7-72.1"/><path class="sf-best" d="M-27.4-75.2A80 80 0 0 1 27.4-75.2"/><path class="sf-tight" d="M34.7-72.1A80 80 0 0 1 78.8-13.9"/><path class="sf-needle" d="M-4.5-46 0-86 4.5-46z"/><text class="sf-pull" y="0">–</text></svg>${slot('haulKey')}</div><div class="sf-line">${word}</div>${helm}`,
    follow:`<div class="sf-levels" role="group" aria-label="Hvor stramt sejlet skal stå">${LEVELS.map((n,i)=>`<button type="button" data-level="${i}" aria-pressed="false">${n}</button>`).join('')}</div><div class="sf-line"><span class="sf-small">Besætningen holder det, når du drejer</span></div>${helm}`,
    dial:`${lever}<div class="sf-side">${boat(true)}</div><div class="sf-col">${word}<div class="sf-pair">${slot('steerLeftKey')}${slot('steerRightKey')}</div><span class="sf-small">${slot('helmIntent')}</span></div>`
  };
  class SheetFace{
    constructor(P,face,setText){
      this.guide=new global.TackTrimGuide.Guide(P);this.P=P;this.face=face;this.setText=setText;this.level=2;this.was=0;
      const card=this.card=document.querySelector('#sailingDock .trim-card'),root=this.root=document.createElement('div');
      card.dataset.face=face;root.className='sf';root.dataset.kind=face;root.innerHTML=HTML[face];
      // The keys are the dock's own. Under engine they go back to their old seats.
      this.keys=[...root.querySelectorAll('[data-slot]')].map(hole=>{const node=document.getElementById(hole.dataset.slot),old=document.createComment(''),seat=document.createComment('');node.before(old);hole.replaceWith(seat);return {node,old,seat};});this.sit(true);
      card.querySelector('.card-heading').after(root);
      const $=s=>root.querySelector(s);
      this.word=$('.sf-word');this.track=$('.sf-track');this.zone=$('.sf-zone');this.thumb=$('.sf-thumb');this.percent=$('.sf-percent');
      this.svg=$('.sf-boat');this.boom=$('.sf-boom');this.sector=$('.sf-good');this.wind=$('.sf-windarm');this.rudder=$('.sf-rudder');this.rud=$('.sf-rud i');
      this.gauge=$('.sf-gauge svg');this.needle=$('.sf-needle');this.pull=$('.sf-pull');this.levels=[...root.querySelectorAll('[data-level]')];
      if(this.track)this.drag(this.track,event=>{const r=this.track.getBoundingClientRect();return 1-(event.clientY-r.top)/r.height;});
      if(this.svg)this.drag(this.svg,event=>this.boomTrim(event));
      if(this.gauge)this.drag(this.gauge,event=>{const r=this.gauge.getBoundingClientRect();return this.unwind(Math.atan2(event.clientX-r.left-r.width/2,r.top+r.height*.92-event.clientY)*DEG);});
      for(const b of this.levels)b.onclick=()=>{this.level=+b.dataset.level;document.getElementById('sea').focus({preventScroll:true});};
    }
    sit(here){if(this.here!==here){this.here=here;for(const {node,old,seat} of this.keys)(here?seat:old).after(node);}}
    drag(node,read){
      let on=false;const move=event=>{if(on)this.set(read(event));};
      node.addEventListener('pointerdown',event=>{on=true;node.setPointerCapture(event.pointerId);event.preventDefault();move(event);});
      node.addEventListener('pointermove',move);for(const type of ['pointerup','pointercancel'])node.addEventListener(type,()=>{on=false;});
    }
    set(trim){const input=document.getElementById('sheetControl');if(input.disabled)return;input.value=clamp(trim,0,1)*100;input.dispatchEvent(new Event('input',{bubbles:true}));}
    // How far the boom may go at a trim, in degrees, and the trim for an angle.
    place(trim){const {P}=this,c=P.configFor(this.state);return this.line==='extra'?80*(1-trim):P.boomLimit(P.sheetFromTrim(trim,c),c)*DEG;}
    boomTrim(event){
      const r=this.svg.getBoundingClientRect(),x=(event.clientX-r.left)/r.width*124-62,y=(event.clientY-r.top)/r.height*124-50,angle=Math.atan2(Math.abs(x),y)*DEG;
      let low=0,high=1;for(let i=0;i<12;i++){const mid=(low+high)/2;if(this.place(mid)>angle)low=mid;else high=mid;}
      return (low+high)/2;
    }
    // On the gauge the good place stands still, and the needle moves.
    turn(t){const {from,to}=this.range;return t<from?-80+60*(t/Math.max(from,.01)):t>to?20+60*(t-to)/Math.max(1-to,.01):-20+40*(t-from)/Math.max(to-from,.01);}
    unwind(a){const r=this.range;if(!r)return .5;a=clamp(a,-80,80);return a<-20?(a+80)/60*r.from:a>20?r.to+(a-20)/60*(1-r.to):r.from+(a+20)/40*(r.to-r.from);}
    // True when the arrows choose a level and must not run the sheet themselves.
    take(push){
      if(this.face!=='follow')return false;
      if(push&&push!==this.was)this.level=clamp(this.level+push,0,LEVELS.length-1);
      this.was=push;return true;
    }
    follow(range){
      const now=performance.now();if(!range||now-(this.at||0)<200)return;this.at=now;
      const goal=[0,Math.max(0,range.from-.14),(range.from+range.to)/2,Math.min(1,range.to+.12),1][this.level];
      if(Math.abs(goal-this.trim)>.012)this.set(goal);
    }
    update(state,env,line,trim,able){
      this.sit(!document.body.classList.contains('lever-mode'));this.state=state;this.line=line;this.trim=trim;
      const range=this.range=able?this.guide.step(state,env,line):null,say=range?this.guide.advice(trim):null,{root,setText}=this;
      if(this.said!==say){this.said=say;root.dataset.trim=say==null?'':say>0?'haul':say<0?'ease':'good';}
      if(this.word)setText(this.word,say==null?'Fald af, så sejlet fylder':say>0?'Hal ind':say<0?'Slæk':'Rigtigt');
      const put=(node,name,value)=>{if(node&&node[name]!==value){node[name]=value;node.style.setProperty('--'+name,value);}},spin=(node,angle)=>put(node,'turn',angle.toFixed(0)+'deg');
      put(this.thumb,'at',trim.toFixed(3));if(this.percent)setText(this.percent,'Skøde '+Math.round(trim*100)+' %');
      if(this.zone){this.zone.hidden=!range;if(range){put(this.zone,'from',range.from.toFixed(3));put(this.zone,'wide',(range.to-range.from).toFixed(3));}}
      const c=this.P.configFor(state),helm=clamp(state.rudder/(c.rudderMax||.6),-1,1);
      put(this.rud,'at',(.5+helm*.47).toFixed(3));if(this.svg)this.draw(state,range,helm);
      if(this.gauge){if(range)spin(this.needle,this.turn(trim));setText(this.pull,range?Math.round(100*this.guide.pull(trim))+' %':'–');}
      if(this.levels.length){for(const b of this.levels){const on=+b.dataset.level===this.level;if(b.on!==on)b.setAttribute('aria-pressed',String(b.on=on));}if(able)this.follow(range);}
    }
    // Seen from above, the bow up. The boom swings to the side away from the wind.
    draw(state,range,helm){
      const awa=state.wind?.awa||0,side=Math.sign(state.boom)||-(Math.sign(awa)||1),spin=(node,angle)=>{const v='rotate('+angle.toFixed(0)+')';if(node.turned!==v)node.setAttribute('transform',node.turned=v);};
      spin(this.boom,-Math.abs(state.boom)*side*DEG);spin(this.wind,awa*DEG);spin(this.rudder,-helm*38);
      if(!range){if(this.path){this.path='';this.sector.removeAttribute('d');}return;}
      const free=Math.abs(awa)*DEG,spot=trim=>Math.min(this.place(trim)+4,free),lo=Math.max(0,spot(range.to)-2),hi=Math.max(lo+7,spot(range.from)+2);
      const point=x=>{const t=-x*side/DEG;return (-Math.sin(t)*50).toFixed(1)+' '+(Math.cos(t)*50).toFixed(1);},path='M0 0L'+point(lo)+'A50 50 0 0 '+(side>0?0:1)+' '+point(hi)+'Z';
      if(this.path!==path)this.sector.setAttribute('d',this.path=path);
    }
  }
  SheetFace.FACES=FACES;global.TackSheetFace=SheetFace;
})(globalThis);
