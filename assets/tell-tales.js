/* What the tell tales on a sail show, and so what the sheet should do. The one
   source for the close-up, the word at the sheet and the line under the wind.
   Each yarn has the angle of attack its height of the sail meets the apparent
   wind at. The good span of angles is the one the sail's own forces give (see
   trim-guide.js). The word of a sail is read off its middle yarns, so the two
   cannot differ. Luv and læ follow the side the sail is on, not the wind, so
   they change when the sail goes over. It only reads the boat. */
(function(global){
  'use strict';
  const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  // Heights of the three rows, as shares of the luff: those of the sail's own sections.
  const HEIGHTS=[.2,.5,.76],ROWS=['low','mid','high'];
  const LIGHT=2,        // m/s apparent: less, and the yarns hang
    FRESH=6,            // m/s: from here the windward yarn may dance a little
    RUN=135*D,          // apparent wind further aft than this: the yarns are no help
    NEAR=2*D,           // this close to an edge a yarn is uneasy
    DEEP=6*D,           // this far past the stall the lee yarn only hangs
    HOLD=1*D,           // a yarn keeps its state this much past an edge
    CLOSE=60*D,         // nearer the wind than this she is on a beat
    CENTRE=2*D;         // a sail this near the middle keeps the side it had

  const sailing=c=>!!c&&(c.kind!=='motor'||!!c.sailboard);
  const raised=(state,name)=>(state.sailSet?.[name]??1)>.3;
  // The angle each height meets the wind at, against the middle one, for a sail
  // whose forces are not worked out in heights: the apparent wind higher up, and
  // the twist the mainsail has.
  function heights(P,state,env,c,name,sail){
    const jib=name==='jib',board=c.sailboard&&c.sail,
      foot=jib?c.jibTackY??c.deckY:board?c.sail.foot.y:c.boomY,
      luff=board?c.sail.luff:jib?(c.jibHeadY??c.mastTop)-foot:c.sailLuff,
      twist=(state.rig?.twist??c.baseTwist??0)*(board||c.rigidWing?0:1),
      side=Math.sign(jib?sail.angle??state.boom:state.boom)||1;
    const at=h=>{
      const x=jib?c.jibTackX+((c.mastX??c.jibTackX)-c.jibTackX)*h:board?c.sail.foot.x:c.mastX;
      const air=P.sailAirAt(state,env,{x,y:foot+luff*h,z:0}),a=P.axes(state.theta);
      // How far round the bow the apparent wind comes, and how far the cloth is off.
      const f=air.x*a.fx+air.y*a.fy,r=air.x*a.rx+air.y*a.ry;
      return Math.abs(Math.atan2(-r,-f))-twist*side*side*h*h;
    };
    const mid=at(HEIGHTS[1]);
    return HEIGHTS.map(h=>at(h)-mid);
  }
  // The angle of attack (positive on the right side of the sail) and how much the
  // cloth flogs, at the three heights of one sail.
  function samples(P,state,env,c,name,side){
    if(c.sailboard){
      const pull=state.motor?.pull?.angle??0,base=pull*(state.motor?.lee||1);
      return heights(P,state,env,c,'main',{}).map(off=>({alpha:base+off,flog:null}));
    }
    const sail=state.sail?.[name];if(!sail)return null;
    const sign=-side,sections=sail.sections;
    if(sections?.length>=3){
      const mid=sections[1].alpha;
      return sections.slice(0,3).map(s=>({alpha:(sail.alpha+(s.alpha-mid))*sign,flog:s.luff??null}));
    }
    return heights(P,state,env,c,name,sail).map(off=>({alpha:(sail.alpha??0)*sign+off,flog:sail.luff>.95?1:null}));
  }
  // One side of a pair, or the yarn on the leech. `past` is how far the angle is
  // past the edge that yarn answers to.
  function yarn(state,past){return {state,amount:clamp(past/(8*D),0,1)};}
  const flogging=(alpha,flog)=>flog==null?1-smooth(1*D,3*D,alpha):smooth(.45,.85,flog);
  function row(id,type,sample,edge,seen,quiet){
    const {alpha,flog}=sample,shaking=flogging(alpha,flog),out={id,type,alpha,flog:shaking};
    const state=quiet??(shaking>.6?'flog':null),under=edge?edge.lo-alpha:-1,over=edge?alpha-edge.hi:-1;
    if(state){
      const one=()=>yarn(state,state==='flog'||state==='aback'?8*D:0);
      if(type==='pair'){out.wind=one();out.lee=one();}else out.trail=one();
    }else if(type==='pair'){
      // On a beat in a fresh wind the windward yarn may dance.
      const dancing=under>-NEAR&&seen.aws>=FRESH&&Math.abs(seen.awa)<CLOSE;
      out.wind=yarn(under>0?'lift':dancing?'unsettled':'stream',under+NEAR);
      out.lee=yarn(over>DEEP?'hang':over>0?'lift':over>-NEAR?'unsettled':'stream',over+NEAR);
    }else{
      // Behind the sail the leech yarn is hidden. The top one may be, part of the time.
      out.trail=yarn(over>0?'hidden':over>-NEAR?'unsettled':'stream',over+NEAR);
    }
    return out;
  }
  // The word of a sail, read off its middle row: 1 haul, -1 ease, 0 leave it,
  // null nothing.
  function wordOf(sail,seen){
    if(seen.quiet||sail.aback)return null;
    const mid=sail.rows.find(r=>r.id==='mid'),one=mid.wind??mid.trail;
    if(one.state==='flog')return Math.abs(seen.awa)<20*D?null:1;
    if(!sail.band)return null;
    if(mid.type==='pair')return mid.wind.state==='lift'?1:mid.lee.state==='lift'||mid.lee.state==='hang'?-1:0;
    return mid.trail.state==='hidden'?-1:sail.front?1:0;
  }
  // The angle span where the yarns of this sail all stream. A sailboard has no
  // guide: its sailor's own best boom angle gives it, as his advice does.
  function boardBand(state,alpha){
    const m=state.motor;if(m?.best==null||!m.rig)return null;
    const boom=Math.abs(m.rig.sheet),best=Math.abs(m.best);
    return {lo:alpha+boom-(best+12*D),hi:alpha+boom-(best-9*D)};
  }
  // What is kept from one look to the next: the side of each sail and its word.
  const memory=()=>({side:{},word:{},band:{}});
  /* `bands` holds {lo,hi} for 'main' and 'jib', as far as they are known. */
  function read(P,state,env,bands={},kept=memory()){
    const c=P.configFor(state);if(!sailing(c)||!state.wind)return null;
    const awa=state.wind.awa||0,aws=state.wind.aws||0;
    const running=Math.abs(awa)>=RUN||state.sail?.flow==='running';
    // A boat on her side, or a sailor off his board: the yarns tell nothing.
    const over=!!state.capsized||c.sailboard&&!!state.motor&&state.motor.act!=='sail'&&state.motor.act!=='tack'&&state.motor.act!=='gybe';
    const seen={awa,aws,quiet:over?'over':aws<LIGHT?'hang':running?'none':null,sails:[]};
    const names=c.jibArea&&!c.sailboard?['jib','main']:['main'];
    for(const name of names){
      if(!raised(state,name))continue;
      // The side the sail is on. The lee yarn is the one on that side.
      const angle=c.sailboard?(state.motor?.lee??0):name==='jib'?state.sail?.jib?.angle??0:state.boom??0;
      const side=c.sailboard&&angle||(Math.abs(angle)>CENTRE?Math.sign(angle):kept.side[name]??(-Math.sign(awa)||1));
      kept.side[name]=side;
      const at=samples(P,state,env,c,name,side);if(!at)continue;
      // Where the forces give no good span, the last one stands, or else the sail's
      // own: from where it starts to draw to where it stalls.
      if(bands[name])kept.band[name]=bands[name];
      const band=(c.sailboard?boardBand(state,at[1].alpha):bands[name]??kept.band[name])??{lo:4*D,hi:c.stallStart??18*D};
      // The wind on the far side of the cloth: she is aback, until it goes over.
      const aback=!c.sailboard&&!running&&side===Math.sign(awa);
      // A yarn keeps the state it had a little past the edge.
      const was=kept.word[name],hold=c.sailboard?0:HOLD;
      const lo=band.lo+(was===1?hold:was===0?-hold:0);
      const edge={lo,hi:Math.max(lo,band.hi+(was===-1?-hold:was===0?hold:0))};
      const quiet=seen.quiet??(aback?'aback':null),front=!!c.jibArea&&name==='main'&&!quiet&&at[1].alpha<edge.lo;
      const rows=[];
      // Pairs sit at the front of the headsail, or of the one sail a boat has.
      if(name==='jib'||names.length===1)at.forEach((s,i)=>rows.push(row(ROWS[i],'pair',s,edge,seen,quiet)));
      if(name==='main')at.forEach((s,i)=>rows.push(row(ROWS[i],'leech',s,edge,seen,quiet)));
      const sail={name,side,windward:side>0?'bagbord':'styrbord',band,aback,front,rows,middle:at[1]};
      sail.word=wordOf(sail,seen);if(sail.word!=null)kept.word[name]=sail.word;else delete kept.word[name];
      seen.sails.push(sail);
    }
    return seen;
  }
  const pick=(seen,name)=>seen?.sails.find(s=>s.name===name)??seen?.sails[0];
  const say=(seen,name)=>pick(seen,name)?.word??null;
  // What the other sail asks for, when the one in hand is content.
  function other(seen,name){
    const mine=pick(seen,name),sail=seen?.sails.find(s=>s!==mine);
    return mine&&sail?.word?(sail.name==='jib'?'Fokken':'Storsejlet')+': '+(sail.word>0?'hal ind':'slæk'):'';
  }
  // The one line of advice, for the sail the sheet key works. `word` is the word
  // the dock stands by; `limit` says the sheet can go no further that way.
  function advice(seen,name,word,{heeled=false,rigid=false,limit=null,turning=false}={}){
    const sail=pick(seen,name);if(!sail)return '';
    const label=name==='jib'?'Forsejl':name==='extra'?'Ekstrasejl':rigid?'Vinge':'Storsejl';
    const forces=word===1?' Sejlets kraft siger: hal ind':word===-1?' Sejlets kraft siger: slæk':'';
    if(seen.quiet==='over')return 'Båden ligger ned: snorene viser intet';
    if(heeled&&word===-1)return 'Båden krænger · slæk lidt';
    if(heeled&&word===0)return 'Båden krænger: hal ikke mere ind';
    if(seen.quiet==='hang')return 'Svag vind: snorene hænger og viser intet.'+forces;
    if(seen.quiet==='none')return 'Platlæns: snorene er ikke til hjælp.'+forces;
    if(limit==='out')return 'Skødet er helt ude: luv, hvis læ skal strømme';
    if(limit==='in')return 'Skødet er helt inde: fald af';
    if(sail.aback)return label+' står bak, til sejlet går over';
    // In a turn the course is the helm's business, and only the sheet is spoken of.
    if(word===1)return label+': hal ind'+(turning?'':', eller fald af');
    if(word===-1)return label+': slæk'+(turning?'':', eller luv');
    if(seen.sails.every(s=>s.rows.every(r=>r.flog>.6)))return 'Alt blafrer: fald af, så sejlet fylder';
    return other(seen,name)||(word===0?'Godt trim':'');
  }
  const api={HEIGHTS,LIGHT,RUN,HOLD,sailing,memory,read,say,other,advice};
  global.TackTellTales=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
