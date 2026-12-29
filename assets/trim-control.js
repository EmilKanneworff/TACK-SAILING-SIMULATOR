/* The trim of outboard engines and jets: in towards the hull, or out from it.
   Shift with the lever keys, the two buttons, and a drag on the picture all ask
   for the same thing. U runs it all the way up or down by itself, J down.
   Left alone, the trim looks after itself. */
(function(global){
  'use strict';
  const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  // Degrees: the trim range, where it is best for speed, and where air comes in.
  const RANGE={in:-6,out:14,good:[3,8],air:9.5};let IN,OUT,GOOD,AIR;
  // The range is drawn twice as wide as it is, so a few degrees show.
  const shown=deg=>deg<=OUT?2*deg:2*OUT+(deg-OUT)*.7;
  const spot=(x,y,deg,r)=>(x-r*Math.sin(deg*DEG)).toFixed(1)+' '+(y+r*Math.cos(deg*DEG)).toFixed(1);
  const arc=(x,y,a,b,r)=>'M'+spot(x,y,a,r)+'A'+r+' '+r+' 0 0 '+(b>a?1:0)+' '+spot(x,y,b,r);
  const tail=(a,b,R=52)=>{const p=d=>(102-R*Math.cos(2.4*d*DEG)).toFixed(1)+' '+(22-R*Math.sin(2.4*d*DEG)).toFixed(1);return 'M'+p(a)+'A'+R+' '+R+' 0 0 1 '+p(b);};
  const share=deg=>100*(clamp(deg,IN,OUT)-IN)/(OUT-IN);
  const text=deg=>{const d=Math.round(deg);return (d>0?'+':d<0?'−':'')+Math.abs(d)+'°';};
  const FACES={
    // The nozzle of a pump, with the jet it throws.
    dyse:{html:()=>`<svg class="trim-engine" viewBox="0 -8 150 68" preserveAspectRatio="xMaxYMid"><path class="sea" d="M0 31H150V62H0Z"/><path class="hull" d="M100 2H150V44L103 40Z"/>
      <path class="range" d="${tail(IN,OUT)}"/><path class="good" d="${tail(GOOD[0],GOOD[1])}"/>
      <g><path class="jet" d="M84 18 44 11V33L84 26Z"/><path d="M104 13 84 16V28L104 31Z"/></g></svg>`,
      show(root,deg){root.querySelector('g').setAttribute('transform','rotate('+(2.4*deg).toFixed(1)+' 102 22)');},
      read(e,box){const k=Math.min(box.width/150,box.height/68),x=48-(box.right-e.clientX)/k,y=(e.clientY-box.top-(box.height-68*k)/2)/k-30;return Math.atan2(-y,Math.max(6,-x))/DEG/2.4;}},
    skyder:{html:()=>'<span class="trim-slide"><i class="good" style="left:'+share(GOOD[0])+'%;right:'+(100-share(GOOD[1]))+'%"></i><b></b></span>',
      show(root,deg){root.querySelector('b').style.left=share(deg)+'%';},
      read(e,box){return IN+(OUT-IN)*(e.clientX-box.left)/box.width;}},
    motor:{html:()=>`<svg class="trim-engine" viewBox="0 -8 150 68" preserveAspectRatio="xMaxYMid"><path class="sea" d="M0 27H150V62H0Z"/><path class="hull" d="M92 8H150V34L97 39Z"/>
      <path class="range" d="${arc(86,12,shown(IN),shown(OUT),43)}"/><path class="good" d="${arc(86,12,shown(GOOD[0]),shown(GOOD[1]),43)}"/>
      <g><path d="M69 4Q70-1 78-1H87Q91 0 91 4L90 14H72Z"/><path d="M78 14H88L86 35H80ZM71 35H89L91 38Q90 42 86 42H71ZM80 42H86L83 49Z"/><path d="M68 32H71V45H68Z"/></g></svg>`,
      show(root,deg){root.querySelector('g').setAttribute('transform','rotate('+shown(deg).toFixed(1)+' 86 12)');},
      read(e,box){const k=Math.min(box.width/150,box.height/68),x=64-(box.right-e.clientX)/k,y=(e.clientY-box.top-(box.height-68*k)/2)/k-20;return Math.atan2(-x,Math.max(6,y))/DEG/2;}},
    ur:{html:()=>`<svg class="trim-dial" viewBox="0 0 150 62"><path class="range" d="${arc(75,-52,38,-38,100)}"/><path class="good" d="${arc(75,-52,38-76*share(GOOD[0])/100,38-76*share(GOOD[1])/100,100)}"/>
      <g><path d="M73.4-30H76.6L75.8 44H74.2Z"/></g><text x="12" y="58">NED</text><text x="138" y="58" text-anchor="end">OP</text></svg>`,
      show(root,deg){root.querySelector('g').setAttribute('transform','rotate('+(38-76*share(deg)/100).toFixed(1)+' 75 -52)');},
      read(e,box){return IN+(OUT-IN)*clamp((e.clientX-box.left)/box.width*1.25-.125,0,1);}},
    vippe:{html:()=>'<span class="trim-lamps">'+Array.from({length:11},(_,i)=>{const d=IN+i*2;return '<i class="'+(d>=GOOD[0]-.5&&d<=GOOD[1]+.5?'good':'')+'"></i>';}).join('')+'</span>',
      show(root,deg){const at=Math.round((clamp(deg,IN,OUT)-IN)/2);root.querySelectorAll('i').forEach((e,i)=>e.classList.toggle('on',i===at));},
      read(e,box){return IN+(OUT-IN)*(e.clientX-box.left)/box.width;}}
  };
  class Trim{
    constructor(root,wake){
      this.auto=true;this.wish=null;this.button=0;this.run=0;this.shift=false;this.drawn=null;
      const box=this.box=document.createElement('div');box.className='trim-control';box.setAttribute('role','group');box.setAttribute('aria-label','Motorernes trim');
      box.innerHTML=`<button type="button" class="keycap" data-way="-1" aria-label="Trim motorerne ned. Hold nede" title="Trim ned. Stævnen kommer ned. Til start og skarpe sving (− eller Shift og ↓). U vipper dem helt op og ned igen">Ned</button>
<span class="trim-face" title="Træk her for at trimme, eller hold Shift nede med ↑ og ↓. U er helt op eller helt ned. Grønt er bedst til fart"><small>Trim</small><b></b></span>
<button type="button" class="keycap" data-way="1" aria-label="Trim motorerne op. Hold nede" title="Trim op. Stævnen løfter sig, og farten stiger. U vipper motorerne helt op og ned igen (+ eller Shift og ↑)">Op</button>
<button type="button" class="keycap" data-auto aria-pressed="true" title="Motorerne finder selv den bedste vinkel (O)">Auto</button>`;
      root.append(box);this.output=box.querySelector('.trim-face > b');this.picture=box.querySelector('.trim-face');this.autoButton=box.querySelector('[data-auto]');this.autoButton.onclick=()=>this.toggle();
      Trim.now=this;this.wake=wake;for(const b of box.querySelectorAll('[data-way]'))Trim.hold(b,+b.dataset.way);
      const drag=e=>{this.wish=clamp(this.face.read(e,this.picture.firstElementChild.getBoundingClientRect()),IN,OUT);this.auto=false;};
      this.picture.onpointerdown=e=>{this.picture.setPointerCapture?.(e.pointerId);this.dragging=true;wake();drag(e);};
      this.picture.onpointermove=e=>{if(this.dragging)drag(e);};
      this.picture.onpointerup=this.picture.onpointercancel=()=>{this.dragging=false;};this.fit();
    }
    // The range, the picture and the words of the craft that has the helm.
    fit(craft={}){
      ({in:IN,out:OUT,good:GOOD,air:AIR}={...RANGE,...craft});this.tilts=craft.tilt>OUT;const jet=craft.kind==='jet',name=new URLSearchParams(location.search).get('trim');this.face=FACES[name]||(jet?FACES.dyse:FACES.motor);
      const old=this.picture.firstElementChild;if(old.localName!=='small')old.remove();this.picture.insertAdjacentHTML('afterbegin',this.face.html());this.drawn=null;
      const [lower,raise]=['-1','1'].map(way=>this.box.querySelector('[data-way="'+way+'"]')),say=(b,word,label,title)=>{b.textContent=word;b.setAttribute('aria-label',label+'. Hold nede');b.title=title;};
      this.box.setAttribute('aria-label',jet?'Vandstrålens trim':'Motorernes trim');
      if(jet){say(lower,'Ned','Trim dysen ned','Dysen peger ned. Stævnen bliver nede. Til sving og bølger (− eller Shift og ↓)');say(raise,'Op','Trim dysen op','Dysen peger op. Stævnen løfter sig, og farten stiger. For meget, og den hopper (+ eller Shift og ↑)');}
      else{say(lower,'Ned','Trim motorerne ned','Trim ned. Stævnen kommer ned. Til start og skarpe sving (− eller Shift og ↓). U vipper dem helt op og ned igen');say(raise,'Op','Trim motorerne op','Trim op. Stævnen løfter sig, og farten stiger. U vipper motorerne helt op og ned igen (+ eller Shift og ↑)');}
      this.autoButton.title=(jet?'Dysen':'Motorerne')+' finder selv den bedste vinkel (O)';
    }
    // Makes a button trim one way for as long as it is held.
    static hold(b,way){
      const own=()=>Trim.now,release=()=>{if(own().button===way)own().button=0;};
      b.onpointerdown=e=>{b.setPointerCapture?.(e.pointerId);own().button=way;own().wake();};b.onpointerup=b.onpointercancel=b.onlostpointercapture=b.onblur=release;
      b.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();own().button=way;}};b.onkeyup=release;
    }
    reset(){this.auto=true;this.wish=null;this.release();}
    release(){this.button=this.run=0;this.shift=false;this.taken=false;this.dragging=false;}
    toggle(){this.auto=!this.auto;this.wish=null;this.run=0;}
    // All the way with one press. The same key again stops it where it is.
    travel(way){if(!this.run&&way>0)this.was=this.auto;this.run=this.run===way?0:way;this.still=0;this.lastDeg=null;this.wake();}
    // U: all the way down when they are up, else all the way up. A press
    // while they run stops them.
    flip(m){const deg=(m?.trim||0)/DEG;this.travel(this.run||(deg>(this.tilts?OUT+.5:OUT-.5)?-1:1));}
    // The lever keys belong to the trim while Shift is down, and until they are
    // let go again, so the throttle does not run off with them.
    takes(push){if(!push)this.taken=false;else if(this.shift)this.taken=true;return !!this.taken;}
    // `limit` is where it must stop: with way on, the engines cannot leave the water.
    order(push,m,limit=OUT){
      const deg=(m?.trim||0)/DEG;push=push||this.button;
      if(push){this.auto=false;this.wish=null;this.run=0;return push;}
      if(this.run){
        this.auto=false;this.wish=null;
        // A boat whose engines stop short of the picture's bottom (the
        // Daycruiser goes down to -5°) ends the run down where they stand
        // still. On the way up they rest a moment at the end of the trim
        // before they tilt, so there it is not a sign.
        this.still=this.run<0&&Math.abs(deg-(this.lastDeg??NaN))<.002?(this.still||0)+1:0;this.lastDeg=deg;
        if((this.run>0?deg<limit-.05:deg>IN+.05)&&this.still<20)return this.run;
        this.still=0;this.lastDeg=null;
        // Down again, the automatic takes over if it had them before.
        if(this.run<0&&this.was)this.auto=true;if(this.run<0)this.was=false;this.run=0;return 0;
      }
      if(this.wish==null)return 0;
      const off=this.wish-deg;if(Math.abs(off)<.25){if(!this.dragging)this.wish=null;return 0;}
      return clamp(off/3,-1,1);
    }
    show(m,push){
      const deg=(m.trim||0)/DEG,key=text(deg)+this.auto+Math.sign(push||0);if(key===this.drawn)return;this.drawn=key;
      this.output.textContent=deg>OUT+.5?'Vippet op':text(deg);this.box.classList.toggle('over',deg>AIR&&deg<=OUT+.5);this.face.show(this.picture,deg);
      this.autoButton.setAttribute('aria-pressed',String(this.auto));for(const b of this.box.querySelectorAll('[data-way]'))b.classList.toggle('input-active',+b.dataset.way===Math.sign(push||0));
    }
  }
  global.TackTrim=Trim;Trim.text=text;Trim.DEG=DEG;
})(globalThis);
