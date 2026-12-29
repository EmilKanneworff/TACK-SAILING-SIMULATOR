/* The water behind a craft that planes. Foam is laid in the foam map along the
   path she has run: the white band from the propellers, the sheets thrown out
   from under the bottom and the two white arms outside them. Spray flies as
   drops. All of it follows the speed, thrust and wetted length of the
   simulation, so nothing is seen where nothing touches the water. */
(function(global){
  'use strict';
  const {clamp,mix,smooth}=global.TackCraftKit,KEEP=6;
  // What the films show of each craft. Two propellers beat a broad, torn band;
  // a jet leaves one narrow stripe that is white all through, and a light hull
  // throws its water higher beside the rider. On shafts the race stays down under
  // the stern and shows as two thin lines, and a shallow V throws its sheets flat
  // and far out from amidships, so smooth dark water lies between them and her.
  const PROPELLERS={slip:4.8,core:q=>null,torn:.8,white:1.15,old:1,swell:1,crests:1,sheet:1,trace:.42,sides:1,rise:1.05,along:0,edge:170,wall:360,lift:0,cloud:760,plume:[1.2,.09,1,.07],quarter:150,kick:.06},
    SHAFTS={...PROPELLERS,core:(q,turn)=>({half:.08+.05*q.drive+.09*Math.pow(q.age,.7)+.30*turn,last:.45+.03*q.V}),torn:.6,white:.85,old:.6,swell:.35,crests:.45,sheet:1.05,trace:.55,sides:.92,rise:.95,along:.10,edge:520,wall:420,cloud:90,plume:[.7,.09,.6,.07],kick:.15,quarter:40,meet:.25,gap:.27,fan:.19,hem:.72,throw:2.4,climb:.55,chine:true,arms:true},
    JET={slip:0,core:(q,turn)=>({half:.30+.05*q.drive+.10*Math.pow(q.age,.7)+.30*turn,last:3.2+.09*q.V}),torn:.10,white:1.1,old:2.2,swell:.42,crests:0,sheet:.62,trace:.80,sides:.42,rise:2.2,along:.26,edge:520,wall:1500,lift:2.2,kick:.15,cloud:620,plume:[.9,.115,.7,.09],quarter:260};
  // A board weighs a tenth of the others. Her fin leaves one thin white line, and
  // low, short sheets come out from under the rails. `full` is the wetted area at
  // which she gives all she has, and `near` keeps the foam close to her.
  const BOARD={...PROPELLERS,slip:0,core:(q,turn)=>({half:.05+.05*Math.pow(q.age,.7)+.16*turn,last:.55+.055*q.V}),torn:.55,white:.95,old:.5,swell:.22,crests:0,sheet:.34,trace:.34,sides:.55,rise:.75,along:.22,edge:300,wall:420,lift:0,cloud:170,plume:[.30,.055,.25,.035],kick:.15,quarter:70,chine:true,throw:.75,climb:.55,hem:.9,full:.55,near:.42};
  // A small inflatable on one 20 hp outboard. Its propeller beats a narrow white
  // band that spreads and fades within a few lengths; the light, short hull
  // throws low sheets close beside the tubes, and the crests that run out from
  // behind her break only a little. `short` puts her drops on her own short hull.
  const TENDER={...PROPELLERS,core:(q,turn)=>({half:.16+.06*q.drive+.30*Math.pow(q.age,.6)+.30*turn,last:.9+.08*q.V}),torn:.75,white:1.1,old:.65,swell:.6,crests:.45,sheet:.65,trace:.34,sides:.75,rise:.8,edge:120,wall:160,cloud:180,plume:[.7,.10,.55,.08],kick:.15,quarter:45,near:.65,hem:.6,short:true};
  // The half angle of the wake behind a hull of waterline L at speed V, as its
  // tangent. Up to Froude .5 it is Kelvin's 19.5°; faster, the longest waves the
  // hull can raise fall ever further inside it: about 1/(2 sqrt(2 pi) Fr)
  // (Rabaud and Moisy, Phys. Rev. Lett. 110, 2013).
  const wakeSlope=(V,L)=>Math.min(Math.tan(Math.asin(1/3)),Math.sqrt(9.81*L)/(2*Math.sqrt(2*Math.PI)*Math.max(.1,Math.abs(V))));
  class FastWater{
    constructor(scene){this.scene=scene;this.look=scene.model.sailboard?BOARD:scene.model.jet?JET:scene.model.shafts?SHAFTS:scene.model.id==='gummi'?TENDER:PROPELLERS;this.path=[];this.struck=[[],[]];this.due=[0,0];this.shed=0;this.turn=0;this.near=0;this.wetness=1;}
    // How hard she is turning, in g: over nought to starboard. The water she
    // leans on is thrown the other way.
    pull(s){return clamp(-(s.omega||0)*Math.hypot(s.vx,s.vy)/9.81,-1,1);}
    random(){this.turn=(this.turn+.61803399)%1;return this.turn;}
    // Where the machinery drives the water: one entry for each stream.
    streams(s){
      const p=this.scene.model.propulsion,m=s.motor||{};
      // A fin has no engine. It is the harder pressed, the more water it tears.
      if(this.scene.model.sailboard){
        const V=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0)),flying=m.foil?clamp(m.lift||0,0,1):0,at=flying>.5?{x:-.55,z:0}:p.positions[0];
        return [{...at,power:smooth(2.6,9,V)*(.45+.55*clamp(Math.abs(m.bite||0)/420,0,1))*(flying>.5?.5:smooth(.01,.08,m.wetArea||0)),wash:0,way:V>2?1:0,angle:0}];
      }
      // Getting under way a propeller slips: it takes hold of only part of the
      // water and beats the rest white. At a steady speed little is left of it.
      const way=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0)),slip=e=>this.look.slip&&(e.rpm||0)>900&&(e.gear||0)>0?smooth(.25,.65,1-way/e.rpm*1000/this.look.slip):0;
      return (m.engines||[]).map((e,i)=>({load:slip(e)*Math.pow(clamp(Math.abs(e.thrust||0)/4200,0,1),.45)*(e.wet??1),x:p.positions[i].x,z:p.positions[i].z,power:Math.pow(clamp(Math.abs(e.thrust||0)/4200,0,1),.45)*(e.wet??1),wash:Math.max(0,e.wash||0),way:(e.gear||0)<0?-1:e.gear?1:0,angle:s.rudder||0}));
    }
    // How white the propellers beat the water behind her, from 0 to 1.
    churn(s){const list=this.streams(s);return smooth(3,9,Math.hypot(s.vx,s.vy))*smooth(.15,.8,s.motor?.wetArea??0)*smooth(.1,.6,list.reduce((sum,q)=>sum+(q.way>0?q.power:0),0)/Math.max(1,list.length));}
    update(scene,s,dt,env){
      if(!(dt>0))return;
      const P=scene.P,a=P.axes(s.theta),V=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy;
      const list=this.streams(s);
      if(scene.model.sailboard)this.splash(scene,s,a,env);this.throwDrops(scene,s,a,V,dt,list,env);
    }
    // The sailor and the rig hit the water each at their own moment and place.
    // How much they throw up depends on how hard they come down: slung over the
    // nose at 20 knots, ten square metres of cloth raise a wall of water.
    splash(scene,s,a,env){
      const m=s.motor||{},F=m.fly,seen=this.fell??={},wind=s.wind||{vx:0,vy:0},fast=smooth(4,12,F?.way||0),on={x:F?(s.vx+F.vx)*.35:0,y:F?(s.vy+F.vy)*.35:0},LAYERS=[[.16,1.5,.34],[.36,1.15,.30],[.66,.85,.23],[1,.55,.13]];
      if(m.act!=='fall'){seen.body=seen.rig=false;return;}
      const crown=(x,y,hit,round,n)=>{
        const h=scene.P.waveHeightAt(x,y,s.time,env),up=clamp(1.0+1.05*hit,1.5,9),out=.8+.46*hit;
        // Most of it goes out low, and only a little of it to the top, so it stays
        // widest at the water and falls together from above.
        for(let i=0;i<round;i++){const e=(i+.5*(round>4))/round*Math.PI*2,cx=Math.cos(e),cy=Math.sin(e);
          for(const [high,far,share] of LAYERS){const uneven=.75+.5*Math.abs(Math.sin(i*2.3+hit*7+high*5));
            scene.shedDrops(s,{x:x+cx*.22,y:y+cy*.22,h:h+.02,vx:cx*out*far+on.x,vy:cy*out*far+on.y,vh:up*high*uneven,ax:wind.vx*.12,ay:wind.vy*.12,strength:clamp(.35+hit*.12,.4,1),heft:.95},n*share/round,.35);}}
        scene.addImpactFoam?.({x,y,height:h,depth:.05,closing:hit,dirX:0,dirY:0,driftX:s.vx*.2,driftY:s.vy*.2,waterX:s.waterX||0,waterY:s.waterY||0,relativeX:0,relativeY:0},s.time,clamp(hit*.35,.5,2));
      };
      if(!seen.body&&F?.wet){seen.body=true;crown(s.x+F.x,s.y+F.y,F.hit||3,9,90+90*(F.hit||3));}
      if(!seen.rig&&(m.rig?.wet||0)>.8){
        seen.rig=true;const B=global.SailingBoard,c=scene.model,f=B.frame(m.rig);
        for(const [high,aft] of [[1.2,.2],[2.3,.1],[3.4,0],[4.3,0],[1.5,1.2],[1.6,1.9]]){const p=scene.P.bodyPoint(s,B.onRig(c,f,high,aft));crown(p.x,p.y,(1.1+.42*high)*(.8+1.1*fast),4,20+80*fast);}
      }
    }
    // The edge where the bottom leaves the water, from the front of the wet part
    // to the stern. Each point throws water aside, most where it first meets.
    edges(scene,s,env,V,lanes){
      const P=scene.P,L=global.PowerboatLines.LINES[scene.model.id],a=P.axes(s.theta),wind=s.wind||{vx:0,vy:0},sway=(s.vx-(s.waterX||0))*a.rx+(s.vy-(s.waterY||0))*a.ry,pull=this.pull(s);
      const age=clamp(s.time-(this.edged??s.time),0,.1),come=scene.spraySheet.along(s),out=[[],[]],stern=L.transom+.3,front=clamp(L.transom+(s.motor?.wetLength||0)+.35,stern+.8,3.9);let led=null;
      for(let i=0;i<=lanes;i++){
        const x=mix(front,stern,i/lanes),k=L.keel(x),c=L.chineY(x),w=L.chineZ(x),hit=P.waterContact(s,{x,y:k,z:0},env);
        // How fast this part of the bottom comes down on the water. The water is
        // squeezed out along the planks, the faster the flatter they are. Where the
        // keel rises towards the bow she also runs down on it with her speed.
        const from=P.bodyPoint(s,{x,y:k,z:0}),sink=(P.waveHeightAt(from.x+s.vx*.04,from.y+s.vy*.04,s.time+.04,env)-P.waveHeightAt(from.x,from.y,s.time,env))/.04-(s.heaveVelocity||0)-(s.pitchRate||0)*x+V*smooth(4,9,V)*smooth(.03,.20,hit.depth)*Math.max(0,(L.keel(x+.1)-L.keel(x-.1))/.2-.04),slope=Math.atan2(c-k,Math.max(.05,w));
        for(const [n,side] of [[0,-1],[1,1]]){
          // Heel puts one chine deeper than the other.
          const deep=hit.depth+side*Math.sin(s.heel||0)*w*.6;if(deep<=.012){out[n].push(null);this.struck[n][i]=null;continue;}
          led??=x;
          const share=clamp(1+side*(sway*.17-pull*1.1),.3,2.1),lead=Math.exp(-Math.max(0,led-x)/2.6),blow=global.SailingSpraySheet.launch({x:side*Math.sin(slope),y:-Math.cos(slope),z:0},{x:sway,y:-sink,z:V},0,w*2),fresh=blow?blow.strength*smooth(.5,1.6,blow.into):0;
          // It keeps coming until the planks are under, about a tenth of a second.
          const held=this.struck[n][i]||={burst:0,out:0,up:0},left=Math.exp(-age/.09);held.burst*=left;held.out*=left;held.up*=left;
          // The chine turns the water outward, so it goes far and not so high. The tube
          // of a RIB holds down what a small wave sends up. When she comes down hard the
          // sheet is out past the tube first, and stands as high as her crew.
          if(fresh>.05){const far=fresh*Math.abs(blow.vx),low=L.tube?mix(.4+.22*Math.abs(blow.vx),blow.vh,smooth(2,4,blow.into)):.6+.34*Math.abs(blow.vx);if(far>held.out)Object.assign(held,{burst:fresh,out:far,up:fresh*Math.min(blow.vh,low)});}
          // On a shallow V the water runs out under the planks and leaves at the chine.
          // The tube of a RIB lies above it and sends a burst out from its own side.
          // The tubes of a small inflatable lie in the water along the whole floor, so all
          // that leaves her leaves from outside them.
          const wet=this.look.chine?1:Math.min(1,deep/Math.max(.05,c-k)*1.4),rim=w*wet+.03,z=side*(L.tube?.openAft?Math.max(rim,scene.halfBeamAt(x))+.02:L.tube?mix(rim,Math.max(rim,scene.halfBeamAt(x)),smooth(.1,.5,held.burst)):rim),at=P.bodyPoint(s,{x,y:mix(k,c,wet),z}),level=P.waveHeightAt(at.x,at.y,s.time,env);
          const burst=held.burst,push=Math.max((.12+.115*V)*share*(.35+.65*lead)*(this.look.throw||1),held.out),rise=(.35+.062*V)*share*(.30+.70*lead)*(this.look.climb||1);
          out[n].push({x:at.x,y:at.y,h:Math.max(level,at.z)+.02,vx:s.vx*.16+a.rx*side*push,vy:s.vy*.16+a.ry*side*push,vh:Math.max(rise,held.up),jump:held.up,ax:wind.vx*.1,ay:wind.vy*.1,
            u:come*.9+x*.4,v:x*.9+side*4,strength:clamp(smooth(3.5,11,V)*(this.look.chine?1.15*smooth(.38,.80,lead):.30+.75*lead)*share+burst,0,1),burst,far:held.out*.8,torn:1.7*burst,open:true});
        }
      }
      this.edged=s.time;return out;
    }
    // Torn water that leaves the bottom, the transom and the propellers.
    throwDrops(scene,s,a,V,dt,list,env){
      if(!scene.foamPoints?.visible)return;
      const low=scene.quality==='low',own=!scene.isRemoteActor;
      if(own&&V>3.2){const sides=this.edges(scene,s,env,V,low?6:12);this.last=sides;
        sides.forEach((threads,i)=>scene.spraySheet.weave('craft'+i,s.time,threads,{interval:.036,life:.62}));}
      this.shed+=dt;const step=low?.08:.04;if(this.shed<step)return;
      const elapsed=Math.min(.12,this.shed),wet=clamp((s.motor?.wetArea??2)/(this.look.full??2.2),0,1),fast=smooth(5,17,V)*wet;this.shed=0;
      const wind=s.wind||{vx:0,vy:0},stern=scene.model.hullSections[0][0],half=scene.halfBeamAt(stern),many=scene.isRemoteActor?.4:1;
      if(own&&V>3.2)for(const threads of this.last)for(const p of threads)if(p?.strength>.06)scene.shedDrops(s,{...p,drops:!this.look.arms,vx:p.vx+s.vx*this.look.along,vy:p.vy+s.vy*this.look.along,vh:p.jump<p.vh?p.vh*this.look.rise:p.vh},((low?52:this.look.edge)*p.strength+(low?90:420)*p.burst)*elapsed,.45,elapsed);
      if(fast<.03&&!list.some(q=>q.load>.1))return;
      for(const q of list){
        const power=Math.max(q.power*fast,.42*(q.load||0)*smooth(1.8,4.5,V)*Math.sqrt(wet));if(power<.03)continue;
        const at=scene.P.bodyPoint(s,{x:q.x-.25,y:0,z:q.z}),h=scene.P.waveHeightAt(at.x,at.y,s.time,env);
        // Behind a fin at speed the water is torn to mist, and the wind takes it
        // with it to leeward.
        if(this.look===BOARD){const mist=.9*q.power*smooth(5.5,12,V)*Math.sqrt(wet);if(mist>.05)scene.emitStrutPlume(s,{x:at.x,y:at.y,height:h},.40*V,mist*many,elapsed,wind,low);}
        // Blades near the surface throw a low fan up and aft.
        // The faster she goes, the more of it hangs as a white cloud.
        const cloud=power*(.35+1.3*smooth(13,26,V));
        const [r0,r1,s0,s1]=this.look.plume;
        for(const [rise,aside,share] of [[r0+r1*V,0,.6],[s0+s1*V,.9,.25],[s0+s1*V,-.9,.25]])
          scene.shedDrops(s,{x:at.x,y:at.y,h:h+.05,vx:a.fx*V*.10+a.rx*aside*(1+.04*V),vy:a.fy*V*.10+a.ry*aside*(1+.04*V),vh:rise,ax:wind.vx*.12,ay:wind.vy*.12,strength:Math.min(1,power*1.15),drops:true},(low?90:this.look.cloud)*many*cloud*share*elapsed,.6,elapsed);
      }
      // The rooster tail: a narrow plume of small torn puffs and loose drops,
      // kept small because every puff it covers the picture with is drawn over
      // the others. It pulses as the blades come round.
      if(own)for(const [i,e] of list.entries()){const q=this.tail(s,V,i);if(!q||q.strength<.04)continue;
        const at=scene.P.bodyPoint(s,{x:e.x-.35,y:0,z:e.z}),h=scene.P.waveHeightAt(at.x,at.y,s.time,env),jag=1+.11*Math.sin(s.time*23+i*2)+.08*Math.sin(s.time*41+i*5);
        for(const [share,drops] of [[.55,false],[.8,false],[1,false],[1.08,true]]){const aside=(this.random()-.5)*(.25+.6*q.up);
          scene.shedDrops(s,{x:at.x,y:at.y,h:h+.05,vx:s.vx*.5+a.rx*aside,vy:s.vy*.5+a.ry*aside,vh:q.vh*share*jag,ax:wind.vx*.12,ay:wind.vy*.12,strength:clamp(q.strength,0,1),heft:.8,drops,fall:12,life:1.1},(low?50:170)*(drops?5:1)*many*q.strength*elapsed,.4,elapsed);}}
      // In a turn a wall of white water leaves her outer quarter.
      const pull=this.pull(s),hard=smooth(.15,.6,Math.abs(pull))*smooth(2.5,6,V)*wet;
      if(hard>.03){const side=-Math.sign(pull);
        for(const x of this.look===JET||this.look.short?[stern+.1,stern+.6,stern+1.1]:[stern+.2,stern+1.3,stern+2.4]){const at=scene.P.bodyPoint(s,{x,y:0,z:side*half*.95}),h=scene.P.waveHeightAt(at.x,at.y,s.time,env),out=2.2+.22*V;
          scene.shedDrops(s,{x:at.x,y:at.y,h:h+.05,vx:s.vx*.25+a.rx*side*out,vy:s.vy*.25+a.ry*side*out,vh:1.6+.10*V+this.look.lift,ax:wind.vx*.12,ay:wind.vy*.12,strength:hard,drops:true},(low?50:this.look.wall)*many*hard*elapsed,1,elapsed);}}
      for(const side of [-1,1]){
        const at=scene.P.bodyPoint(s,{x:stern+.1,y:0,z:side*half*.70}),h=scene.P.waveHeightAt(at.x,at.y,s.time,env);
        scene.shedDrops(s,{x:at.x,y:at.y,h,vx:a.fx*V*.12+a.rx*side*1.2,vy:a.fy*V*.12+a.ry*side*1.2,vh:.9+this.look.kick*V,ax:wind.vx*.12,ay:wind.vy*.12,strength:.7*fast,drops:true},(low?20:this.look.quarter)*many*fast*(.3+smooth(13,26,V))*elapsed,.7,elapsed);
      }
    }
    // The rooster tail. Trimmed out, the propeller runs near the surface and
    // points its wash up astern, so the water it takes rises behind her; trimmed
    // in, it stays flat and low. A propeller on shafts cannot be trimmed, and
    // one that is out of the water, or slow, throws nothing.
    tail(s,V,i){
      const c=this.scene.model,t=c.propulsion.trim,e=s.motor?.engines?.[i];
      if(c.shafts||c.sailboard||!e||!(t?.out>1)||(e.gear||0)<=0)return null;
      const up=smooth(1,t.out,(s.motor.trim||0)*180/Math.PI),power=smooth(1800,4200,Math.abs(e.rpm||0))*smooth(.05,.45,e.under??e.wet??1)*smooth(6,15,V);
      // Metres a second upwards: 5 carries the top of the tail some 1.2 m high.
      return {up,power,vh:.5+.04*V+5*up*smooth(6,16,V),strength:power*(.25+.75*up)};
    }
    // Metres the sheet has run out from her side.
    reach(q){return .3+Math.min(1,1.6*Math.abs(q.pull))*(2.2+.11*q.V)*2.4*this.look.sheet*(1-Math.exp(-(q.age+.12)/.8));}
    // Called by the foam map, once for each picture it keeps.
    lay(map,actor,s,fx,dt){
      const m=actor.model,P=actor.P||this.scene.P,a=P.axes(s.theta),D=map.drift,stern=m.hullSections[0][0],stem=m.hullSections.at(-1)[0];
      const V=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy,sway=(s.vx-(s.waterX||0))*a.rx+(s.vy-(s.waterY||0))*a.ry,motor=s.motor||{},upright=smooth(1.2,.6,Math.abs(s.heel||0));
      const place=(x,z)=>({x:s.x+x*a.fx+z*a.rx-D.x,z:-(s.y+x*a.fy+z*a.ry)-D.z}),w=x=>actor.halfBeamAt(clamp(x,stern,stem));
      const list=this.streams(s),drive=list.reduce((q,e)=>q+e.power,0)/Math.max(1,list.length),load=list.reduce((q,e)=>q+(e.load||0),0)/Math.max(1,list.length),wet=Math.max(clamp((motor.wetArea??3)/(this.look.full??1.6),0,1),motor.foil?.35*(motor.lift||0):0)*upright,near=this.look.near??1;
      // Up on its foil the board is clear of the water. The foil mast's thin line is
      // drawn with the foilers' lines, so nothing is laid in the foam map.
      if(m.sailboard&&motor.foil&&(motor.lift||0)>.5){this.path.length=0;return;}
      const now=place(stern-.35,0),last=this.path[0];
      if(last&&(Math.hypot(now.x-last.x,now.z-last.z)>4||s.time<last.t))this.path.length=0;
      const pull=this.pull(s);
      this.path.unshift({...now,rx:a.rx,rz:-a.ry,t:s.time,V,sway,wet,drive,pull,load});
      while(this.path.length>2&&s.time-this.path.at(-1).t>KEEP)this.path.pop();
      const plane=smooth(5.5,11,V),fast=smooth(11,24,V),semi=smooth(1.6,4.8,V),t=s.time;
      const quarter=stern+.25*(stem-stern),slope=V=>wakeSlope(V,m.referenceWaterline??m.length*.91),arm=(d,V)=>w(quarter)*.92+.2+d*slope(V);
      if(V>.4){
        // Rows along the path she has run, close together near the stern.
        const rows=[];let next=0;
        for(const q of this.path){const age=t-q.t;if(age>=next-1e-4){rows.push({...q,age});next=age+.03+.07*age;}}
        if(rows.length>1){
          const strip=(centre,half,amount,torn=1,inner=-1)=>map.band(rows.map(q=>{const c=centre(q),h=half(q);return {a:{x:q.x+q.rx*(c-h),z:q.z+q.rz*(c-h)},b:{x:q.x+q.rx*(c+h),z:q.z+q.rz*(c+h)},amount:amount(q)};}),torn,inner);
          const beat=(q,k)=>.80+.20*Math.sin(q.t*7.1+k)*Math.sin(q.t*3.3+2*k);
          // The breadth she has pressed smooth, and the churned strip in it.
          const turn=q=>Math.min(1.4,Math.abs(q.sway)*.22+Math.abs(q.pull)*1.1);
          strip(()=>0,q=>w(stern)*.95+.5*q.age,q=>[0,0,.32*semi*q.wet*Math.exp(-q.age/1.0),semi*q.wet],0);
          // Leaning on the water in a turn she throws it out as a broad white sheet.
          strip(q=>-Math.sign(q.pull)*(w(stern)*.7+.5*this.reach(q)*near),q=>.5*this.reach(q)*near,q=>{
            const p=q.wet*smooth(.10,.40,Math.abs(q.pull))*smooth(2.5,5.5,q.V)*beat(q,9);return [1.35*this.look.swell*p*Math.exp(-q.age/3),.6*this.look.old*p*Math.exp(-q.age/4),1.2*this.look.swell*p*Math.exp(-q.age/6),0];},1.05);
          // Two streams that run together a short way behind her into one band.
          const core=q=>this.look.core(q,turn(q));
          for(const [i,e] of list.entries())if(e.way>0)strip(q=>e.z*(1-(this.look.meet??.62)*smooth(0,.45,q.age)),q=>core(q)?.half??.15+.09*q.drive+(.46*Math.pow(q.age,.55)+.5*turn(q))*(.45+.55*plane)+q.load*(.10+.16*Math.sqrt(q.age)),q=>{
            const p=q.wet*smooth(.06,.62,q.drive)*smooth(1.2,4.5,q.V)*(.90+.10*beat(q,i));// It holds its white longer the faster she goes and the harder she turns.
            const last=(core(q)?.last??.75+.05*q.V+3*Math.abs(q.pull)+turn(q))+1.1*q.load;return [this.look.white*p*Math.exp(-q.age/last),(.26+.72*fast+.5*q.load)*this.look.old*p,.95*this.look.swell*p*Math.exp(-q.age/2.4),0];},this.look.torn);
          // Where the hollow behind the transom closes, two crests run out from
          // the middle and break as they go. They leave little: what lies between
          // them and the band is dark water.
          const k=this.look.crests,gap=this.look.gap||0,fan=this.look.fan||0,run=clamp((motor.wetLength??6)+.25,0,6);
          if(k)for(const side of [-1,1])strip(q=>{const d=Math.max(0,q.age*Math.max(3,q.V)-.8-.10*q.V)/Math.max(3,q.V);return side*(.12+3.7*d-.32*d*d);},q=>.24+.12*Math.sqrt(q.age)+.006*q.V,q=>{
            const d=smooth(.5+.06*q.V,1.6+.16*q.V,q.age*q.V),p=q.wet*d*smooth(3.6,9,q.V)*(.70+.30*q.drive)*beat(q,side+5)*Math.exp(-q.age/3.2);return [.98*k*p,.03*p,.30*p,0];},.8);
          // What the sheets beside her leave as they fall behind.
          // On the V8 the outer white lies along the two arms of her wake: it
          // leaves her at the aft quarter and spreads at the angle her speed
          // gives, ragged and ever thinner towards the outer edge.
          if(this.look.arms)for(const side of [-1,1]){
            const behind=q=>q.V*q.age+quarter-(stern-.35),half=q=>(.20+.11*Math.sqrt(behind(q)))*(1+.18*Math.sin(q.t*11.3+side)+.14*Math.sin(q.t*5.9+2*side));
            const lit=q=>q.wet*(.42*smooth(2.2,5.5,q.V)+.45*smooth(6,14,q.V))*clamp(1+side*q.sway*.17,.4,1.7)*beat(q,side+3);
            for(const [out,wide,share] of [[0,1,1],[1.1,2.1,.42]])
              strip(q=>side*(arm(behind(q),q.V)+out*half(q)),q=>wide*half(q),q=>{
                const p=share*lit(q),b=this.look.sides;return [.85*b*p*Math.exp(-q.age/this.look.trace),.10*b*p*Math.exp(-q.age/.7),.60*b*p*Math.exp(-q.age/.7),0];},1.6);
          }else for(const side of [-1,1]){
            const share=q=>clamp(1+side*q.sway*.17,.4,1.7);
            strip(q=>side*(w(stern)*.80+(.42+.026*q.V*share(q)+.55*q.age)*near+(gap+.5*fan)*run*smooth(4,11,q.V)*share(q)),q=>(.28+.013*q.V+.14*Math.sqrt(q.age))*near+.5*fan*run*smooth(4,11,q.V),q=>{
              const p=q.wet*(.42*smooth(2.2,5.5,q.V)+.45*smooth(6,14,q.V))*share(q)*beat(q,side+3);const b=this.look.sides;return [.85*b*p*Math.exp(-q.age/this.look.trace),.10*b*p*Math.exp(-q.age/.7),.60*b*p*Math.exp(-q.age/.7),0];},1.3);
          }
        }
        // Under the sheets beside the hull, from where the bottom meets the sea.
        const front=this.look.arms?quarter:clamp(stern+(motor.wetLength??6)+.25,stern+.6,stem-.3),white=wet*(.30*smooth(1.8,4.5,V)+.62*plane)*(this.look.hem||1);
        if(white>.02)for(const side of [-1,1]){
          const share=clamp(1+side*sway*.17,.4,1.7),out=(.25+.042*V)*share*near,q=[];
          for(let i=0;i<=8;i++){const u=i/8,x=mix(front,stern-.35,u),d=front-x,beat=1+.18*Math.sin(t*9.1+side+8*u)+.10*Math.sin(t*15.7+5*u),hull=Math.min(w(x),1.35)*mix(.45,.80,smooth(0,.35,u));
            const power=white*share*(this.look.gap?mix(Math.min(1,.25+2.2*u),smooth(.30,.70,u),plane):Math.min(1,.25+2.2*u))*(.8+.2*beat),leave=(this.look.gap||0)*d*plane*share;
            q.push({a:place(x,side*(hull-.10+leave)),b:place(x-.12*d,side*(hull+.12+leave+(this.look.fan||0)*d*plane*share+out*(1-Math.exp(-d/1.7))*beat)),amount:[Math.min(1,power),.08*power,.8*power,0]});}
          if(!this.look.arms){map.band(q,1.1,-.35);continue;}
          // Her arms begin here, out of nothing, and join the strips astern.
          map.band(Array.from({length:9},(_,i)=>{const u=i/8,x=mix(quarter,stern-.35,u),d=quarter-x,at=arm(d,V),half=.20+.11*Math.sqrt(d);
            const power=white*share*smooth(0,.7,u)*(1+.2*Math.sin(t*9.1+side+8*u));
            return {a:place(x,side*(at-half)),b:place(x,side*(at+half)),amount:[Math.min(1,power),.08*power,.8*power,0]};}),1.6);
        }
      }
    }
    dispose(){this.path.length=0;}
  }
  FastWater.wakeSlope=wakeSlope;
  global.TackFastWater=FastWater;
})(globalThis);
