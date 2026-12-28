/* The small chart can be dragged by its grip to any place on the screen and
   folded away to a small tab. Where it stands and whether it is folded are
   kept between visits. Nothing here runs per frame, only on events. */
(function(global){
  'use strict';
  const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
  // What a smaller or turned window must not push the chart onto.
  const KEEP_CLEAR='#sailingDock,#slimDock,#launchPanel,#touchHelm,.key-line,.away-gauge,#hud .tools button';
  const GAP=8;
  class MapPlace{
    constructor({card,grip,fold,kept,keep,folded,keepFolded,changed,done}){
      Object.assign(this,{card,grip,fold,keep,keepFolded,changed,done});
      this.anchor=kept||null;this.folded=folded===true;this.drag=null;
      grip.addEventListener('pointerdown',event=>this.start(event));
      grip.addEventListener('pointermove',event=>this.move(event));
      for(const type of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(type,event=>this.end(event));
      grip.addEventListener('keydown',event=>{
        const step={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[event.key];
        if(!step)return;
        event.preventDefault();event.stopPropagation();
        const box=card.getBoundingClientRect();
        this.put(box.left+step[0],box.top+step[1]);this.record();
      });
      fold.addEventListener('click',event=>{
        this.folded=!this.folded;this.keepFolded(this.folded);this.paint();this.place();this.changed();
        // A click leaves the keys with the boat; the keyboard keeps its place.
        if(event.detail)this.done();
      });
      global.addEventListener('resize',()=>this.place());
      if(global.ResizeObserver)new ResizeObserver(()=>this.place()).observe(card);
      this.paint();this.place();
    }
    get moved(){return !!this.anchor;}
    paint(){
      const {folded,fold,card}=this,label=folded?'Fold kortet ud':'Minimer kortet';
      card.classList.toggle('map-folded',folded);
      fold.textContent=folded?'Kort':'−';
      fold.setAttribute('aria-expanded',String(!folded));
      fold.setAttribute('aria-label',label);fold.title=label;
    }
    // Top left corner of the card, held inside the window.
    put(left,top){
      const {card}=this,box=card.getBoundingClientRect(),wide=document.documentElement.clientWidth,high=innerHeight;
      left=clamp(left,0,Math.max(0,wide-box.width));top=clamp(top,0,Math.max(0,high-box.height));
      const onLeft=this.anchor?this.anchor.left:false;
      card.classList.toggle('map-left',onLeft);
      // Held by the nearer side, so the size handle keeps that side still.
      Object.assign(card.style,{left:onLeft?left+'px':'auto',right:onLeft?'auto':wide-left-box.width+'px',top:top+'px',bottom:'auto'});
    }
    clear(){this.card.classList.remove('map-left');Object.assign(this.card.style,{left:'',right:'',top:'',bottom:''});}
    record(){
      const box=this.card.getBoundingClientRect(),wide=document.documentElement.clientWidth,high=innerHeight;
      const left=box.left+box.width/2<wide/2,low=box.top+box.height/2>high/2;
      this.anchor={left,low,x:Math.round(Math.max(0,left?box.left:wide-box.right)),y:Math.round(Math.max(0,low?high-box.bottom:box.top)),wide,high};
      this.keep(this.anchor);this.place();
    }
    place(){
      const {card,anchor}=this;
      // The big chart of a phone has its own place.
      if(card.classList.contains('chart-expanded'))return this.clear();
      if(!anchor||this.drag||card.querySelector('.map-resize.dragging'))return;
      const box=card.getBoundingClientRect(),wide=document.documentElement.clientWidth,high=innerHeight;
      if(!box.width)return;
      let left=anchor.left?anchor.x:wide-anchor.x-box.width,top=anchor.low?high-anchor.y-box.height:anchor.y;
      // In the window she was dragged in she stays exactly where she was put.
      if(anchor.wide!==wide||anchor.high!==high)[left,top]=this.clearOf(left,top,box.width,box.height,wide,high);
      this.put(left,top);
    }
    clearOf(left,top,width,height,wide,high){
      left=clamp(left,0,Math.max(0,wide-width));top=clamp(top,0,Math.max(0,high-height));
      const boxes=[...document.querySelectorAll(KEEP_CLEAR)].map(e=>e.getBoundingClientRect()).filter(b=>b.width&&b.height);
      const hit=(x,y)=>boxes.find(b=>x<b.right&&x+width>b.left&&y<b.bottom&&y+height>b.top);
      if(!hit(left,top))return [left,top];
      // The nearest free spot beside whatever is in the way.
      const xs=[left,0,wide-width,...boxes.flatMap(b=>[b.left-width-GAP,b.right+GAP])],
        ys=[top,0,...boxes.flatMap(b=>[b.top-height-GAP,b.bottom+GAP])];
      let best=null,far=Infinity;
      for(const x of xs)for(const y of ys){
        if(x<0||y<0||x>wide-width||y>high-height)continue;
        const d=(x-left)**2+(y-top)**2;
        if(d<far&&!hit(x,y)){best=[x,y];far=d;}
      }
      return best||[left,top];
    }
    start(event){
      if(this.drag||!event.isPrimary||event.button!==0)return;
      event.preventDefault();
      const box=this.card.getBoundingClientRect();
      this.drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:box.left,top:box.top,moved:false};
      this.grip.classList.add('dragging');
      this.grip.setPointerCapture(event.pointerId);
    }
    move(event){
      const {drag}=this;
      if(drag?.id!==event.pointerId)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;this.put(drag.left+dx,drag.top+dy);
    }
    end(event){
      if(this.drag?.id!==event.pointerId)return;
      const {moved}=this.drag;this.drag=null;
      this.grip.classList.remove('dragging');
      if(moved){this.record();this.changed();}
    }
  }
  global.TackMapPlace=MapPlace;
})(globalThis);
