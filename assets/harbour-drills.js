/* Harbour drills: come alongside, cast off and pick up a buoy. A drill is data:
   where it lies, where the boat starts, what ends it and what earns its stars.
   The rules only read what the game already knows (lines, knocks, the buoy), so
   a drill works on every boat that can make fast under power. */
(function(global){
  'use strict';
  const KNOT=.514444;
  // A stretch of quay in the west basin of Faaborg harbour: a point on its face,
  // the way along it and the way out over the water (unit vectors, x east, y north).
  const QUAY={x:-140.1,y:-7.4,along:[.754,-.657],out:[.657,.754]};
  // Places by the quay are metres along it and out from it.
  const at=(along,out)=>({x:QUAY.x+QUAY.along[0]*along+QUAY.out[0]*out,y:QUAY.y+QUAY.along[1]*along+QUAY.out[1]*out});
  const heading=(along,out)=>Math.atan2(QUAY.along[1]*along+QUAY.out[1]*out,QUAY.along[0]*along+QUAY.out[0]*out);
  // The wind comes from the quay, as a compass bearing.
  const FROM_QUAY=(Math.round(Math.atan2(-QUAY.out[0],-QUAY.out[1])*180/Math.PI)+360)%360;
  const WINDS=[{speed:3,name:'Let'},{speed:6,name:'Jævn'},{speed:10,name:'Frisk'}];
  const REACH=4,BOW_SPEED=1.5*KNOT; // the buoy: as near and as slow as the boat hook asks
  const DRILLS=[
    {id:'berth',title:'Læg til ved broen',about:'Kom roligt ind langs kajen',done:'Godt i land',
      text:'Kom skråt ind i lav fart. Stop i det grønne felt, og tryk H og Fortøj.',
      // Alongside: heading back from the mouth, 45 degrees in toward the quay.
      start:{...at(22,22),theta:heading(-1,-1)},spot:at(0,0),near:10,
      goal:'moored',good:{touch:1*KNOT},fenders:false,mark:'Stop her, langs kajen'},
    {id:'castoff',title:'Kast los',about:'Fra kajen og ud af havnen',done:'Godt kastet los',
      text:'Tryk H og Fortøj for at slippe linerne. Sejl ud til den grønne ring.',
      // Made fast alongside, bow toward the mouth.
      start:{alongside:true,theta:heading(1,0)},spot:{x:-90,y:-64},near:15,
      goal:'away',good:{alone:true},fenders:true,mark:'Mål: ude af havnen'},
    {id:'buoy',title:'Saml en bøje op',about:'Stop ved bøjen og tag den',done:'Bøjen er taget',
      text:'Kom op mod vinden, så båden standser selv. Tag bøjen med stævnen.',
      // Forty metres to leeward of the buoy Faaborg 1, head to wind.
      buoy:'faaborg-1',start:{x:133+QUAY.out[0]*40,y:-140+QUAY.out[1]*40,theta:heading(0,-1)},spot:{x:133,y:-140},near:REACH,
      goal:'buoy',good:{tries:1},fenders:false,mark:'Bøjen'}
  ];
  // A boat that carries lines and moves by herself: a motor boat, or a sailing
  // boat with an engine (or oars). `gear` is the list of what she carries.
  const eligible=(card,gear)=>gear.includes('berth')&&!card.sailboard&&(card.kind==='motor'||gear.includes('engine'));
  const SPARS=new Set(['mast','boom','sprit']),BOATS=new Set(['boat','moored']);
  // `facts` is {time, speed (m/s over ground), hands (she is being worked),
  // moored, lines, x, y, bowAway (m from bow to buoy), hooked, take, touch, aground}.
  const fresh=()=>({began:null,time:0,n:null,bumps:0,others:false,touch:0,tries:0,within:false,grounded:false,lines:0,bowSpeed:0,done:false});
  function step(drill,run,facts){
    if(run.done)return true;
    const t=facts.touch,n=t?.n??0;
    run.n??=n;
    if(run.began===null&&(facts.hands||facts.take))run.began=facts.time;
    const going=run.began!==null;
    if(going)run.time=facts.time-run.began;
    if(n>run.n){
      const blow=t.last;
      // A spar that swings against something is no blow to her hull.
      if(going&&blow&&!SPARS.has(blow.part)){
        if(BOATS.has(blow.against))run.others=true;
        else run.touch=Math.max(run.touch,blow.speed);
        // A fender or a tyre takes it; a push slower than this leaves no mark.
        if(!blow.soft&&blow.speed>=.15)run.bumps++;
      }
      run.n=n;
    }
    if(going&&facts.aground&&!run.grounded)run.bumps++;
    run.grounded=!!facts.aground;
    run.lines=Math.min(2,facts.lines||0);
    const there=Math.hypot(facts.x-drill.spot.x,facts.y-drill.spot.y)<=drill.near;
    run.elsewhere=drill.goal==='moored'&&!!facts.moored&&!there;
    if(drill.goal==='buoy'){
      // One try each time the bow comes close; she must be well off again for the next.
      if(!run.within&&facts.bowAway<=10){run.within=true;run.tries++;}
      else if(run.within&&facts.bowAway>16)run.within=false;
      const reached=facts.bowAway<=REACH&&facts.speed<=BOW_SPEED;
      if(going&&(facts.hooked||facts.take&&reached)){run.bowSpeed=facts.speed;run.done=true;}
    }else if(drill.goal==='moored'){
      if(going&&facts.moored&&there)run.done=true;
    }else if(going&&!facts.moored&&there)run.done=true;
    return run.done;
  }
  // One star for doing it, one for doing it neatly, and the third for no scratches.
  function neat(drill,run){
    const g=drill.good;
    return g.touch!=null?run.touch<=g.touch:g.alone?!run.others:run.tries<=g.tries;
  }
  const stars=(drill,run)=>run.done?1+(neat(drill,run)?1:0)+(run.bumps?0:1):0;
  // The fastest time is kept, and whether that run left no scratches.
  function best(kept,key,run){
    const old=kept[key];
    if(!old||run.time<old.time)kept[key]={time:run.time,clean:!run.bumps};
    return kept[key];
  }
  const clock=s=>{const n=Math.floor(s);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
  const knots=v=>(v/KNOT).toFixed(1).replace('.',',')+' kn';
  function rows(drill,run,facts){
    const list=[['Tid',clock(run.time)],['Skrammer og stød',String(run.bumps)]];
    if(drill.id==='berth')list.push(['Fart ved berøring',run.touch?knots(run.touch):'rørte ikke'],['Liner fast',run.lines+' af 2']);
    if(drill.id==='castoff')list.push(['Rørte andre både',run.others?'ja':'nej']);
    if(drill.id==='buoy')list.push(['Fart ved bøjen',knots(run.bowSpeed)],['Forsøg',String(run.tries)]);
    return list;
  }
  function liveRows(drill,run,facts){
    const list=[['Tid',clock(run.time)]];
    if(drill.id==='buoy')return list.concat([['Fart nu',knots(facts.speed)+' (højst 1,5)'],['Afstand',Math.round(facts.bowAway)+' m (højst 4)'],['Forsøg',String(run.tries)]]);
    if(drill.id==='berth')list.push(['Fart nu',knots(facts.speed)]);
    list.push(['Skrammer',String(run.bumps)]);
    if(drill.id==='castoff')list.push(['Rørte andre både',run.others?'ja':'nej']);
    if(drill.id==='berth'){if(facts.fenders!=null)list.push(['Fendere',facts.fenders?'ude':'inde']);list.push(['Liner',run.lines+' af 2']);}
    return list;
  }

  const KEY='tack.havn';
  class Runner{
    constructor(api){
      this.api=api;this.run=null;this.wind=6;this.marked=null;
      const make=(tag,props,parent)=>{const n=Object.assign(document.createElement(tag),props);parent?.append(n);return n;};
      this.make=make;
      const press=(parent,id,text,run,cls='')=>{
        const b=make('button',{id,type:'button',textContent:text,className:cls},parent);
        b.addEventListener('click',e=>{run();if(e.detail)this.api.done();});return b;};
      const panel=(id,label)=>{
        const section=make('section',{id,className:'modal-layer',hidden:true},document.body);
        section.setAttribute('role','dialog');section.setAttribute('aria-modal','true');section.setAttribute('aria-label',label);
        const box=make('div',{className:'modal drill-modal'},section);
        press(box,'','×',()=>this.api.close(id),'close').setAttribute('aria-label','Luk');
        return box;
      };
      // The choice of drill and wind.
      const menu=panel('drillPanel','Havneøvelser');
      make('h2',{textContent:'Havneøvelser'},menu);
      make('p',{textContent:'Vælg øvelse og vind. Båden sættes klar, og uret starter, når du rører den.'},menu);
      const list=make('div',{id:'drillList'},menu);
      DRILLS.forEach((drill,i)=>{
        const b=press(list,'',' ',()=>this.start(drill.id));b.textContent='';b.dataset.drill=drill.id;
        make('b',{textContent:(i+1)+'. '+drill.title},b);make('small',{textContent:drill.about},b);make('i',{textContent:'Start'},b);
      });
      const winds=make('div',{className:'drill-winds'},menu);
      make('span',{textContent:'Vind:'},winds);
      this.winds=WINDS.map(w=>{const b=press(winds,'',w.name+' '+w.speed+' m/s',()=>{this.wind=w.speed;this.chosen();});b.dataset.wind=w.speed;return b;});
      make('span',{textContent:'Retning: fra kajen'},winds);
      this.chosen();
      // While she is sailed.
      const card=this.card=make('section',{id:'drillCard',className:'drill-card',hidden:true},document.body);
      card.setAttribute('aria-label','Havneøvelse');
      this.head=make('h3',{},card);this.text=make('p',{},card);this.text.setAttribute('aria-live','polite');
      this.table=make('dl',{},card);
      const bar=make('div',{className:'drill-bar'},card);
      this.take=press(bar,'drillTake','Tag bøjen',()=>{this.taking=true;});
      press(bar,'drillAgain','Start forfra',()=>this.start(this.run.drill.id));
      press(bar,'drillClose','Luk',()=>this.stop());
      // Afterwards.
      const result=panel('drillResult','Resultat');
      this.title=make('h2',{},result);this.stars=make('p',{id:'drillStars',className:'drill-stars'},result);
      this.sheet=make('dl',{},result);
      const after=make('div',{className:'drill-bar'},result);
      press(after,'drillRetry','Prøv igen',()=>this.start(this.last));
      press(after,'drillNext','Næste øvelse',()=>this.start(DRILLS[(DRILLS.findIndex(d=>d.id===this.last)+1)%DRILLS.length].id));
    }
    chosen(){for(const b of this.winds)b.setAttribute('aria-pressed',String(+b.dataset.wind===this.wind));}
    start(id){
      const drill=DRILLS.find(d=>d.id===id);if(!drill)return;
      this.stop();
      const why=this.api.refuses();if(why){this.api.toast(why,5);return;}
      this.api.sail(drill,{speed:this.wind,direction:FROM_QUAY});
      this.run={...fresh(),drill,state:this.api.state(),wind:this.wind};this.last=id;this.taking=false;
      this.head.textContent=DRILLS.indexOf(drill)+1+' · '+drill.title;
      this.take.hidden=drill.goal!=='buoy';this.card.hidden=false;
      this.draw(drill);
      this.loop=requestAnimationFrame(()=>this.frame());
    }
    stop(){
      if(!this.run)return;
      cancelAnimationFrame(this.loop);this.run=null;this.card.hidden=true;this.erase();this.api.calm();
    }
    fill(box,list){
      // Only the words that changed are written, every picture.
      while(box.children.length>list.length*2)box.lastChild.remove();
      list.forEach(([name,value],i)=>{
        const dt=box.children[i*2]||this.make('dt',{},box),dd=box.children[i*2+1]||this.make('dd',{},box);
        if(dt.textContent!==name)dt.textContent=name;
        if(dd.textContent!==value)dd.textContent=value;
      });
    }
    frame(){
      const run=this.run;if(!run)return;
      // Another boat, a restart or a flight ends the drill.
      if(this.api.state()!==run.state||this.api.away()){this.stop();return;}
      this.loop=requestAnimationFrame(()=>this.frame());
      this.card.classList.toggle('covered',this.api.covered());
      const drill=run.drill,facts={...this.api.facts(drill),take:this.taking};this.taking=false;
      const done=step(drill,run,facts);
      const text=run.elsewhere?'Ikke her. Kast los, og læg til i det grønne felt.':drill.text;
      if(this.text.textContent!==text)this.text.textContent=text;
      this.fill(this.table,liveRows(drill,run,facts));
      this.take.disabled=!(facts.bowAway<=REACH&&facts.speed<=BOW_SPEED);
      if(done)this.finish();
    }
    finish(){
      const run=this.run,drill=run.drill,n=stars(drill,run),list=rows(drill,run);
      let kept={};try{kept=JSON.parse(global.localStorage.getItem(KEY))||{};}catch{}
      const record=best(kept,[drill.id,run.state.boatId,run.wind].join(':'),run);
      try{global.localStorage.setItem(KEY,JSON.stringify(kept));}catch{}
      list.push(['Din bedste',clock(record.time)+(record.clean?' uden skrammer':'')]);
      this.title.textContent=drill.done;
      this.stars.textContent='★'.repeat(n)+'☆'.repeat(3-n);this.stars.setAttribute('aria-label',n+' af 3 stjerner');
      this.fill(this.sheet,list);
      cancelAnimationFrame(this.loop);this.run=null;this.card.hidden=true;this.erase();this.api.calm();
      this.api.open('drillResult');
    }
    // The goal on the water: a dashed box along the quay, or a dashed ring.
    draw(drill){
      const scene=this.api.scene();if(!scene?.T)return;
      const T=scene.T,group=new T.Group(),paint=new T.MeshBasicMaterial({color:'#7ef0d6',transparent:true,opacity:.9,depthWrite:false,toneMapped:false});
      group.name='drill-goal';
      const size=this.api.size(),dash=new T.BoxGeometry(1,.06,.6);
      const line=(x,y,angle,length)=>{const m=new T.Mesh(dash,paint);m.position.set(x,.4,-y);m.rotation.y=angle;m.scale.x=length;group.add(m);};
      let spot=drill.spot;
      if(drill.goal==='moored'){
        const long=size.length*1.15,wide=size.beam+1,off=wide/2+.15;spot=at(0,off);
        const [ux,uy]=QUAY.along,[nx,ny]=QUAY.out,angle=Math.atan2(uy,ux),across=Math.atan2(ny,nx);
        for(const [a,b,turn,run] of [[0,-wide/2,angle,long],[0,wide/2,angle,long],[-long/2,0,across,wide],[long/2,0,across,wide]]){
          const n=Math.max(2,Math.round(run/1.8));
          for(let i=0;i<n;i++){
            const t=(i+.5)/n*run-run/2,x=spot.x+ux*a+nx*b+Math.cos(turn)*t,y=spot.y+uy*a+ny*b+Math.sin(turn)*t;
            line(x,y,turn,run/n*.6);
          }
        }
      }else{
        const r=drill.near,n=Math.max(12,Math.round(r*2*Math.PI/2.2));
        for(let i=0;i<n;i++){const a=i/n*2*Math.PI;line(spot.x+Math.cos(a)*r,spot.y+Math.sin(a)*r,a+Math.PI/2,2*Math.PI*r/n*.6);}
      }
      if(scene.makeLabel){
        const label=new T.Sprite(new T.SpriteMaterial({map:scene.makeLabel(drill.mark,false,'#7ef0d6'),transparent:true,depthWrite:false,depthTest:false,toneMapped:false}));
        label.position.set(spot.x,3.4,-spot.y);label.scale.set(5,2.2,1);label.renderOrder=9;group.add(label);
      }
      scene.scene.add(group);this.marked={scene,group,paint,dash};
    }
    erase(){
      const m=this.marked;if(!m)return;
      m.scene.scene.remove(m.group);m.paint.dispose();m.dash.dispose();
      for(const o of m.group.children)if(o.isSprite){o.material.map?.dispose();o.material.dispose();}
      this.marked=null;
    }
  }
  const api={DRILLS,WINDS,QUAY,FROM_QUAY,eligible,fresh,step,neat,stars,best,rows,liveRows,clock,Runner};
  global.TackDrills=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
