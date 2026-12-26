/* How the rider of the jetski rides her. The weight, and where it leans, belong
 * to the simulation; here the body gets its joints. On flat water he sits, in a
 * chop and through a hard turn he stands up into a crouch and lets the legs take
 * the sea, as a racing rider does on film. The legs are springs that push but do
 * not pull, so he comes off the seat when she drops away and folds when she
 * lands. The head goes its own way: level, and looking where she is going next. */
(function(global){
  'use strict';
  const {clamp,mix,smooth}=global.TackCraftKit,G=9.81;
  // Measured on stills of a racing rider in a turn, in metres and radians: how
  // far the hips come off the seat and forward, and how far the back folds.
  const CROUCH={rise:.235,ahead:.13,fold:.62},LEGS={stiff:45,damp:4,calm:8,most:45},SEAT={x:-.08,y:.60,stiff:1500,damp:45},ARMS=500,BACK={stiff:75,damp:11,give:.42};
  class Rider{
    constructor(){this.time=null;this.reset();}
    reset(){Object.assign(this,{seat:null,stand:0,rise:0,risen:0,fold:.1,folding:0,shake:0,calm:0,rest:0,yaw:0,down:0,tilt:0,over:0,quick:0,helm:0});}
    /* s: the boat, m: her engine and rider, ride: what the deck does under him. */
    step(s,m,ride,helm=0){
      const dt=this.time==null||s.time<this.time||s.time-this.time>.4?0:s.time-this.time,fresh=this.time==null||(!dt&&s.time!==this.time);this.time=s.time;if(fresh)this.reset();
      const way=(s.vx||0)*Math.cos(s.theta)+(s.vy||0)*Math.sin(s.theta),fast=Math.abs(way),load=ride.load||0,fore=ride.fore||0,ease=(k,to,tau)=>{this[k]+=(to-this[k])*(1-Math.exp(-dt/tau));};
      if(!dt&&!fresh)return this;
      const hard=Math.abs(load);ease('shake',hard,hard>this.shake?.22:2.4);
      const rough=smooth(6,12.5,this.shake)*smooth(5,10,fast),turn=smooth(.30,.85,Math.abs(s.omega??s.angularVelocity??0)*Math.max(0,way)/G)*smooth(4,8,way),air=m.aloft>.06?1:0,want=Math.max(rough*.8,turn*.92,air);
      ease('stand',want,want>this.stand?.20:.60);
      // Thrown back as the engine takes hold, he pulls himself forward again.
      const jolt=clamp(fore-this.quick,-9,9);ease('quick',fore,.38);
      const push=(m.order||0)>.5&&way<14?1:0,brake=smooth(-2,-6,fore),aim=clamp(.05+.17*smooth(8,24,way)+CROUCH.fold*this.stand+.08*push-.16*brake-.030*jolt,-.12,.95),high=CROUCH.rise*this.stand;
      // The hips have a height and a speed of their own over the sea, and the seat
      // comes and goes under them. Legs and seat carry them; both only push.
      const seat=(s.heave||0)+SEAT.x*Math.sin(s.pitch||0)+SEAT.y*Math.cos(s.pitch||0);if(this.seat==null)this.seat=seat;
      const n=Math.max(1,Math.ceil(dt/.006)),h=dt/n,going=dt?clamp((seat-this.seat)/dt,-9,9):0;let level=this.seat+this.rise;
      for(let i=0;i<n&&dt;i++){
        this.seat+=(seat-this.seat)/(n-i);const up=level-this.seat,gain=this.risen-going;
        // Coming down he spends the whole length of the legs on stopping.
        const legs=clamp(Math.max(G+LEGS.stiff*(high-up)-LEGS.damp*gain-LEGS.calm*this.risen,gain<-.4?G+gain*gain/(2*Math.max(.04,up)):0),0,LEGS.most);
        // The foam of the seat, and the arms when the legs are at full stretch.
        const foam=up<0?Math.max(0,-SEAT.stiff*up-SEAT.damp*gain):0,arms=up>.27?ARMS*(up-.27):0;
        this.risen+=(legs+foam-arms-G)*h;level+=this.risen*h;
        this.folding+=(BACK.stiff*(aim-this.fold)-BACK.damp*this.folding+BACK.give*Math.max(0,legs+foam-1.6*G))*h;this.fold+=this.folding*h;
      }
      this.rise=clamp(level-this.seat,-.05,.34);
      this.fold=clamp(this.fold,-.15,1.05);
      const astern=way<-.35&&(m.bucket??1)<0?1:0,still=fast<.7&&Math.abs(m.order||0)<.05&&Math.abs(helm)<.12;
      this.calm=still?this.calm+dt:0;ease('rest',this.calm>2.5?1:0,this.calm?.55:.16);ease('over',astern,.32);
      // The eyes go into the turn before she does. At rest he looks about him.
      const about=this.rest*(.55*Math.sin(s.time*.31)*Math.sin(s.time*.113+1)+.12*Math.sin(s.time*.9));
      ease('yaw',mix(clamp(-helm*.62*smooth(1.5,8,way)+(s.angularVelocity??s.yawRate??0)*.18,-.75,.75)+about,-1.15,this.over),.15);
      return this;
    }
    /* The joints of the seated rider, given the way his back points in the axes
       of the hull (`up`), where the seat and the pegs are, and the two grips. */
    pose(s,m,seat,up,hands,twist){
      const r=m.rider||{},z=r.z||0,aside=Math.abs(z),k=this.stand,rise=Math.max(-.012,this.rise),share=clamp(rise/CROUCH.rise,0,1.2),foot=seat.foot,breath=.006*Math.sin(s.time*1.7);
      const l=Math.hypot(up.x,up.y,up.z)||1,fore=Math.hypot(up.x,up.y)/l,bent=clamp(Math.atan2(up.x,up.y)*mix(.75,.35,k)+this.fold,-.22,mix(.40,.80,k)),back={x:Math.sin(bent)*fore,y:Math.cos(bent)*fore,z:up.z/l+z*(1.15+.15*k)};
      const pelvis={x:seat.x+(r.x||0)*.8+CROUCH.ahead*share-.05*this.rest,y:seat.hip+rise-Math.max(0,aside-.08)*.32*(1-share),z:z*(.78+.22*k)};
      const lean=Math.atan2(back.x,back.y),level=clamp(.05-.94*(lean-(s.pitch||0)),-.92,.30);
      this.down+=(level-this.down)*(this.time===s.time?.35:1);
      const hold=hands.map((p,i)=>i&&this.rest>0?{x:mix(p.x,pelvis.x+.27,this.rest),y:mix(p.y,pelvis.y+.115+breath,this.rest),z:mix(p.z,pelvis.z-.185,this.rest)}:p);
      const open=i=>{const q=i?-1:1,into=Math.max(0,q*z),out=Math.max(0,-q*z);return {x:1,y:.55-.15*k,z:q*(.42+.22*k+1.5*into-.5*out)};};
      return {hands:hold,twist:twist-.42*this.over,pelvis,up:back,bow:.05+breath,feet:[1,-1].map(q=>({x:foot.x-.05*k,y:foot.y+.012*k,z:q*foot.z})),knees:[0,1].map(open),elbow:{x:-.35+.12*k,y:mix(-.55,-.22,k),z:0},spread:mix(.5,.85,k),down:this.down,yaw:clamp(this.yaw,-1.25,1.25),free:this.rest>.5};
    }
  }
  global.TackJetRider=Rider;
})(globalThis);
