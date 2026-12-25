/* The trim of outboard engines and jets: in towards the hull, or out from it.
   Shift with the lever keys, the two buttons, and a drag on the picture all ask
   for the same thing. Left alone, the trim looks after itself. */
(function(global){
  'use strict';
  const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  // Degrees: the trim range, where it is best for speed, and where air comes in.
  const IN=-6,OUT=14,GOOD=[3,8],AIR=9.5;
  // The range is drawn twice as wide as it is, so a few degrees show.
  const shown=deg=>deg<=OUT?2*deg:2*OUT+(deg-OUT)*.7;
  const spot=(x,y,deg,r)=>(x-r*Math.sin(deg*DEG)).toFixed(1)+' '+(y+r*Math.cos(deg*DEG)).toFixed(1);
  const arc=(x,y,a,b,r)=>'M'+spot(x,y,a,r)+'A'+r+' '+r+' 0 0 '+(b>a?1:0)+' '+spot(x,y,b,r);
  const share=deg=>100*(clamp(deg,IN,OUT)-IN)/(OUT-IN);
  const text=deg=>{const d=Math.round(deg);return (d>0?'+':d<0?'−':'')+Math.abs(d)+'°';};
  const FACES={
    skyder:{html:'<span class="trim-slide"><i class="good" style="left:'+share(GOOD[0])+'%;right:'+(100-share(GOOD[1]))+'%"></i><b></b></span>',
      show(root,deg){root.querySelector('b').style.left=share(deg)+'%';},
      read(e,box){return IN+(OUT-IN)*(e.clientX-box.left)/box.width;}},
    motor:{html:`<svg class="trim-engine" viewBox="0 -8 150 68"><path class="sea" d="M0 27H150V62H0Z"/><path class="hull" d="M92 8H150V34L97 39Z"/>
      <path class="range" d="${arc(86,12,shown(IN),shown(OUT),43)}"/><path class="good" d="${arc(86,12,shown(GOOD[0]),shown(GOOD[1]),43)}"/>
      <g><path d="M69 4Q70-1 78-1H87Q91 0 91 4L90 14H72Z"/><path d="M78 14H88L86 35H80ZM71 35H89L91 38Q90 42 86 42H71ZM80 42H86L83 49Z"/><path d="M68 32H71V45H68Z"/></g></svg>`,
      show(root,deg){root.querySelector('g').setAttribute('transform','rotate('+shown(deg).toFixed(1)+' 86 12)');},
      read(e,box){const x=(e.clientX-box.left)/box.width*150-86,y=(e.clientY-box.top)/box.height*68-20;return Math.atan2(-x,Math.max(6,y))/DEG/2;}},
    ur:{html:`<svg class="trim-dial" viewBox="0 0 150 62"><path class="range" d="${arc(75,-52,38,-38,100)}"/><path class="good" d="${arc(75,-52,38-76*share(GOOD[0])/100,38-76*share(GOOD[1])/100,100)}"/>
      <g><path d="M73.4-30H76.6L75.8 44H74.2Z"/></g><text x="12" y="58">IND</text><text x="138" y="58" text-anchor="end">UD</text></svg>`,
      show(root,deg){root.querySelector('g').setAttribute('transform','rotate('+(38-76*share(deg)/100).toFixed(1)+' 75 -52)');},
      read(e,box){return IN+(OUT-IN)*clamp((e.clientX-box.left)/box.width*1.25-.125,0,1);}},
    vippe:{html:'<span class="trim-lamps">'+Array.from({length:11},(_,i)=>{const d=IN+i*2;return '<i class="'+(d>=GOOD[0]-.5&&d<=GOOD[1]+.5?'good':'')+'"></i>';}).join('')+'</span>',
      show(root,deg){const at=Math.round((clamp(deg,IN,OUT)-IN)/2);root.querySelectorAll('i').forEach((e,i)=>e.classList.toggle('on',i===at));},
      read(e,box){return IN+(OUT-IN)*(e.clientX-box.left)/box.width;}}
  };
  class Trim{
    constructor(root,wake){
      this.auto=true;this.wish=null;this.button=0;this.shift=false;this.drawn=null;
      const name=new URLSearchParams(location.search).get('trim');this.face=FACES[name]||FACES.motor;
      const box=this.box=document.createElement('div');box.className='bridge-lever trim-control';box.setAttribute('role','group');box.setAttribute('aria-label','Motorernes trim');
      box.innerHTML=`<span class="dock-label" title="Hold Shift nede, og tryk pil op eller pil ned">Trim <span class="keycap">⇧ ↑</span> <span class="keycap">⇧ ↓</span></span><b></b>
<div class="lever-row">
  <button type="button" class="keycap" data-way="-1" aria-label="Trim motorerne ind mod båden. Hold nede" title="Trim ind. Stævnen kommer ned. Til start og skarpe sving">Ind</button>
  <span class="trim-face" title="Træk her for at trimme. Grønt er bedst til fart">${this.face.html}</span>
  <button type="button" class="keycap" data-way="1" aria-label="Trim motorerne ud. Hold nede" title="Trim ud. Stævnen løfter sig, og farten stiger. Bliv ved med at holde for at vippe motorerne helt op">Ud</button>
  <button type="button" class="keycap lever-stop" data-auto aria-pressed="true" title="Motorerne finder selv den bedste vinkel (O)">Auto</button>
</div>`;
      root.append(box);this.output=box.querySelector('b');this.picture=box.querySelector('.trim-face');this.autoButton=box.querySelector('[data-auto]');this.autoButton.onclick=()=>this.toggle();
      Trim.now=this;this.wake=wake;for(const b of box.querySelectorAll('[data-way]'))Trim.hold(b,+b.dataset.way);
      const drag=e=>{this.wish=clamp(this.face.read(e,this.picture.firstElementChild.getBoundingClientRect()),IN,OUT);this.auto=false;};
      this.picture.onpointerdown=e=>{this.picture.setPointerCapture?.(e.pointerId);this.dragging=true;wake();drag(e);};
      this.picture.onpointermove=e=>{if(this.dragging)drag(e);};
      this.picture.onpointerup=this.picture.onpointercancel=()=>{this.dragging=false;};
    }
    // Makes a button trim one way for as long as it is held.
    static hold(b,way){
      const own=()=>Trim.now,release=()=>{if(own().button===way)own().button=0;};
      b.onpointerdown=e=>{b.setPointerCapture?.(e.pointerId);own().button=way;own().wake();};b.onpointerup=b.onpointercancel=b.onlostpointercapture=b.onblur=release;
      b.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();own().button=way;}};b.onkeyup=release;
    }
    reset(){this.auto=true;this.wish=null;this.release();}
    release(){this.button=0;this.shift=false;this.taken=false;this.dragging=false;}
    toggle(){this.auto=!this.auto;this.wish=null;}
    // The lever keys belong to the trim while Shift is down, and until they are
    // let go again, so the throttle does not run off with them.
    takes(push){if(!push)this.taken=false;else if(this.shift)this.taken=true;return !!this.taken;}
    order(push,m){
      const deg=(m?.trim||0)/DEG;push=push||this.button;
      if(push){this.auto=false;this.wish=null;return push;}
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
