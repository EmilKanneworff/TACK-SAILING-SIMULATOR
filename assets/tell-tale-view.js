/* The tell tales close up, in the chart's place: each sail seen from the windward
   side, with the lee yarns seen through a window in the cloth. A small 2D canvas
   drawn from the same numbers as the word at the sheet (tell-tales.js). There is
   no second picture of the 3D world. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),D=Math.PI/180,KEPT='tack-tell-tails';
  const RED='#ff5a4e',GREEN='#3fd27a',CLOTH='#e9eee8',INK='#eaf4f6';
  const NAMES={jib:'FORSEJL',main:'STORSEJL'};
  const WORDS={stream:'strømmer',unsettled:'urolig',lift:'løfter',hang:'hænger',flog:'blafrer',hidden:'bag sejlet',aback:'bak'};
  // Where a yarn wants to be: its angle from straight aft (up is positive), how
  // far it waves, how fast, and how much of the wave is wild.
  function aim(yarn,side,aws){
    const a=yarn.amount,go=2.5+aws*.9;
    switch(yarn.state){
      case 'stream':return [side*3*D,.07,go,0];
      case 'unsettled':return [side*(10+16*a)*D,.22+.2*a,go*1.1,.3];
      case 'lift':return [(side>0?1:-1)*(32+48*a)*D,.34+.2*a,go*1.25,.45];
      case 'hang':return [-(62+18*a)*D,.3,go*.45,.6];
      case 'flog':return [0,.95,go*1.7,1];
      case 'aback':return [-35*D,.6,go*.8,1];
      case 'hidden':return [-14*D,.2,go*.5,.4];
      case 'none':return [-48*D,.35,go*.4,.7];
      default:return [-86*D,.03,1.2,0];
    }
  }
  class TellView{
    constructor(api){
      this.api=api;this.open=false;this.there=false;this.zoom=1;this.panX=this.panY=0;this.last=0;this.yarns=new Map();
      let kept={};try{kept=JSON.parse(global.localStorage?.getItem(KEPT))||{};}catch{}
      this.tips=kept.tips!==false;
      this.build();
    }
    build(){
      const {card}=this.api,make=(tag,props,parent)=>{const n=Object.assign(document.createElement(tag),props);parent.append(n);return n;};
      this.button=make('button',{id:'tellButton',type:'button',className:'tell-open',hidden:true,title:'Tell tails tæt på (Æ)',innerHTML:'Tell tails <kbd>Æ</kbd>'},card);
      this.button.setAttribute('aria-pressed','false');
      const box=this.box=make('div',{id:'tellView',className:'tell-view',hidden:true},card);
      this.canvas=make('canvas',{id:'tellCanvas'},box);this.canvas.setAttribute('role','img');
      const bar=make('div',{className:'tell-bar'},box),press=(id,text,label,run)=>{
        const b=make('button',{id,type:'button',textContent:text,title:label},bar);b.setAttribute('aria-label',label);
        b.addEventListener('click',e=>{run();if(e.detail)this.api.done();});return b;};
      press('tellZoomOut','−','Zoom ud',()=>this.zoomBy(1/1.4));
      press('tellZoomIn','+','Zoom ind',()=>this.zoomBy(1.4));
      this.tipButton=press('tellTips','Råd','Slå rådet til og fra',()=>{this.tips=!this.tips;this.keep();this.paintTips();});
      press('tellClose','Kort','Vis kortet igen (Æ)',()=>this.toggle(false));
      this.tip=make('p',{id:'tellAdvice'},box);this.tip.setAttribute('aria-live','polite');
      this.paintTips();
      this.button.addEventListener('click',e=>{this.toggle(true);if(e.detail)this.api.done();});
      this.canvas.addEventListener('wheel',e=>{e.preventDefault();this.zoomBy(e.deltaY<0?1.15:1/1.15);},{passive:false});
      let drag=null;
      this.canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX-this.panX,y:e.clientY-this.panY};this.canvas.setPointerCapture(e.pointerId);});
      this.canvas.addEventListener('pointermove',e=>{if(drag){this.panX=e.clientX-drag.x;this.panY=e.clientY-drag.y;this.hold();}});
      for(const type of ['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(type,()=>{drag=null;});
    }
    keep(){try{global.localStorage?.setItem(KEPT,JSON.stringify({tips:this.tips}));}catch{}}
    paintTips(){this.tipButton.setAttribute('aria-pressed',String(this.tips));this.tip.hidden=!this.tips;}
    // The first step in goes to the yarns in the middle of the front sail.
    zoomBy(by){
      const z=clamp(this.zoom*by,1,4),k=z/this.zoom,c=this.canvas;
      if(this.zoom===1&&this.focus){this.panX=-z*(this.focus[0]-c.clientWidth/2);this.panY=-z*(this.focus[1]-c.clientHeight/2);}
      else{this.panX*=k;this.panY*=k;}
      this.zoom=z;this.hold();
    }
    hold(){const c=this.canvas,x=c.clientWidth*(this.zoom-1)/2,y=c.clientHeight*(this.zoom-1)/2;this.panX=clamp(this.panX,-x,x);this.panY=clamp(this.panY,-y,y);}
    toggle(open=!this.open){
      open=!!open&&this.there;if(open===this.open)return;
      this.open=open;this.last=0;
      if(open)this.api.unfold();
      this.box.hidden=!open;this.api.card.classList.toggle('tells',open);this.button.setAttribute('aria-pressed',String(open));
      this.api.shown(open);
    }
    frame(envOf,now,started){
      const state=this.api.state(),P=this.api.P,T=global.TackTellTales;
      // In the air there are no sails to read, whatever boat waits below.
      const there=started&&!!state&&!global.TackAirMode?.active&&T.sailing(P.configFor(state));
      if(there!==this.there){this.there=there;this.button.hidden=!there;if(!there)this.toggle(false);}
      if(!this.open||this.api.card.classList.contains('map-folded')||this.api.card.hidden)return;
      const dt=this.last?(now-this.last)/1000:.04;if(dt<.033)return;
      this.last=now;
      // The dock looks at the sails, also when it is put away: the same reading.
      const helm=this.api.helm(),seen=helm?.seen;if(!seen)return;
      const c=P.configFor(state),line=this.api.line(),fresh=helm.heard(state)!==undefined&&Math.abs(state.time-helm.toldAt)<1&&helm.toldLine===line;
      const chosen=line==='jib'?'jib':'main',word=fresh?helm.told:global.TackTellTales.say(seen,chosen);
      const how={heeled:fresh&&helm.heeled,rigid:!!c.rigidWing,limit:fresh?helm.limit:null,turning:fresh&&helm.turning};
      this.api.setText(this.tip,global.TackTellTales.advice(seen,line,word,how));
      this.seen=seen;this.draw(seen,c,Math.min(dt,.1),{name:chosen,word,...how});
    }
    // A yarn eases from one state to the next, and keeps its own beat.
    ease(key,yarn,side,aws,dt){
      let y=this.yarns.get(key);const [angle,wave,speed,wild]=aim(yarn,side,aws);
      if(!y)this.yarns.set(key,y={angle,wave,speed,wild,phase:key.length*1.7});
      const k=1-Math.exp(-dt/.25);
      y.angle+=(angle-y.angle)*k;y.wave+=(wave-y.wave)*k;y.speed+=(speed-y.speed)*k;y.wild+=(wild-y.wild)*k;y.phase+=dt*y.speed;
      return y;
    }
    // From the anchor aft (`aft` is 1 to the right, -1 to the left).
    yarn(g,x,y,aft,motion,long,colour,width){
      const {angle,wave,wild,phase}=motion,n=10,step=long/n;
      g.beginPath();g.moveTo(x,y);
      for(let i=1;i<=n;i++){
        const u=i/n,turn=angle*(.45+.55*u)+wave*u*(Math.sin(phase-u*5.5)+wild*.8*Math.sin(phase*2.3-u*9.1));
        x+=aft*Math.cos(turn)*step;y-=Math.sin(turn)*step;g.lineTo(x,y);
      }
      g.strokeStyle=colour;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke();
      g.fillStyle=colour;g.beginPath();g.arc(x,y,width*.55,0,7);g.fill();
    }
    draw(seen,c,dt,hand){
      const {canvas}=this,w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
      const ratio=Math.min(2,global.devicePixelRatio||1),pw=Math.round(w*ratio),ph=Math.round(h*ratio);
      if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
      const g=canvas.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);
      g.fillStyle='#0e2a33';g.fillRect(0,0,w,h);
      // Seen from the windward side: with the wind from starboard the bow is to
      // the right, from port to the left.
      // Which side is windward goes by the mainsail, so it turns when she goes over.
      const lead=seen.sails.find(s=>s.name==='main')??seen.sails[0];if(!lead)return;
      const aft=lead.side<0?-1:1;
      g.save();g.translate(w/2+this.panX,h/2+this.panY);g.scale(this.zoom,this.zoom);g.translate(-w/2,-h/2);
      const sails=aft>0?seen.sails:[...seen.sails].reverse(),wide=w/(sails.length||1),top=48,bottom=h-6;
      const small=Math.min(1.25,Math.max(.8,Math.min(wide/150,h/210)));
      sails.forEach((sail,i)=>{
        const jib=sail.name==='jib',only=sails.length===1,span=only?Math.min(wide*.82,(bottom-top)*1.5):Math.min(wide*.86,(bottom-top)*.8),mid=wide*i+wide/2;
        // Each sail has its own sides: the headsail goes over after the mainsail.
        const windColour=sail.side>0?RED:GREEN,leeColour=sail.side>0?GREEN:RED;
        const luffX=mid-aft*span*.36,leechX=mid+aft*span*.4,high=bottom-top;
        const headX=luffX+aft*span*(jib?.42:.03),headW=c.squareSail?span*.66:jib?0:aft*span*.1;
        const front=v=>[luffX+(headX-luffX)*v,bottom-high*v];
        const back=v=>{const x=c.squareSail?leechX:leechX+(headX+(c.squareSail?0:headW)-leechX)*v+(jib?-aft*4:aft*span*.16)*Math.sin(Math.PI*v);return [x,bottom-high*v+(jib?0:0)];};
        const flogging=sail.rows.filter(r=>r.flog>.6).length,shake=flogging/3*3+(sail.front||sail.aback?1.4:0);
        const t=this.last/1000,ripple=v=>shake*Math.sin(t*(9+seen.aws)-v*17);
        g.beginPath();g.moveTo(...front(0));
        for(let k=1;k<=12;k++){const [x,y]=front(k/12);g.lineTo(x+ripple(k/12),y);}
        for(let k=12;k>=0;k--){const [x,y]=back(k/12);g.lineTo(x+ripple(k/12+.3)*.6,y);}
        g.closePath();g.fillStyle='rgba(233,238,232,.2)';g.fill();g.strokeStyle=CLOTH;g.lineWidth=1.2;g.stroke();
        g.fillStyle=INK;g.font='600 10px system-ui,sans-serif';g.textAlign='center';g.textBaseline='alphabetic';
        g.fillText(c.rigidWing&&!jib?'VINGE':NAMES[sail.name],mid,top-21);
        this.chip(g,sail,seen,hand,mid,top-10);
        const long=Math.max(26,span*.27)*Math.min(1,small);
        // A mainsail behind a headsail has no yarns at its front: when it is too
        // loose the cloth there lifts, and that is shown.
        if(sail.front){
          g.beginPath();for(let k=1;k<=24;k++){const v=k/26,[x,y]=front(v),to=x+aft*(5+4*Math.sin(t*(9+seen.aws)-v*26));k===1?g.moveTo(to,y):g.lineTo(to,y);}
          g.strokeStyle='#ffb070';g.lineWidth=1.6;g.stroke();
          const [x,y]=front(.3);g.font='9px system-ui,sans-serif';g.fillStyle='#ffd9b0';g.textAlign=aft>0?'left':'right';g.textBaseline='middle';g.fillText('forkant løfter',x+aft*13,y);
        }
        // The three heights, named once at the outer edge of the panel.
        g.font='8px system-ui,sans-serif';g.fillStyle='rgba(234,244,246,.55)';g.textBaseline='middle';g.textAlign=i?'right':'left';
        for(const [name,v] of [['top',.77],['midt',.46],['bund',.14]])g.fillText(name,i?w-4:4,bottom-high*v);
        g.globalAlpha=1;
        sail.rows.forEach(row=>{
          const faint=seen.quiet?.55:1;
          const v={low:.14,mid:.46,high:.77}[row.id],key=sail.name+row.type+row.id;
          if(row.type==='pair'){
            const [fx,fy]=front(v),x=fx+aft*span*.09,gap=8*small;
            if(row.id==='mid')this.focus=[x+aft*long/2,fy+4];
            // The window the lee yarn is seen through.
            g.fillStyle='rgba(190,225,235,.16)';g.strokeStyle='rgba(234,244,246,.35)';g.lineWidth=.8;
            g.beginPath();g.roundRect(Math.min(x,x+aft*(long+4))-4,fy+2,long+12,gap*2+2,5);g.fill();g.stroke();
            g.globalAlpha=.62*faint;this.yarn(g,x,fy+gap+4,aft,this.ease(key+'lee',row.lee,-1,seen.aws,dt),long,leeColour,2.6);g.globalAlpha=faint;
            this.yarn(g,x,fy-gap*.6,aft,this.ease(key+'wind',row.wind,1,seen.aws,dt),long,windColour,3);g.globalAlpha=1;
            g.font='700 '+Math.round(9*small)+'px system-ui,sans-serif';g.textAlign=aft>0?'right':'left';g.textBaseline='middle';
            g.fillStyle=windColour;g.fillText('LUV',x-aft*5,fy-gap*.6);g.fillStyle=leeColour;g.fillText('LÆ',x-aft*5,fy+gap+4);
            this.note(g,row.wind,x+aft*(long+10),fy-gap*.6,aft);this.note(g,row.lee,x+aft*(long+10),fy+gap+6,aft);
          }else{
            const [x,y]=back(v),motion=this.ease(key,row.trail,0,seen.aws,dt),
              // At the edge of the stall the top one goes behind the sail now and then.
              hidden=row.trail.state==='hidden'||row.id==='high'&&row.trail.state==='unsettled'&&Math.sin(t*1.9)>.35;
            // Behind the sail it curls back inside the leech and shows faintly.
            g.globalAlpha=hidden?.34:faint;this.yarn(g,x,y,hidden?-aft:aft,motion,long*.8,'#ffd166',2.6);g.globalAlpha=1;
            this.note(g,row.trail,x-aft*5,y-9,-aft);
          }
        });
      });
      g.restore();
      g.fillStyle=INK;g.font='600 10px system-ui,sans-serif';g.textAlign='center';g.textBaseline='alphabetic';
      g.fillText('Set fra luv · '+lead.windward+' er luv · stævn '+(aft>0?'←':'→'),w/2,13);
      const word=r=>WORDS[r.state]??(r.state==='hang'?'hænger':'ingen hjælp'),said=seen.sails.map(s=>(s.name==='jib'?'Forsejl ':'Storsejl ')+s.rows.map(r=>r.wind?'luv '+word(r.wind)+', læ '+word(r.lee):word(r.trail)).join('; ')).join('. ');
      if(said!==this.said){this.said=said;canvas.setAttribute('aria-label','Tell tails. '+said);}
    }
    // What this sail asks for, under its name: the same as its middle yarns.
    chip(g,sail,seen,hand,x,y){
      const mine=sail.name===hand.name,word=mine?hand.word:sail.word;
      const [text,colour]=seen.quiet?['ingen hjælp','#9fb6bb']:mine&&hand.limit?[hand.limit==='out'?'LUV OP':'FALD AF','#ffad76']
        :mine&&hand.heeled&&word<=0?['BÅDEN KRÆNGER'+(word?' · slæk':''),'#ffad76']:sail.aback?['står bak','#ffad76']
        :word>0?['HAL IND','#ffad76']:word<0?['SLÆK','#ffad76']:word===0?['GODT','#92eddb']:['blafrer','#ffad76'];
      g.font='700 10px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=colour;g.fillText(text,x,y);
    }
    // A word beside a yarn that does not stream.
    note(g,yarn,x,y,aft){
      if(yarn.state==='stream'||yarn.state==='aback'||!WORDS[yarn.state])return;
      g.font='9px system-ui,sans-serif';g.textAlign=aft>0?'left':'right';g.textBaseline='middle';g.fillStyle='#ffd9b0';g.fillText(WORDS[yarn.state],x,y);
    }
  }
  global.TackTellView=TellView;
})(globalThis);
