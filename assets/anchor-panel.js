/* The anchor in words and in a picture. Everything here follows the stage that
   SailingGear.read gives, so the button, the messages and the drawing always
   say the same as the boat does.
   The picture is a true side view: metres are equally long both ways, and the
   line is the curve the physics works with. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  // Short for the button, whole for the sentence, and what kind of news it is.
  const STAGES={
    stowed:['Oppe','Ankeret er oppe','rest'],
    falling:['Falder','Ankeret falder mod bunden','work'],
    paying:['Line ud','Ankeret er på bunden. Linen løber ud','work'],
    slack:['Slæk line','Linen er slæk. Ankeret holder ikke endnu','work'],
    tightening:['Strammer','Linen strammer op','work'],
    digging:['Bider','Ankeret bider og graver sig ned','work'],
    holding:['Holder','Linen er stram, og ankeret holder','good'],
    dragging:['Drager','Ankeret drager hen over bunden','bad'],
    shortening:['Haler line','Linen hales kortere','work'],
    hauling:['Hales ind','Båden hales op til ankeret','work'],
    breaking:['Brækkes løs','Ankeret brækkes løs af bunden','work'],
    lifting:['På vej op','Ankeret er løs og på vej op','work']
  };
  const of=a=>STAGES[a?.stage]||STAGES.stowed;
  const word=a=>of(a)[0],sentence=a=>of(a)[1],tone=a=>of(a)[2];

  // One press at a time: let go, stop, haul in. `order` is what has been asked
  // of the boat, `a` is what she is doing about it.
  function next(a,order){
    if(order?.anchor){
      const long=order.rode??a.wanted;
      return a.stage==='stowed'||(long||Infinity)-a.rode>.6?'stop':'haul';
    }
    // Stop while she is being pulled up to it, but not once it is off the bottom.
    return a.stage==='hauling'||a.stage==='breaking'?'stop':'slip';
  }
  const LABEL={slip:'Slip anker',stop:'Stop',haul:'Hal ind'};
  // Gives the order for that press. `panel` is the gear panel.
  function press(c,panel){
    const a=c.g.anchor,step=next(a,c.command);
    // No length asked for: the boat lets out five times the depth and stops.
    if(step==='slip'){panel.order('rode',null);panel.order('anchor',true);panel.order('pilot',null);}
    else if(step==='stop'){panel.order('rode',Math.max(1,a.rode));panel.order('anchor',true);}
    else{panel.order('rode',null);panel.order('anchor',null);}
    return step;
  }
  // What stands beside the button: metres out, depth and scope.
  const comma=x=>x.toFixed(1).replace('.',',');
  function figures(a){
    const out=a.stage!=='stowed';
    return {rode:out?Math.round(a.rode)+' m':'–',depth:Math.max(0,a.depth).toFixed(a.depth<9.95?1:0).replace('.',',')+' m',scope:out&&a.scope?comma(a.scope)+' ×':'–',
      grade:!out||!a.scope?'':a.scope<3?'short':a.scope<4.95?'near':'good'};
  }
  const GRADE={short:'For lidt line',near:'Lidt mere line',good:'Godt med line','':''};
  // Which of the two looks is tried out: ?anker=a is the card, ?anker=b the strip.
  const look=new URLSearchParams(global.location?.search||'').get('anker')==='b'?'b':'a';

  // Look B: one strip just above the bar, with the button on it.
  class Strip{
    constructor(act){
      const make=(tag,name,text)=>{const e=document.createElement(tag);if(name)e.className=name;if(text)e.textContent=text;return e;};
      const root=this.root=make('div','anchor-strip');root.hidden=true;root.setAttribute('role','group');root.setAttribute('aria-label','Anker');
      const cell=label=>{const b=make('b');const span=make('span');span.append(make('small','',label),b);root.append(span);return b;};
      this.rode=cell('Line ude');this.depth=cell('Dybde');this.scope=cell('Forhold');
      this.say=make('span','anchor-say');root.append(this.say);
      this.button=make('button','anchor-go');this.button.type='button';this.button.onclick=act;root.append(this.button);
      (document.getElementById('hud')||document.body).append(root);
    }
    update(a,order){
      const shown=a.stage!=='stowed'||!!order.anchor;
      if(this.root.hidden===shown)this.root.hidden=!shown;
      if(!shown)return;
      const f=figures(a),set=(e,t)=>{if(e.textContent!==t)e.textContent=t;},step=next(a,order);
      set(this.rode,f.rode);set(this.depth,f.depth);set(this.scope,f.scope);this.scope.parentNode.dataset.grade=f.grade;
      set(this.say,word(a));this.say.dataset.tone=tone(a);
      set(this.button,LABEL[step]);this.button.dataset.step=step;
      // Over the dials, wherever they stand on this screen.
      // With the dock narrow the slim one stands in its place.
      const bar=['#sailingDock','.slim-dock'].map(q=>document.querySelector(q)?.getBoundingClientRect()).find(r=>r&&r.height);
      const low=(bar?Math.max(8,innerHeight-bar.top+8):76)+'px';if(this.root.style.bottom!==low)this.root.style.bottom=low;
    }
    remove(){this.root.remove();}
  }

  // What to do about it, under the picture.
  function advice(a,engine){
    if(a.stage==='slack')return engine?'Båden driver bagud, til linen strammer. Bak lidt, så går det hurtigere.':'Båden driver bagud, til linen strammer.';
    if(a.stage==='paying')return a.scope<4.95?'Linen stopper selv ved 5 gange dybden.':'Der er line nok.';
    if(a.stage==='dragging')return 'Slip mere line, så trækket bliver fladere.';
    if(a.stage==='digging')return 'Det glider lidt, mens det graver sig ned.';
    if(a.stage==='holding')return a.capacity>0?'Bruger '+Math.min(999,Math.round(100*a.load/a.capacity))+' % af holdekraften i '+(a.bottomName||'bunden')+'.':'';
    return '';
  }

  // Short messages when something happens, each of them once for every throw.
  class Watch{
    constructor(say){this.say=say;this.boat=null;this.stage=null;this.told=new Set();}
    update(a,boat,engine){
      const before=this.stage,now=a.stage||'stowed';
      if(boat!==this.boat){this.boat=boat;this.stage=now;this.told.clear();return;}
      if(before===now)return;
      this.stage=now;
      const once=(name,text,seconds)=>{if(!this.told.has(name)){this.told.add(name);this.say(text,seconds);}};
      if(now==='falling'){this.told.clear();this.say('Ankeret falder.',3);}
      else if(now==='paying'&&before==='falling')this.say('Ankeret er på bunden. Linen stopper selv ved 5 gange dybden.',4);
      else if(now==='slack')once('slack','Linen er ude, men slæk. '+(engine?'Bak lidt, så strammer den.':'Den strammer, når båden driver bagud.'),4);
      else if(now==='digging')once('digging','Linen strammer. Ankeret bider.',3);
      else if(now==='holding'){if(this.told.has('dragging')){this.told.delete('dragging');this.say('Ankeret holder igen.',4);}else once('holding','Linen er stram. Ankeret holder.',4);}
      else if(now==='dragging')once('dragging','Ankeret drager! Slip mere line.',5);
      else if(now==='hauling'&&before!=='breaking'){this.told.delete('loose');this.say('Båden hales op til ankeret.',3);}
      else if(now==='lifting')once('loose','Ankeret er løs af bunden.',3);
      else if(now==='stowed'&&before==='lifting')this.say('Ankeret er oppe.',3);
    }
  }

  // ---- The picture ---------------------------------------------------------
  const W=300,H=118,SEA=40,LEFT=62,BED={sand:'#b39a6b',mud:'#6e6555',weed:'#5f7a4c',stone:'#808a8c'};
  const NS='http://www.w3.org/2000/svg';
  const shape=(parent,tag,attributes)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);parent.append(e);return e;};
  const set=(e,name,value)=>{if(e.getAttribute(name)!==value)e.setAttribute(name,value);};
  // Hulls one unit long with the bow at the left and the waterline at zero.
  const HULL=[[0,-.11],[1,-.09],[.97,.045],[.22,.06]],FERRY=[[0,-.17],[.1,-.11],[1,-.1],[.98,.09],[.08,.09]];
  const n1=x=>x.toFixed(1),path=(points,size)=>'M'+points.map(([x,y])=>n1(x*size)+' '+n1(y*size)).join('L');
  class Picture{
    constructor(){
      const svg=this.root=document.createElementNS(NS,'svg');
      for(const [k,v] of Object.entries({viewBox:'0 0 '+W+' '+H,class:'anchor-picture','aria-hidden':'true'}))svg.setAttribute(k,v);
      shape(svg,'rect',{class:'sea',x:0,y:SEA,width:W,height:H-SEA});
      this.furrow=shape(svg,'path',{class:'furrow'});
      this.line=shape(svg,'path',{class:'rode'});
      this.anchor=shape(svg,'path',{class:'anchor',d:'M0-15V0M-4-12H4M-7-6C-5.5 1.8 5.5 1.8 7-6M-7-6l-1.2 3M-7-6l3 .8M7-6l1.2 3M7-6l-3 .8'});
      this.bed=shape(svg,'path',{class:'bed'});
      shape(svg,'path',{class:'surface',d:'M0 '+SEA+'q5-2.4 10 0'+'t10 0'.repeat(W/10-1)});
      this.boat=shape(svg,'g',{class:'boat'});this.mast=shape(this.boat,'path',{class:'mast'});this.hull=shape(this.boat,'path',{class:'hull'});
      this.rule=shape(svg,'path',{class:'rule'});
      this.depth=shape(svg,'text',{class:'measure',x:15});this.length=shape(svg,'text',{class:'measure line-length','text-anchor':'middle'});
      this.scale=0;this.sounded=-1;this.bottom=[];
    }
    update(a,s,model){
      const world=global.SailingWorld,out=a.stage!=='stowed',points=a.line||[],top=points.at(-1),end=points[0];
      const bow=top||global.SailPhysics.bodyPoint(s,global.SailingGear.bowPoint(model)),at=end||bow;
      const X=Math.hypot(bow.x-at.x,bow.y-at.y),depth=Math.max(.5,a.depth),long=Math.max(a.wanted||0,a.rode,depth*5,X);
      // The boat lies downwind of her anchor. Before the line has run out the
      // way she points tells where that will be.
      const nx=X>1?(bow.x-at.x)/X:-Math.cos(s.theta),ny=X>1?(bow.y-at.y)/X:-Math.sin(s.theta);
      const fit=Math.min((W-LEFT-14)/(long+model.length*1.05),(H-SEA-16)/depth);
      this.scale=!this.scale||Math.abs(this.scale-fit)<.004*fit?fit:this.scale+(fit-this.scale)*.12;
      const k=this.scale,px=d=>(LEFT+d*k).toFixed(1),py=h=>(SEA-h*k).toFixed(1),hull=Math.max(24,model.length*k);
      // The real bottom along the line, sounded twice a second.
      if(Math.abs(s.time-this.sounded)>.5||!this.bottom.length||this.k!==k){
        this.sounded=s.time;this.k=k;this.bottom.length=0;
        for(let i=0;i<=12;i++){const x=i/12*W,d=(x-LEFT)/k,h=world?world.heightAt(at.x+nx*d,at.y+ny*d):-depth;this.bottom.push(x.toFixed(1)+' '+clamp(SEA-h*k,SEA-6,H-4).toFixed(1));}
      }
      set(this.bed,'d','M'+this.bottom.join('L')+'V'+H+'H0Z');set(this.bed,'fill',BED[a.bottom]||BED.sand);
      set(this.root,'data-tone',tone(a));set(this.root,'data-stage',a.stage);
      const ax=LEFT,ay=out?SEA-end.height*k:SEA-hull*.13;
      const lying=out&&a.phase==='down'||a.stage==='hauling'||a.stage==='breaking';
      set(this.anchor,'transform','translate('+(out?ax:LEFT).toFixed(1)+' '+(ay+(lying?1+4*(a.set||0):out?0:6)).toFixed(1)+')'+(lying?' rotate('+(a.stage==='breaking'?25:62)+')':'')+(out?'':' scale(.6)'));
      this.line.style.display=out?'':'none';
      if(out)set(this.line,'d','M'+points.map(p=>px(Math.hypot(p.x-at.x,p.y-at.y)*(X?1:0))+' '+py(p.height)).join('L'));
      const ferry=model.kind==='motor',high=-Math.min(SEA-3,hull*1.15)/hull;
      set(this.boat,'transform','translate('+px(X)+' '+SEA+')');set(this.hull,'d',path(ferry&&!model.vee?FERRY:HULL,hull)+'Z');
      set(this.mast,'d',path(model.vee?[[.79,-.09],[.86,-.25],[.90,-.25],[.93,-.09]]:ferry?[[.60,-.1],[.60,-.36],[.82,-.36],[.82,-.1]]:[[.42,-.1],[.42,high]],hull));
      set(this.furrow,'d',a.dragging&&a.phase==='down'?'M'+(ax-26)+' '+(ay+3)+'q4-3 8 0t8 0 8 0':'');
      const floor=SEA+depth*k;set(this.rule,'d','M10 '+(SEA+3)+'V'+(floor-1).toFixed(1)+'m-2.5-3 2.5 3 2.5-3M7.5 '+(SEA+6)+'l2.5-3 2.5 3');
      const metres=x=>x.toFixed(x<9.95?1:0).replace('.',',')+' m';
      set(this.depth,'y',(clamp((SEA+floor)/2+3,SEA+11,H-6)).toFixed(1));if(this.depth.textContent!==metres(depth))this.depth.textContent=metres(depth);
      const said=out&&a.rode>1?Math.round(a.rode)+' m line':'';if(this.length.textContent!==said)this.length.textContent=said;
      set(this.length,'x',clamp(LEFT+X*k*.5,90,W-60).toFixed(1));set(this.length,'y',String(H-5));
    }
  }
  global.TackAnchor={STAGES,LABEL,GRADE,look,next,press,figures,Strip,word,sentence,tone,advice,Watch,Picture};
})(globalThis);
