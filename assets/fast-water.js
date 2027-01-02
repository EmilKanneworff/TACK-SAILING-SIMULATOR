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
  const PROPELLERS={slip:4.8,core:q=>null,torn:.8,white:1.15,old:1,swell:1,crests:1,sheet:1,trace:.42,sides:1,rise:1.05,along:0,edge:170,wall:360,lift:0,cloud:760,plume:[1.2,.09,1,.07],quarter:150,kick:.06,
    // Planing, what she throws lands as two white arms. `trace`: seconds they
    // hold, `lace`: how much old foam they leave, `core` and `crests`: how much
    // of the band and the middle crests is left, so dark furrows lie between;
    // `spread` and `wide`: how far out and how broad the arms lie.
    rails:{trace:1.7,lace:.46,core:.25,crests:.2,spread:1.35,wide:.9,spray:260,lit:.55,white:1.1,torn:1.4,rise:1.9}},
    SHAFTS={...PROPELLERS,rails:{trace:1.4,lace:.5,core:.7,crests:.7,spread:1.2,wide:.95,spray:200,lit:.55,white:1.1,torn:1.4,rise:1.6},core:(q,turn)=>({half:.08+.05*q.drive+.09*Math.pow(q.age,.7)+.30*turn,last:.45+.03*q.V}),torn:.6,white:.85,old:.6,swell:.35,crests:.45,sheet:1.05,trace:.55,sides:.92,rise:.95,along:.10,edge:520,wall:420,cloud:90,plume:[.7,.09,.6,.07],kick:.15,quarter:40,meet:.25,gap:.27,fan:.19,hem:.72,throw:2.4,climb:.55,chine:true,arms:true},
    JET={rails:null,slip:0,core:(q,turn)=>({half:.30+.05*q.drive+.10*Math.pow(q.age,.7)+.30*turn,last:3.2+.09*q.V}),torn:.10,white:1.1,old:2.2,swell:.42,crests:0,sheet:.62,trace:.80,sides:.42,rise:2.2,along:.26,edge:520,wall:1500,lift:2.2,kick:.15,cloud:620,plume:[.9,.115,.7,.09],quarter:260};
  // Low keeps the arms as thin as they were, and only where a craft had them:
  // longer lasting foam and more of it in the air cost frames there.
  const THIN={lace:.10,core:1,crests:1,spread:1,wide:1,lit:.45,white:.85,torn:1.6,fade:.7};
  const railsOf=(look,low)=>!low?look.rails:look.arms?{...THIN,trace:look.trace}:null;
  // A board weighs a tenth of the others. Her fin leaves one thin white line, and
  // low, short sheets come out from under the rails. `full` is the wetted area at
  // which she gives all she has, and `near` keeps the foam close to her.
  const BOARD={...PROPELLERS,rails:null,slip:0,core:(q,turn)=>({half:.05+.05*Math.pow(q.age,.7)+.16*turn,last:.55+.055*q.V}),torn:.55,white:.95,old:.5,swell:.22,crests:0,sheet:.34,trace:.34,sides:.55,rise:.75,along:.22,edge:300,wall:420,lift:0,cloud:170,plume:[.30,.055,.25,.035],kick:.15,quarter:70,chine:true,throw:.75,climb:.55,hem:.9,full:.55,near:.42};
  // A small inflatable on one 20 hp outboard. Its propeller beats a narrow white
  // band that spreads and fades within a few lengths; the light, short hull
  // throws low sheets close beside the tubes, and the crests that run out from
  // behind her break only a little. `short` puts her drops on her own short hull.
  const TENDER={...PROPELLERS,rails:null,core:(q,turn)=>({half:.16+.06*q.drive+.30*Math.pow(q.age,.6)+.30*turn,last:.9+.08*q.V}),torn:.75,white:1.1,old:.65,swell:.6,crests:.45,sheet:.65,trace:.34,sides:.75,rise:.8,edge:120,wall:160,cloud:180,plume:[.7,.10,.55,.08],kick:.15,quarter:45,near:.65,hem:.6,short:true};
  // The half angle of the wake behind a hull of waterline L at speed V, as its
  // tangent. Up to Froude .5 it is Kelvin's 19.5°; faster, the longest waves the
  // hull can raise fall ever further inside it: about 1/(2 sqrt(2 pi) Fr)
  // (Rabaud and Moisy, Phys. Rev. Lett. 110, 2013).
  // How long a sheet of thrown water holds together. It runs out to about a
  // hull's length behind her and then is drops: held longer, it stood at speed
  // as two long, straight, white rods behind the transom.
  const sheetLife=(V,length)=>clamp(.75*length/Math.max(1,Math.abs(V)),.12,.62);
  // It leaves her in gouts, never the same twice: how much of the water there is
  // at this thread at this moment, and how far it flies. Both from 0 to 1.
  const gout=(moment,thread,salt)=>{const q=Math.sin(moment*12.9898+thread*78.233+salt*37.719)*43758.5453;return q-Math.floor(q);};
  function ragged(threads,time,salt,V){
    // One gout lasts as long as one row of the sheet or two.
    const moment=Math.floor(time/.05),torn=smooth(6,14,V);
    return threads.map((p,i)=>{if(!p)return p;const a=gout(moment,i>>1,salt),b=gout(moment,i>>1,salt+5),far=1+torn*(b-.5)*.8;
      return {...p,vx:p.vx*far,vy:p.vy*far,vh:p.vh*(1+torn*(a-.5)*.9),strength:p.strength*(1-torn*.8*(1-smooth(.15,.75,a)))};});
  }
  const wakeSlope=(V,L)=>Math.min(Math.tan(Math.asin(1/3)),Math.sqrt(9.81*L)/(2*Math.sqrt(2*Math.PI)*Math.max(.1,Math.abs(V))));
  class FastWater{
    constructor(scene){this.scene=scene;this.look=scene.model.sailboard?BOARD:scene.model.jet?JET:scene.model.shafts?SHAFTS:global.SailingBoatCards.form(scene.model).tender?TENDER:PROPELLERS;this.path=[];this.struck=[[],[]];this.due=[0,0];this.shed=0;this.turn=0;this.near=0;this.wetness=1;}
    // How hard she is turning, in g: over nought to starboard. The water she
    // leans on is thrown the other way.
    pull(s){return clamp(-(s.omega||0)*Math.hypot(s.vx,s.vy)/9.81,-1,1);}
    random(){this.turn=(this.turn+.61803399)%1;return this.turn;}
    // How far out from the middle the arm of her wake lies, `d` metres behind
    // where it leaves her aft quarter.
    armAt(m,d,V){
      const q=m.hullSections,stern=q[0][0],quarter=stern+.25*(q.at(-1)[0]-stern);
      return this.scene.halfBeamAt(quarter)*.92+.2+(d+quarter-(stern-.35))*(this.look.rails?.spread??1)*wakeSlope(V,m.referenceWaterline??m.length*.91);
    }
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
      // With her engine stopped each motor is still there, and drives nothing.
      const dead=global.SailingPropWash?.running(s)===false;
      return (m.engines||[]).map((e,i)=>dead?{x:p.positions[i].x,z:p.positions[i].z,load:0,power:0,wash:0,way:0,angle:s.rudder||0}:({load:slip(e)*Math.pow(clamp(Math.abs(e.thrust||0)/4200,0,1),.45)*(e.wet??1),x:p.positions[i].x,z:p.positions[i].z,power:Math.pow(clamp(Math.abs(e.thrust||0)/4200,0,1),.45)*(e.wet??1),wash:Math.max(0,e.wash||0),way:(e.gear||0)<0?-1:e.gear?1:0,angle:s.rudder||0}));
    }
    // How white the propellers beat the water behind her, from 0 to 1.
    churn(s){const list=this.streams(s);return smooth(3,9,Math.hypot(s.vx,s.vy))*smooth(.15,.8,s.motor?.wetArea??0)*smooth(.1,.6,list.reduce((sum,q)=>sum+(q.way>0?q.power:0),0)/Math.max(1,list.length));}
    update(scene,s,dt,env){
      if(!(dt>0))return;
      const P=scene.P,a=P.axes(s.theta),V=(s.vx-(s.waterX||0))*a.fx+(s.vy-(s.waterY||0))*a.fy;
      const list=this.streams(s);
      if(scene.model.sailboard)this.splash(scene,s,a,env);this.throwDrops(scene,s,a,V,dt,list,env);
      if(!scene.isRemoteActor){this.plume(scene,s,a,V,dt,list,env);this.ridgeSpray(scene,s,dt,env);}
    }
    // Drops torn from the top of the ridge behind her, where it stands highest.
    // Low throws none: drops cost frames there.
    ridgeSpray(scene,s,dt,env){
      if(scene.quality==='low'||!scene.shedDrops)return;
      const ridge=scene.hullWater?.ridges?.find(r=>r.state===s);
      this.torn=(this.torn||0)+dt;if(!ridge||this.torn<.04)return;
      const elapsed=Math.min(.1,this.torn),V=Math.hypot(s.vx,s.vy),wind=s.wind||{vx:0,vy:0},random=()=>scene.sprayRandom();this.torn=0;
      for(let i=1;i<5;i++){
        const p=ridge.points[i],q=ridge.points[i+1];
        for(let n=Math.round(700*p.height*smooth(6,16,V)*elapsed/i+random()*.6);n>0;n--){
          const u=random(),x=mix(p.x,q.x,u),y=mix(p.y,q.y,u),h=mix(p.height,q.height,u),born=scene.spray.length;
          scene.shedDrops(s,{x:x+(random()-.5)*p.wide,y:y+(random()-.5)*p.wide,h:scene.P.waveHeightAt(x,y,s.time,env)+h*.9,
            vx:s.vx*.12+(random()-.5)*1.6,vy:s.vy*.12+(random()-.5)*1.6,vh:.8+random()*2.2*Math.min(1,h*2),ax:wind.vx*.12,ay:wind.vy*.12,strength:.8,drops:true,life:.25+.3*random()},1,.6,elapsed);
          for(let k=born;k<scene.spray.length;k++){const drop=scene.spray[k];drop.size=.12+.33*random();drop.alpha=.6+.3*random();}
        }
      }
      // The wall of the outer arm in a turn tears off a higher curtain, outward.
      for(let i=1;i<7;i++){
        const p=ridge.points[i],q=ridge.points[i+1],len=Math.max(.1,Math.hypot(q.x-p.x,q.y-p.y)),nx=(q.y-p.y)/len,ny=-(q.x-p.x)/len;
        for(let n=Math.round(520*p.wall*smooth(6,16,V)*elapsed*Math.sqrt(len)/2+random()*.5);n>0;n--){
          const u=random(),offset=mix(p.offset,q.offset,u),wall=mix(p.wall,q.wall,u),out=Math.sign(offset)*(1+2*random()),
            x=mix(p.x,q.x,u)+nx*offset,y=mix(p.y,q.y,u)+ny*offset,born=scene.spray.length;
          scene.shedDrops(s,{x,y,h:scene.P.waveHeightAt(x,y,s.time,env)+wall*(.5+.6*random()),
            vx:s.vx*.12+nx*out,vy:s.vy*.12+ny*out,vh:1+random()*3*Math.min(1,wall),ax:wind.vx*.12,ay:wind.vy*.12,strength:.8,drops:true,life:.3+.4*random()},1,.5,elapsed);
          for(let k=born;k<scene.spray.length;k++){const drop=scene.spray[k];drop.size=.15+.4*random();drop.alpha=.55+.35*random();}
        }
      }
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
      // The lines are one hull's. A catamaran throws from the outer side of each
      // of hers: nothing leaves the empty air of the tunnel.
      const off=Math.max(0,...(scene.model.hullOffsets||[0]).map(Math.abs));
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
          const wet=this.look.chine?1:Math.min(1,deep/Math.max(.05,c-k)*1.4),rim=w*wet+.03,z=side*(L.tube?.openAft?Math.max(rim,scene.halfBeamAt(x))+.02:L.tube?mix(rim,Math.max(rim,scene.halfBeamAt(x)),smooth(.1,.5,held.burst)):rim),at=P.bodyPoint(s,{x,y:mix(k,c,wet),z:z+side*off}),level=P.waveHeightAt(at.x,at.y,s.time,env);
          const burst=held.burst,push=Math.max((.12+.115*V)*share*(.35+.65*lead)*(this.look.throw||1),held.out),rise=(.35+.062*V)*share*(.30+.70*lead)*(this.look.climb||1);
          out[n].push({x:at.x,y:at.y,h:Math.max(level,at.z)+.02,vx:s.vx*.16+a.rx*side*push,vy:s.vy*.16+a.ry*side*push,vh:Math.max(rise,held.up),jump:held.up,ax:wind.vx*.1,ay:wind.vy*.1,
            u:come*.9+x*.4,v:x*.9+side*4,strength:clamp(smooth(3.5,11,V)*(this.look.chine?1.15*smooth(.38,.80,lead):.30+.75*lead)*share+burst,0,1),burst,far:held.out*.8,torn:1.7*burst,open:true});
        }
      }
      this.edged=s.time;return out;
    }
    // Torn water that leaves the bottom, the transom and the propellers.
    throwDrops(scene,s,a,V,dt,list,env){
      // Past 66 knots a sheet is drawn out into thin straight lines over the
      // wake: the water is torn to drops instead.
      const held=1-smooth(34,37,V),thinned=threads=>held<1?threads.map(p=>p&&{...p,strength:p.strength*held}):threads;
      if(!scene.foamPoints?.visible)return;
      const low=scene.quality==='low',own=!scene.isRemoteActor;
      if(own&&V>3.2){const sides=this.edges(scene,s,env,V,low?6:12);this.last=sides;
        const life=sheetLife(V,scene.model.length);
        if(this.look!==TENDER)sides.forEach((threads,i)=>scene.spraySheet.weave('craft'+i,s.time,ragged(thinned(threads),s.time,i,V),{interval:.036,life}));}
      this.shed+=dt;const step=low?.08:.04;if(this.shed<step)return;
      const elapsed=Math.min(.12,this.shed);
      if(own)this.lipSpray(scene,s,elapsed,env,low);
      const wet=clamp((s.motor?.wetArea??2)/(this.look.full??2.2),0,1),fast=smooth(5,17,V)*wet;this.shed=0;
      const wind=s.wind||{vx:0,vy:0},stern=scene.model.hullSections[0][0],half=scene.halfBeamAt(stern),many=scene.isRemoteActor?.4:1;
      if(own&&V>3.2)for(const threads of this.last)for(const p of threads)if(p?.strength>.06)scene.shedDrops(s,{...p,drops:!this.look.arms,vx:p.vx+s.vx*this.look.along,vy:p.vy+s.vy*this.look.along,vh:p.jump<p.vh?p.vh*((!low&&this.look.rails?.rise)||this.look.rise):p.vh},((low?52:this.look.edge)*p.strength+(low?90:420)*p.burst)*elapsed,.45,elapsed);
      // Where the arms of her wake land the water still leaps: a low, ragged row
      // of drops along both edges for some boat lengths. Low goes without.
      const R=this.look.rails;
      if(own&&R&&!low&&this.path.length>2){
        const model=scene.model,behind=q=>q.V*(s.time-q.t);
        let fresh=1;while(fresh<this.path.length&&s.time-this.path[fresh].t<1.1)fresh++;
        for(const side of [-1,1]){
          let n=R.spray*wet*elapsed;
          for(;n>0;n--){
            if(n<1&&scene.sprayRandom()>n)break;
            const q=this.path[1+Math.floor(scene.sprayRandom()**1.3*(fresh-1))];if(!q)continue;
            const force=smooth(6,14,q.V)*(1-(s.time-q.t)/1.1);if(force<.05)continue;
            const out=this.armAt(model,behind(q),q.V)+(scene.sprayRandom()-.4)*.5,x=q.wx+q.rx*side*out,y=q.wy-q.rz*side*out,up=(2.4+3.4*scene.sprayRandom()**2)*force,aside=side*(.4+1.4*scene.sprayRandom());
            const born=scene.spray.length;
            scene.shedDrops(s,{x,y,h:scene.P.waveHeightAt(x,y,s.time,env),vx:q.rx*aside,vy:-q.rz*aside,vh:up,ax:wind.vx*.12,ay:wind.vy*.12,strength:.9*force,drops:true,life:.8},1,.6,elapsed);
            // Every third is a clot of torn water, which is what the eye sees.
            for(let k=born;k<scene.spray.length;k++){const d=scene.spray[k];if(scene.sprayRandom()<.5){d.size=.55+.6*scene.sprayRandom();d.grow=.7;d.alpha=.35*force+.65;d.seed=-Math.abs(d.seed)-.1;}else d.size*=2.2;}
          }
        }
      }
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
      // Loose drops round the rooster tail. Its white body is drawn by plume().
      if(own&&this.arches(list).length<2)for(const [i,e] of list.entries()){const q=this.tail(s,V,i);if(!q||q.strength<.04)continue;
        const at=scene.P.bodyPoint(s,{x:e.x-.35,y:0,z:e.z}),h=scene.P.waveHeightAt(at.x,at.y,s.time,env),aside=(this.random()-.5)*(.4+1.4*q.up),grow=this.grow(V);
        scene.shedDrops(s,{x:at.x,y:at.y,h:h+.05,vx:s.vx*.5+a.rx*aside,vy:s.vy*.5+a.ry*aside,vh:q.vh*Math.sqrt(grow)*(.6+.5*this.random()),ax:wind.vx*.12,ay:wind.vy*.12,strength:clamp(q.strength,0,1),drops:true,life:1.4},(low?90:320)*grow*many*q.strength*elapsed,.5,elapsed);}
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
    // A surf wave throws white water up along its lip: drops, and puffs of the
    // air and water they break into.
    lipSpray(scene,s,elapsed,env,low){
      const wave=global.SailingHullWater?.surf.of({main:s})[0];if(!wave)return;
      const [ax,az,cos,sin]=wave.at,[half,high,,side]=wave.size,tall=clamp(high/1.4,0,1);if(tall<.15)return;
      const wind=s.wind||{vx:0,vy:0};
      for(const one of side?[side]:[-1,1])for(let n=(low?8:24)*tall*elapsed*12;scene.sprayRandom()<n;n--){
        const d=1.3+8.5*scene.sprayRandom()**1.6,lat=one*(.85*half+.29*d+.05+.3*scene.sprayRandom()),x=ax-d*cos-lat*sin,y=-az+d*sin-lat*cos;
        // Starboard of her way through the water.
        const rx=-sin*one,ry=-cos*one,h=scene.P.waveHeightAt(x,y,s.time,env)+global.SailingHullWater.surf.shape(wave,s.time,x,-y);
        const p={x,y,h,vx:s.vx*.55+rx*(.3+scene.sprayRandom()),vy:s.vy*.55+ry*(.3+scene.sprayRandom()),vh:(1.4+2.4*scene.sprayRandom())*tall,ax:wind.vx*.12,ay:wind.vy*.12,strength:.55*tall,heft:.6};
        scene.shedDrops(s,{...p,drops:true},9,.35,elapsed);
        scene.shedDrops(s,p,4,.35,elapsed);
      }
    }
    // The rooster tail. Trimmed out, the propeller runs near the surface and
    // points its wash up astern, so the water it takes rises behind her; trimmed
    // in, it stays flat and low. A propeller on shafts cannot be trimmed, and
    // one that is out of the water, or slow, throws nothing.
    tail(s,V,i){
      const c=this.scene.model,t=c.propulsion.trim,e=s.motor?.engines?.[i];
      if(c.shafts||c.sailboard||!e||!(t?.out>1)||(e.gear||0)<=0||global.SailingPropWash?.running(s)===false)return null;
      const up=smooth(1,t.out,(s.motor.trim||0)*180/Math.PI),power=smooth(1800,4200,Math.abs(e.rpm||0))*smooth(.05,.45,e.under??e.wet??1)*smooth(6,15,V);
      // Metres a second upwards: 5 carries the top of the tail some 1.2 m high.
      return {up,power,vh:.5+.04*V+5*up*smooth(6,16,V),strength:power*(.25+.75*up)};
    }
    // Far past 60 knots a big engine throws a tail many times longer and leaves
    // a longer white trail. 1 for everything slower or smaller.
    grow(V){this.kW??=global.TackExhaust?.power(this.scene.model)||0;return 1+1.8*smooth(34,50,V)*smooth(150,370,this.kW);}
    // Length and height of the tail in metres. One motor throws less than two.
    // The water leaves the propeller upwards at much the same speed however fast
    // she goes, so it climbs no higher: the boat only runs away from it, and the
    // tail grows long. Its height grows as the root of that, for the mist.
    tailSize(V,up,strength,engines){const size=.72+.28*clamp(engines-1,0,1),grow=this.grow(V);
      return {length:(4+13*up)*size*grow,height:(.3+2.25*up*smooth(6,16,V))*(.5+.5*strength)*size*Math.sqrt(grow),spread:Math.sqrt(grow)};}
    // Which motors share an arch. Close together their water meets in one tail;
    // further apart than one tail is broad, each throws its own.
    arches(list){
      const z=list.map(e=>e.z),apart=list.length>1&&Math.max(...z)-Math.min(...z)>2*(.28+.5);
      return apart?list.map((e,i)=>[i]):[list.map((e,i)=>i)];
    }
    // The body of the rooster tail: an arch of torn water from the motors and
    // aft. Puffs did the same with dozens of clear layers over each other; the
    // arch lays at most two on a point of the picture. All arches are one mesh.
    plume(scene,s,a,V,dt,list,env){
      const groups=this.arches(list),split=groups.length>1;
      const f=this.fan??={arches:[]};
      for(const [n,group] of groups.entries()){
        let strength=0,up=0,across=0,aft=0,z=0,count=0;
        for(const i of group){const e=list[i],q=this.tail(s,V,i);if(!q||q.strength<.04)continue;strength+=q.strength;up+=q.up;aft+=e.x;z+=e.z;count++;across=Math.max(across,Math.abs(e.z));}
        strength=count?strength/count:0;up=count?up/count:0;
        // It grows out from the motors and sinks back, it does not switch on.
        const h=f.arches[n]??={strength:0,up:0,aft:0,z:0,across:0};
        const rise=1-Math.exp(-dt/(strength>h.strength?.45:.25));h.strength+=(strength-h.strength)*rise;h.up+=(up-h.up)*rise;
        if(count){h.aft=aft/count;h.z=z/count;h.across=split?0:across-Math.abs(z/count);}
      }
      f.arches.length=groups.length;
      const strongest=Math.max(0,...f.arches.map(h=>h.strength));
      const show=strongest>.03&&!!scene.foamPoints?.visible;
      if(!show){if(f.mesh)f.mesh.visible=false;return;}
      // Hidden when she slowed or stopped, it comes back as she gets going again.
      if(f.mesh)f.mesh.visible=true;
      const T=scene.T,NU=26,NV=12,EACH=(NU+1)*(NV+1);
      if(!f.mesh){
        const g=new T.BufferGeometry(),uv=new Float32Array(EACH*groups.length*2),index=[];
        g.setAttribute('position',new T.BufferAttribute(new Float32Array(EACH*groups.length*3),3).setUsage(T.DynamicDrawUsage));
        for(let n=0;n<groups.length;n++)for(let i=0;i<=NU;i++)for(let j=0;j<=NV;j++){const k=n*EACH+i*(NV+1)+j;uv.set([i/NU,j/NV],k*2);if(i<NU&&j<NV)index.push(k,k+NV+1,k+1,k+1,k+NV+1,k+NV+2);}
        g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(index);
        const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
          uniforms:{foamPattern:{value:scene.hullWater.texture},flow:{value:0},amount:{value:0},light:{value:1},length:{value:8},thin:{value:split?1:0}},
          vertexShader:`varying vec2 at;varying vec3 away,facing;void main(){at=uv;vec4 world=modelViewMatrix*vec4(position,1.);away=-world.xyz;facing=normalMatrix*normal;gl_Position=projectionMatrix*world;}`,
          fragmentShader:`uniform sampler2D foamPattern;uniform float flow,amount,light,length,thin;varying vec2 at;varying vec3 away,facing;
            void main(){
              // The pattern streams aft, fast enough to be seen as water flung.
              vec2 run=vec2(at.x*length*.20-flow,at.y*1.6);
              vec3 broad=texture2D(foamPattern,run*vec2(.55,.8)).rgb,fine=texture2D(foamPattern,run*vec2(1.7,2.6)+broad.rg*.35).rgb,
                puffs=texture2D(foamPattern,vec2(at.x*length*.09-flow*.47,at.y*.9+.37)).rgb;
              float grain=broad.r*.35+broad.g*.2+puffs.r*.25+puffs.g*.2,speck=fine.r*.5+fine.g*.5;
              float top=1.-abs(at.y*2.-1.);
              // Dense by the motors; thinner and torn towards the crest and far aft.
              float body=1.17-.85*at.x*at.x-.75*top*top+(grain-.55)*(1.3+1.1*at.x+2.1*top);
              // Seen along its skin it fades out, so it has no edge to see.
              float soft=smoothstep(.02,.46,abs(dot(normalize(facing),normalize(away))));
              // A narrow tail seen from dead astern is all skin edge: its drops
              // still show, or it would vanish for the one who follows it.
              soft=mix(soft,.66+.34*soft,thin);
              float ends=smoothstep(0.,.04,at.x)*(1.-smoothstep(.55,1.,at.x));
              float alpha=smoothstep(.05,1.15,body)*(.72+.56*speck)*soft*ends*amount;
              // Loose drops where it has torn open.
              alpha=max(alpha,step(.74,speck)*smoothstep(-.45,.25,body)*(.35+.65*soft)*ends*amount*.75);
              // A motor's own narrow tail is no skin but torn water: whole in
              // its root, full of holes and in lumps towards the top and the end.
              // Right in front of the eye it is mist, never a wall.
              if(thin>.5){
                float lumps=texture2D(foamPattern,vec2(at.x*length*.55-flow*2.6,at.y*3.5)+broad.rg*.25).r*.55+
                  texture2D(foamPattern,vec2(at.x*length*1.4-flow*6.3,at.y*9.)+fine.rg*.15).g*.45;
                // A thin mist holds it together; the white is in the lumps.
                float cut=.39+.13*at.x+.14*top*top,water=smoothstep(cut-.08,cut+.2,lumps*.7+speck*.3);
                alpha=(water*.8+.2*(1.-top*top)*(1.-at.x))*(.25+.75*soft)*smoothstep(0.,.05,at.x)*(1.-smoothstep(.55,1.,at.x))*amount*smoothstep(3.,12.,sqrt(dot(away,away)));
                // Looked at along its length, as from a boat that follows, there is
                // far more water on the way of the eye than across it.
                // The pattern is averaged away when seen so slantwise: the column
                // keeps its own white then, in clots.
                // That is for one well behind it. Close beside it the eye looks
                // along a short slant of it only, so it stays torn water: the
                // one in front of the eye was a white wall on that side alone.
                float across=(1.-smoothstep(.12,.6,abs(dot(normalize(facing),normalize(away)))))*smoothstep(5.,15.,sqrt(dot(away,away)));
                alpha=min(.93,max(alpha*(1.+.9*across*(1.-smoothstep(.3,.75,at.x))),across*(1.-.75*top*top*top)*(.25+.5*smoothstep(.3,.65,puffs.r*.6+broad.g*.4))*
                  smoothstep(0.,.05,at.x)*(1.-smoothstep(.3,.75,at.x))*amount));

              }
              if(alpha<.015)discard;
              gl_FragColor=vec4(mix(vec3(.66,.77,.81),vec3(1.,1.,.985),clamp(.45+.5*top+(grain-.5)*1.6,0.,1.))*light,alpha);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`});
        f.mesh=new T.Mesh(g,material);f.mesh.frustumCulled=false;f.mesh.renderOrder=4;f.mesh.name='Rooster tail';scene.scene.add(f.mesh);
      }
      const g=f.mesh.geometry,position=g.attributes.position;
      let longest=0;
      for(const [n,h] of f.arches.entries()){
        const {length,height,spread}=this.tailSize(V,h.up,h.strength,list.length),from=scene.P.bodyPoint(s,{x:h.aft-.3,y:0,z:h.z});
        const level=[0,.5,1].map(u=>scene.P.waveHeightAt(from.x-a.fx*u*length,from.y-a.fy*u*length,s.time,env));
        // A motor that throws nothing keeps its arch folded away at the motor.
        const fold=split&&h.strength<=.03?0:1;
        longest=Math.max(longest,length);
        for(let i=0,k=n*EACH;i<=NU;i++){
          const u=i/NU,d=u*length*fold,sea=u<.5?mix(level[0],level[1],u*2):mix(level[1],level[2],u*2-1);
          // Its own tail climbs more slowly and stays narrow.
          const crest=height*1.55*(1-Math.exp(-u*6))*Math.pow(1-u*u,.8)*fold,half=(split?.14+.5*u*(.5+.5*h.up)*spread:.28+h.across*(1-.6*u)+1.0*u*(.5+.5*h.up)*spread)*fold;
          for(let j=0;j<=NV;j++,k++){
            const turn=Math.PI*j/NV,arch=Math.pow(Math.sin(turn),.85),run=d*1.3-s.time*13+n*2.4;
            // The crest heaves slowly and the heaps travel aft. The fine rags
            // are the pattern's work, for so few corners would show as peaks.
            const rag=1+(.13*Math.sin(run+j*.7)+.09*Math.sin(run*1.9-j*1.3))*smooth(0,.2,u);
            const side=Math.cos(turn)*half*(.9+.1*rag);
            // A narrow tail has no ruled edge: its crest is heaped and broken.
            const heap=split?1+.2*Math.sin(run*1.3+j*.9)*Math.sin(run*.6-j*1.7)*smooth(.02,.15,u):1;
            position.setXYZ(k,from.x-a.fx*d+a.rx*side,sea+.02+crest*arch*rag*heap,-(from.y-a.fy*d+a.ry*side));
          }
        }
      }
      position.needsUpdate=true;g.computeVertexNormals();
      const u=f.mesh.material.uniforms;u.flow.value=(s.time*2.3)%64;u.amount.value=clamp(strongest*1.25,0,1)*.95;u.length.value=longest;
      u.light.value=clamp(.70+scene.waterUniforms.sunStrength.value*.27,.65,1);
      if(split&&scene.shedDrops)this.crown(scene,s,a,V,dt,list,env,groups);
    }
    // Drops and lumps all along a narrow tail, thickest towards its top and end
    // where the water comes apart. They are born on the arch and fall from it.
    crown(scene,s,a,V,dt,list,env,groups){
      this.lumps=(this.lumps||0)+dt;if(this.lumps<.03)return;
      const elapsed=Math.min(.1,this.lumps),low=scene.quality==='low',wind=s.wind||{vx:0,vy:0},random=()=>scene.sprayRandom();this.lumps=0;
      for(const [n,h] of this.fan.arches.entries()){
        if(h.strength<=.03)continue;
        const {length,height,spread}=this.tailSize(V,h.up,h.strength,list.length),from=scene.P.bodyPoint(s,{x:h.aft-.3,y:0,z:h.z});
        for(let i=Math.round((low?180:850)*h.strength*elapsed);i>0;i--){
          const u=.04+.96*random(),d=u*length,x=from.x-a.fx*d,y=from.y-a.fy*d,half=.14+.5*u*(.5+.5*h.up)*spread;
          const turn=Math.PI*random(),top=height*1.55*(1-Math.exp(-u*6))*Math.pow(1-u*u,.8),side=Math.cos(turn)*half*1.15,aside=(random()-.5)*2.4;
          const born=scene.spray.length;
          scene.shedDrops(s,{x:x+a.rx*side,y:y+a.ry*side,h:scene.P.waveHeightAt(x,y,s.time,env)+top*Math.pow(Math.sin(turn),.85)*(.75+.55*random()),
            vx:s.vx*.45+a.rx*aside,vy:s.vy*.45+a.ry*aside,vh:(random()-.25)*7,ax:wind.vx*.12,ay:wind.vy*.12,strength:1,drops:true,life:.3+.4*random()},2,.8,elapsed);
          // Single heavy drops, handfuls that fly together and, between them,
          // the water dust that gives the column its body from any side.
          for(let k=born;k<scene.spray.length;k++){
            const q=scene.spray[k],kind=random(),one=kind<.35,dust=kind>.78;
            q.size=one?.05+.05*random():dust?.55+.45*random():.3+.35*random()*(.4+u);
            q.grow=one?0:dust?.9:.35;q.alpha=dust?.45+.25*random():.75+.25*random();
            q.seed=one||dust?Math.abs(q.seed):-Math.abs(q.seed)-.1;
          }
        }
      }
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
      this.path.unshift({...now,wx:s.x+(stern-.35)*a.fx,wy:s.y+(stern-.35)*a.fy,rx:a.rx,rz:-a.ry,t:s.time,V,sway,wet,drive,pull,load});
      while(this.path.length>2&&s.time-this.path.at(-1).t>KEEP)this.path.pop();
      const plane=smooth(5.5,11,V),fast=smooth(11,24,V),semi=smooth(1.6,4.8,V),t=s.time,low=this.scene.quality==='low',R=railsOf(this.look,low);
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
          for(const [i,e] of list.entries())if(e.way>0)strip(q=>e.z*(1-(this.look.meet??.62)*smooth(0,.45,q.age)),q=>core(q)?.half??.15+.09*q.drive+(.46*Math.pow(q.age,.55)*(R?mix(1,R.core,plane):1)+.5*turn(q))*(.45+.55*plane)+q.load*(.10+.16*Math.sqrt(q.age)),q=>{
            const p=q.wet*smooth(.06,.62,q.drive)*smooth(1.2,4.5,q.V)*(.90+.10*beat(q,i));// It holds its white longer the faster she goes and the harder she turns.
            const last=(core(q)?.last??.75+.05*q.V+3*Math.abs(q.pull)+turn(q))*this.grow(q.V)+1.1*q.load;return [this.look.white*p*Math.exp(-q.age/last),(.26+.72*fast+.5*q.load)*this.look.old*p,.95*this.look.swell*p*Math.exp(-q.age/2.4),0];},this.look.torn);
          // Hard against the transom the water boils white, before it parts into
          // the streams further astern. Behind more than one propeller each boils
          // on its own, with dark water between, so that every propeller's foam
          // can be seen (owner, 2 January). One propeller boils the whole breadth.
          if(this.look!==BOARD){
            const going=list.filter(e=>e.way>0),whole=q=>w(stern)*(.80+.9*q.age);
            const boil=(centre,half,k)=>strip(centre,half,q=>{
              const p=q.wet*smooth(.08,.5,q.drive)*smooth(2.5,7,q.V)*Math.exp(-q.age/.14)*beat(q,k);return [.9*p,.2*p,.8*p,0];},2);
            if(going.length<2)boil(()=>0,whole,7);
            else for(const [i,e] of going.entries()){
              const apart=Math.min(...going.filter(o=>o!==e).map(o=>Math.abs(o.z-e.z)));
              boil(()=>e.z,q=>Math.min(whole(q)/going.length,.35*apart),7+i);
            }
          }
          // Where the hollow behind the transom closes, two crests run out from
          // the middle and break as they go. They leave little: what lies between
          // them and the band is dark water.
          const k=this.look.crests*(R?mix(1,R.crests,plane):1),gap=this.look.gap||0,fan=this.look.fan||0,run=clamp((motor.wetLength??6)+.25,0,6);
          if(k)for(const side of [-1,1])strip(q=>{const d=Math.max(0,q.age*Math.max(3,q.V)-.8-.10*q.V)/Math.max(3,q.V);return side*(.12+3.7*d-.32*d*d);},q=>.24+.12*Math.sqrt(q.age)+.006*q.V,q=>{
            const d=smooth(.5+.06*q.V,1.6+.16*q.V,q.age*q.V),p=q.wet*d*smooth(3.6,9,q.V)*(.70+.30*q.drive)*beat(q,side+5)*Math.exp(-q.age/3.2);return [.98*k*p,.03*p,.30*p,0];},.8);
          // The ridge that the water behind her heaps up into is white on top
          // (hull-water.js lifts the sea there).
          const crest=global.SailingHullWater?.ridge,planing=clamp((s.forces?.planingLift||0)/(m.mass*9.81),0,1),beam=m.hullBeam??m.beam;
          if(crest&&!actor.isCat&&!(m.kind==='motor'&&m.length>10))strip(()=>0,q=>beam*.17+.012*(q.V*q.age),q=>{
            const d=q.V*q.age,p=q.wet*smooth(.08,.35,crest.height(m,q.V,planing))*smooth(0,1.5*beam,d)*(.82+.18*Math.sin(d*1.31)*Math.sin(d*.47))*Math.exp(-q.age/3.5);
            return [.95*p,.25*p,.8*p,0];},1.25);
          // So is the wall the outer arm stands up as in a turn.
          if(crest&&!actor.isCat&&!(m.kind==='motor'&&m.length>10))strip(q=>-Math.sign(q.pull)*(beam*.5+q.V*q.age*slope(q.V)*1.15),q=>beam*.22+.01*(q.V*q.age),q=>{
            const d=q.V*q.age,p=q.wet*smooth(.06,.3,Math.abs(q.pull))*smooth(.08,.35,crest.height(m,q.V,planing))*smooth(0,1.5*beam,d)*(.8+.2*Math.sin(d*1.31+2)*Math.sin(d*.47))*Math.exp(-q.age/3.2);
            return [.9*p,.35*p,.9*p,0];},1.3);
          // What the sheets beside her leave as they fall behind.
          // Planing, the outer white lies along the two arms of her wake: it
          // leaves her at the aft quarter and spreads at the angle her speed
          // gives, ragged and ever thinner towards the outer edge.
          if(R)for(const side of [-1,1]){
            const behind=q=>q.V*q.age+quarter-(stern-.35),half=q=>(.20+.11*Math.sqrt(behind(q)))*(1+.18*Math.sin(q.t*11.3+side)+.14*Math.sin(q.t*5.9+2*side));
            const lit=q=>q.wet*(.42*smooth(2.2,5.5,q.V)+R.lit*smooth(6,14,q.V))*clamp(1+side*q.sway*.17,.4,1.7)*beat(q,side+3);
            for(const [out,wide,share] of [[0,1,1],[1.1,2.1,.42]])
              strip(q=>side*(arm(behind(q)*R.spread,q.V)+out*half(q)),q=>R.wide*wide*half(q),q=>{
                const p=share*lit(q),b=this.look.sides,held=Math.exp(-q.age/(R.trace*this.grow(q.V)));return [Math.min(1,R.white*b*p*held),R.lace*b*p*(R.fade?Math.exp(-q.age/R.fade):held),.60*b*p*Math.exp(-q.age/.7),0];},R.torn);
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
    dispose(){this.path.length=0;const m=this.fan?.mesh;if(m){m.removeFromParent();m.geometry.dispose();m.material.dispose();this.fan=null;}}
  }
  FastWater.wakeSlope=wakeSlope;FastWater.sheetLife=sheetLife;FastWater.ragged=ragged;
  global.TackFastWater=FastWater;
})(globalThis);
