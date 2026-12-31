/* The middle of the dock: the boat seen from above, with her bow up. It shows
   the sheet and the helm as they are now, and the green sector is where the
   chosen sail pulls best. The boom can be dragged. Under engine the same
   picture shows the push of the propeller. It only shows; every order goes the
   way the keys go. */
(function(global){
  'use strict';
  const DEG=180/Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),$=id=>document.getElementById(id);
  // Where each sail turns, how long its line is, and the hulls from above.
  const MAST={x:0,y:-12,long:46},BOW={x:0,y:-41,long:36},VIEW=124;
  const HULLS={
    boat:'M0-44C13-26 16-8 15 14L11 38H-11L-15 14C-16-8-13-26 0-44Z',
    cat:'M-21-42C-16-30-15-8-16 36H-26C-27-8-26-30-21-42ZM21-42C26-30 27-8 26 36H16C15-8 16-30 21-42ZM-16-14H16V-9H-16ZM-16 22H16V27H-16Z',
    ferry:'M-9-44H9C15-38 17-28 17-14V32C17 36 14 38 11 38H-11C-14 38-17 36-17 32V-14C-17-28-15-38-9-44ZM-10 4H10V28H-10Z',
    faaborg3:'M-6-46H6L13-30L16-14V40H-16V-14L-13-30ZM-10-12H10V14H-10Z',
    rib:'M0-46C9-42 14-30 14-16V34C14 38 7 38 7 34H-7C-7 38-14 38-14 34V-16C-14-30-9-42 0-46ZM0-36C6-32 8-24 8-14V30H-8V-14C-8-24-6-32 0-36Z',
    gummi:'M0-44C9-36 15-24 15-10V34C15 38 9 38 9 34V-8C9-18 5-28 0-33C-5-28-9-18-9-8V34C-9 38-15 38-15 34V-10C-15-24-9-36 0-44Z',
    speedboat:'M0-46C9-37 14-26 15-10C15 8 14 24 11 38Q0 41-11 38C-14 24-15 8-15-10C-14-26-9-37 0-46ZM-10-14Q0-20 10-14V8H-10ZM-9 13H9V32H-9ZM0 13V32',
    wakeboard:'M0-44C9-38 16-28 16-12V36H-16V-12C-16-28-9-38 0-44ZM-10-22Q0-30 10-22V-12H-10ZM-9 18H9V32H-9ZM-16 6H16',
    racerkat:'M-16 40V-28Q-12-46-9-46Q-6-38-6-22Q0-28 6-22Q6-38 9-46Q12-46 16-28V40ZM-8 8H8V30H-8Z',
    sportsfisker:'M0-46C10-36 17-22 17-6V40H-17V-6C-17-22-10-36 0-46ZM-11-14Q0-22 11-14V14H-11ZM-13 22H13V36H-13Z',
    minijet:'M0-40C10-38 16-30 16-16V36H-16V-16C-16-30-10-38 0-40ZM-10-6H10V24H-10Z',
    jetski:'M0-42C7-34 12-20 12-6V24L10 34H-10L-12 24V-6C-12-20-7-34 0-42ZM0-20C5-16 6-10 6-4V20C6 25-6 25-6 20V-4C-6-10-5-16 0-20ZM-11-8H11',
    mahogni:'M0-46C9-37 14-26 15-10C15 8 14 24 11 38Q0 41-11 38C-14 24-15 8-15-10C-14-26-9-37 0-46ZM-10-14Q0-20 10-14V8H-10ZM-9 13H9V32H-9ZM0 13V32',
    skiff:'M0-46C6-36 12-24 14-10H22Q25-10 25-7V29Q25 32 22 32H13L12 38H-12L-13 32H-22Q-25 32-25 29V-7Q-25-10-22-10H-14C-12-24-6-36 0-46ZM-9-4H9V38H-9Z',
    '29er':'M0-46C7-34 13-22 16-6L20 4V32Q20 36 16 36H-16Q-20 36-20 32V4L-16-6C-13-22-7-34 0-46ZM-10-4H10V36H-10Z',
    windsurfer:'M0-44C8-41 14-30 16-14C18 6 16 26 11 38Q0 41-11 38C-16 26-18 6-16-14C-14-30-8-41 0-44Z'
  };
  // How far apart the rudders or the engines stand, and how far aft.
  const HELMS={cat:[21,36],rib:[5,37],jetski:[0,34],gummi:[0,36],minijet:[0,36],speedboat:[5,36],racerkat:[11,37],wakeboard:[0,37],mahogni:[5,35],sportsfisker:[7,37],windsurfer:[0,33],skiff:[0,38],'29er':[0,36]};
  const SVG=`<svg viewBox="-62 -62 ${VIEW} ${VIEW}" aria-hidden="true">
    <g class="hv-windarm"><path class="hv-wind" d="M0-46l-7.5-15h15z"/></g><path class="hv-hull"/>
    <path class="hv-good"/>
    <g data-sail="jib"><path class="hv-sail" d="M0 0V${BOW.long}"/></g>
    <g data-sail="main"><path class="hv-sail" d="M0 0V${MAST.long}"/><circle r="3"/></g>
    <g data-sail="extra"><path class="hv-sail" d="M0 0V${BOW.long}"/></g>
    <g class="hv-helm"><path class="hv-rudder" d="M0 0V15"/></g><g class="hv-helm"><path class="hv-rudder" d="M0 0V15"/></g>
    <path class="hv-push"/><path class="hv-bow"/></svg>`;
  // Heeled further than this she sails better with a looser sheet, whatever the
  // sails alone would like. The foilers balance their heel in the air.
  const UPRIGHT={laser:20/DEG,optimist:20/DEG,dinghy:28/DEG,yacht:28/DEG,folkboat:28/DEG,skiff:9/DEG,'29er':9/DEG};
  // A boat's card may bring her own, under 'upright', in degrees.
  for(const [id,deg] of Object.entries(global.SailingBoatCards?.table('upright')||{}))UPRIGHT[id]=deg/DEG;

  class HelmView{
    constructor(P,setText){
      this.P=P;this.setText=setText;this.guide=new global.TackTrimGuide.Guide(P);this.others={};this.touched=false;
      this.card=document.querySelector('#sailingDock .trim-card');
      const box=this.box=this.card.querySelector('.helm-picture'),q=s=>box.querySelector(s);box.innerHTML=SVG;
      this.svg=q('svg');this.hull=q('.hv-hull');this.sector=q('.hv-good');this.wind=q('.hv-windarm');this.rudders=[...box.querySelectorAll('.hv-helm')];this.push=q('.hv-push');this.bow=q('.hv-bow');
      this.sails={main:q('[data-sail=main]'),jib:q('[data-sail=jib]'),extra:q('[data-sail=extra]')};
      this.word=$('trimWord');this.hint=$('sheetHint');this.input=$('sheetControl');this.keys=[$('haulKey'),$('easeKey')];
      this.drag();
    }
    drag(){
      const {box}=this;let on=false;
      box.addEventListener('pointerdown',event=>{
        if(event.button||this.input.disabled||!this.line)return;
        on=this.touched=true;box.setPointerCapture(event.pointerId);event.preventDefault();this.set(this.trimAt(event));
      });
      box.addEventListener('pointermove',event=>{if(on)this.set(this.trimAt(event));});
      for(const type of ['pointerup','pointercancel','lostpointercapture'])box.addEventListener(type,()=>{on=false;});
    }
    set(trim){this.input.value=clamp(trim,0,1)*100;this.input.dispatchEvent(new Event('input',{bubbles:true}));}
    // How far out a sail may go at a trim, in degrees, and the trim for a point.
    reach(trim){
      const {P,state,line}=this,c=P.configFor(state);
      return line==='extra'?80*(1-trim):line==='jib'?76-69*P.sheetFromTrim(trim,c):P.boomLimit(P.sheetFromTrim(trim,c),c)*DEG;
    }
    trimAt(event){
      const r=this.svg.getBoundingClientRect(),pin=this.line==='main'?MAST:BOW,x=((event.clientX-r.left)/r.width-.5)*VIEW,y=((event.clientY-r.top)/r.height-.5)*VIEW-pin.y;
      const angle=Math.atan2(Math.abs(x),y)*DEG;let low=0,high=1;
      for(let i=0;i<12;i++){const mid=(low+high)/2;if(this.reach(mid)>angle)low=mid;else high=mid;}
      return (low+high)/2;
    }
    // The good range of the sheet, moved out when she lies over too far.
    range(state,env,line){
      const r=this.guide.step(state,env,line);if(!r)return null;
      const most=UPRIGHT[state.boatId],over=most?clamp((-state.heel*Math.sign(state.wind?.awa||0)-most)/(10/DEG),0,1):0;
      return over?{from:r.from*(1-.5*over),to:r.to*(1-.5*over),over}:r;
    }
    // The tell tales of every sail. The sail in hand has its span from the guide
    // that draws the sector; the other one has a guide of its own.
    look(state,env,chosen,range){
      const T=global.TackTellTales;if(!T?.sailing(this.P.configFor(state))){this.seen=null;return;}
      const bands={};
      for(const name of this.P.configFor(state).jibArea?['main','jib']:['main']){
        if(name===chosen){if(range)bands[name]=this.guide.band();continue;}
        const guide=this.others[name]??=new global.TackTrimGuide.Guide(this.P);
        guide.step(state,env,name);bands[name]=guide.band();
      }
      if(this.boat!==state.boatId){this.boat=state.boatId;this.memory=T.memory();}
      this.seen=T.read(this.P,state,env,bands,this.memory);
    }
    // What was last said of the sheet in hand, or null when it is old news.
    heard(state){return Math.abs(state.time-this.toldAt)<1?this.told:null;}
    advice(r,trim){const slack=this.say===0?.02:0;return trim<r.from-slack?1:trim>r.to+slack?-1:0;}
    /* `line` is the chosen sheet, `hands` whether the player hauls or eases it,
       and `reason` why it cannot be trimmed now.
       `shaft` is given under engine, and nothing about the sails is shown then. */
    update(state,env,{line,trim,reason,hands,shaft=null,bow=0,board=null,fresh=false}){
      const engine=shaft!=null,{setText}=this,words=board?'sail':engine;this.state=state;this.line=engine||reason!=null?null:line;
      if(this.engine!==words){
        this.engine=words;this.guide.clear();
        this.keys.forEach((key,i)=>{
          const [word,label,hold]=engine&&!board?(i?['Bak','Mindre frem, eller bak','Hold for mindre frem eller mere bak (↓)']:['Frem','Mere frem','Hold for mere frem eller mindre bak (↑)'])
            :(i?['Slæk','Slæk skødet','Hold for at slække (↓)']:['Hal ind','Hal skødet ind','Hold for at hale ind (↑)']);
          key.lastElementChild.textContent=word;key.setAttribute('aria-label',label);key.title=hold;
        });
      }
      const range=this.line?this.range(state,env,line):null;let advised=range?this.advice(range,trim):null;
      // Where the tell tales have something to say, the word is theirs. A boat
      // heeled too far is still told to ease, whatever they show.
      const chosen=this.line==='main'||this.line==='jib'?this.line:null;
      this.look(state,env,chosen,range);
      const told=chosen&&this.seen?global.TackTellTales.say(this.seen,chosen):null;
      // `heeled`: she lies over too far, and the heel has the last word wherever the
      // tell tales ask for more sheet than it allows: ease, or haul no more.
      this.heeled=!!(range?.over&&advised<=0&&(told==null?advised<0:told>advised));if(told!=null&&!this.heeled)advised=told;
      // A sheet that is all the way out cannot be eased, nor one right in hauled.
      if(this.heeled&&trim<.015)this.heeled=false;
      const end=advised<0&&trim<.015?'out':advised>0&&trim>.985?'in':null;
      // While she is turning, with the helm held or still swinging, the end of the
      // sheet says nothing of the course she should take.
      this.turning=Math.abs(state.steerIntent||0)>.05||Math.abs(state.omega||0)>.08;
      this.limit=this.turning?null:end;
      this.told=advised;this.toldAt=state.time;this.toldLine=this.line;
      // At the start the card does not say "Slæk": the sheet is as she was given it.
      const hush=fresh&&advised<0,say=hush||end?null:advised;
      if(this.say!==say||this.card.dataset.trim==null){this.say=say;this.card.dataset.trim=say==null?'':say>0?'haul':say<0?'ease':'good';}
      if(!engine)setText(this.word,reason??(end?this.limit?this.limit==='out'?'Luv op':'Fald af':'Båden drejer':hush?'Skøde':this.heeled&&say<0?'Båden krænger · slæk':say==null?(Math.abs(state.steerIntent||0)>.5&&Math.abs(state.omega||0)>.05?'Hold roret, båden drejer':'Fald af, så sejlet fylder'):say>0?'Hal ind':say<0?'Slæk':'Rigtigt'));
      // The hint stays until the player has moved a sheet.
      if(hands&&this.line)this.touched=true;
      if(!this.touched&&this.line)setText(this.hint,'Træk i '+(line!=='main'?'sejlet':this.P.configFor(state).rigidWing?'vingen':'bommen'));
      const long=this.heeled&&advised<0&&!hush;if(this.word.classList.contains('heeled')!==long)this.word.classList.toggle('heeled',long);
      // Once the hint is gone its place tells what the other sail asks for.
      const beside=this.touched&&chosen&&advised===0&&this.seen?global.TackTellTales.other(this.seen,chosen):'';
      if(beside)setText(this.hint,beside);
      const show=!!this.line&&(!this.touched||!!beside);if(this.hint.hidden===show)this.hint.hidden=!show;
      this.draw(state,range,engine&&!board?shaft:null,board?0:bow,board);
    }
    draw(state,range,shaft,bow,board){
      const c=this.P.configFor(state),kind=state.boatId!=='boat'&&HULLS[state.boatId]?state.boatId:c.hullOffsets?.length>1?'cat':'boat',[apart,aft]=HELMS[kind]||[0,38];
      if(this.kind!==kind){this.kind=kind;this.hull.setAttribute('d',HULLS[kind]);}
      const awa=state.wind?.awa||0,out=-(Math.sign(awa)||1),turn=(node,angle,pin)=>{
        const v='translate('+pin.x+' '+pin.y+')rotate('+angle.toFixed(0)+')';if(node.turned!==v)node.setAttribute('transform',node.turned=v);};
      turn(this.wind,awa*DEG,{x:0,y:0});if(this.board!==!!board){this.board=!!board;for(const r of this.rudders)r.style.display=board?'none':'';}
      this.rudders.forEach((r,i)=>turn(r,-clamp(state.rudder/(c.rudderMax||.6),-1,1)*38,{x:(i*2-1)*apart,y:aft}));
      // A sail that is down has no line, and only the chosen one is bright.
      const up=(name,has)=>shaft==null&&has&&(state.sailSet?.[name]??1)>.3,jib=state.sail?.jib,extra=state.sail?.spinnaker;
      const show={main:board?board.angle*DEG:up('main',true)?state.boom*DEG:null,jib:up('jib',jib&&c.jibArea)?(jib.angle??0)*DEG:null,extra:shaft==null&&extra&&(state.spinnaker?.hoist??1)>.3?(extra.angle??80*(1-(state.spinnaker?.sheet??.5))/DEG*out)*DEG:null};
      for(const name in this.sails){
        const node=this.sails[name],angle=show[name],seen=angle==null?'none':'';
        if(node.seen!==seen)node.style.display=node.seen=seen;
        if(angle!=null)turn(node,-angle,name==='main'?MAST:BOW);
        const chosen=this.line===name||!!board;if(node.chosen!==chosen)node.classList.toggle('chosen',node.chosen=chosen);
      }
      this.path(this.sector,board?board.best==null?null:this.wedge(board.best*DEG):range&&this.arc(state,range,awa));
      // Astern the arrow points aft. At the bow it points where the bow goes.
      const s=shaft||0,tip=s*26,head=Math.sign(s)*Math.min(9,Math.abs(tip));
      this.path(this.push,Math.abs(s)<.02?null:`M-3 0V${(-tip+head).toFixed(1)}H-8L0 ${(-tip-head*.2).toFixed(1)} 8 ${(-tip+head).toFixed(1)}H3V0Z`);
      const back=s<0;if(this.push.back!==back)this.push.classList.toggle('astern',this.push.back=back);
      const b=Math.abs(bow)>.05?Math.sign(bow):0;this.path(this.bow,b?`M${20*b}-36H${29*b}V-41L${40*b}-33 ${29*b}-25V-30H${20*b}Z`:null);
    }
    path(node,d){if(node.shape!==d){node.shape=d;if(d)node.setAttribute('d',d);else node.removeAttribute('d');}}
    // The best angle of a sail that has no sheet, seven degrees to each side.
    wedge(angle){
      const R=MAST.long+4,at=d=>{const t=d/DEG;return (MAST.x+Math.sin(t)*R).toFixed(1)+' '+(MAST.y+Math.cos(t)*R).toFixed(1);};
      return `M${MAST.x} ${MAST.y}L${at(angle-7)}A${R} ${R} 0 0 0 ${at(angle+7)}Z`;
    }
    arc(state,range,awa){
      const pin=this.line==='main'?MAST:BOW,out=-(Math.sign(awa)||1),free=this.line==='main'?Math.abs(awa)*DEG:90,spot=trim=>Math.min(this.reach(trim)+(this.line==='main'?4:0),free);
      const lo=Math.max(0,spot(range.to)-2),hi=Math.max(lo+7,spot(range.from)+2),R=pin.long+4;
      const at=angle=>{const t=-angle*out/DEG;return (pin.x-Math.sin(t)*R).toFixed(1)+' '+(pin.y+Math.cos(t)*R).toFixed(1);};
      return `M${pin.x} ${pin.y}L${at(lo)}A${R} ${R} 0 0 ${out>0?0:1} ${at(hi)}Z`;
    }
  }
  global.TackHelmView=HelmView;
})(globalThis);
