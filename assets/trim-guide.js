/* Where the sheet should be. The guide asks the boat's own sail forces: it
   tries the chosen sail at a row of trims in the wind she has now, and finds
   those that pull her ahead nearly as well as the best. It only looks, and
   never changes the boat. */
(function(global){
  'use strict';
  const STEPS=16,GOOD=.90,ROOM=.05,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  // Side force costs leeway and heel, so it counts a little against the drive.
  const COST=.10;
  function tryTrim(P,s,env,c,line,trim,slack,hold,angles){
    const sheet=P.sheetFromTrim(trim,c);
    if(line==='jib')s.cruiserRig={...s.cruiserRig,jibSheet:sheet};
    else{
      s.sheet=sheet;const awa=s.wind?.awa||0;
      s.boom=-(Math.sign(awa)||1)*Math.min(P.boomLimit(sheet,c)+slack,Math.abs(awa));
    }
    const sail=P.aero(s,env),pull=sail.drive-COST*Math.abs(sail.sideForce);
    // The angle the chosen sail meets the wind at, positive on the side it should. The tell tales read it.
    angles?.push((sail[line]?.alpha??0)*(Math.sign(s.wind?.awa||0)||1));
    // A sail that heels her more than the crew can hold down only lays her over,
    // and is worth less the further past it goes.
    const over=hold.lever*Math.abs(sail.rollMoment)/hold.most;
    return over>1&&pull>0?pull/(over*over):pull;
  }
  // The most heel the crew can hold, in newton metres: the boat's own righting with
  // every hand as far out as it goes, at the heel she still sails well at (degrees).
  // Asking the hull for it takes longer than a picture may, so it is written here,
  // and the test holds it to what `holdable` finds. A boat not named is never held back.
  const HELD={'29er':[10,2043],skiff:[10,4025],laser:[10,665],optimist:[10,344],dinghy:[20,16792],yacht:[34,59576]};
  function holdable(P,id,heel){
    const env={...P.DEFAULT_ENV,boatId:id,waveHeight:0,chop:0,speed:0,gusts:0};
    const s=P.createState({boatId:id,crewPose:3,crewPoseBlend:3,crewSide:-1,crewSideBlend:-1,heel:heel*P.DEG},env);
    s.heave=P.equilibriumHeave(s,env);return Math.abs(P.hydrostatics(s,env,false).roll);
  }
  // The board and the rudder lean her over with the sail, as the boat feels it now.
  function leverOf(state){
    const f=state.forces,sail=f?.rollSail,foils=f?.rollHydro;
    return Number.isFinite(sail)&&Number.isFinite(foils)&&Math.abs(sail)>1?clamp((sail+foils)/sail,1,2):1;
  }
  // A loaded sheet gives, and the boom stands a few degrees further out than the
  // sheet alone would have it.
  const slackOf=(P,s,c)=>clamp(Math.abs(s.boom||0)-P.boomLimit(s.sheet,c),0,.16);
  // One picture of the boat for the whole row, and at rest: a roll or a
  // swinging boom would otherwise count as wind.
  // A boat the crew could hold is seen at the heel they would hold her at, for a boat
  // laid flat on the water feels little wind and would always ask for more sheet.
  const atRest=(P,s,c)=>{
    const most=HELD[s.boatId]?HELD[s.boatId][0]*P.DEG:Infinity;
    return {...s,rig:{...s.rig},omega:0,heelRate:0,pitchRate:0,heaveVelocity:0,boomRate:0,heel:clamp(s.heel||0,-most,most)};
  };
  // The whole row at once. Returns the good range and the best trim, 0 to 1.
  function look(P,state,env,line){
    const c=P.configFor(state),s=atRest(P,state,c),slack=slackOf(P,state,c),row=[],angles=[],hold={most:HELD[state.boatId]?.[1]??Infinity,lever:leverOf(state)};
    for(let i=0;i<=STEPS;i++)row.push(tryTrim(P,s,env,c,line,i/STEPS,slack,hold,angles));
    return {...pick(row),row,angles};
  }
  function pick(row){
    let top=0;for(let i=1;i<=STEPS;i++)if(row[i]>row[top])top=i;
    const limit=row[top]-(1-GOOD)*Math.max(row[top]-Math.min(...row),1e-6);
    let from=top,to=top;while(from>0&&row[from-1]>=limit)from--;while(to<STEPS&&row[to+1]>=limit)to++;
    // A sharp peak still leaves a hand some room on each side of it.
    const best=top/STEPS;
    return {best,from:Math.max(0,Math.min((from-.5)/STEPS,best-ROOM)),to:Math.min(1,Math.max((to+.5)/STEPS,best+ROOM)),drive:row[top]};
  }
  // The same row, two trims at a time, so that a weak computer never waits.
  class Guide{
    constructor(P){this.P=P;this.clear();}
    clear(){this.slack=.07;this.lever=1.3;this.i=0;this.row=[];this.angles=[];this.full=this.seen=null;this.key='';this.range=null;}
    // A big light sail has its best sheet from the crew already.
    step(state,env,line,sail,dt){
      const key=state.boatId+line+(Math.sign(state.wind?.awa||0));
      if(key!==this.key){this.clear();this.key=key;}
      let next=null;
      if(line==='extra'){const best=state.spinnaker?.ideal;if(best!=null)next={best,from:clamp(best-.07,0,1),to:clamp(best+.07,0,1),drive:1};}
      else{
        const {P}=this,c=P.configFor(state),dear=c.cloth&&c.jibArea;
        // While the boom still swings the gap says nothing, so it is taken slowly.
        this.slack+=(slackOf(P,state,c)-this.slack)*.012;
        // Two sails of cloth turn each other's air, and are dear to ask. They get one trim
        // at a time, and once there is a range to show only in every other picture. The
        // range moves towards the newest answer as often as another boat's does.
        if(dear&&this.range){
          if(this.rest=!this.rest)return this.range;
          if(this.i%4===0)for(const k of ['from','to','best'])this.range[k]+=(this.goal[k]-this.range[k])*.6;
        }
        // The lever is taken slowly too, for it swings with every roll.
        this.lever+=(leverOf(state)-this.lever)*.02;
        const s=this.i?this.still:this.still=atRest(P,state,c),most=dear?1:2,hold={most:HELD[state.boatId]?.[1]??Infinity,lever:this.lever};
        for(let n=0;n<most&&this.i<=STEPS;n++,this.i++)this.row.push(tryTrim(P,s,env,c,line,this.i/STEPS,this.slack,hold,this.angles));
        if(this.i<=STEPS)return this.range;
        next=pick(this.row);this.i=0;this.full=this.row;this.row=[];this.seen=this.angles;this.angles=[];
        if(dear&&next.drive>0){this.goal=next;return this.range||={...next};}
      }
      if(!next)return this.range;
      // Head to wind no trim pulls, and then there is nothing to show.
      if(next.drive<=0){this.range=null;return null;}
      const now=this.range;
      if(!now)this.range=next;else for(const k of ['from','to','best'])now[k]+=(next[k]-now[k])*.35;
      return this.range;
    }
    // The angles of attack at the two edges of the good range, in radians.
    band(){
      const row=this.seen,r=this.range;if(!r||!row)return null;
      const at=trim=>{const x=clamp(trim,0,1)*STEPS,i=Math.min(STEPS-1,Math.floor(x));return row[i]+(row[i+1]-row[i])*(x-i);};
      return {lo:at(r.from),hi:at(r.to),from:r.from,to:r.to};
    }
    // The share of the best pull the sail gives at a trim, 0 to 1.
    pull(trim){
      const row=this.full,r=this.range;if(!r)return 0;
      if(!row)return clamp(1-Math.abs(trim-r.best)*1.6,0,1);
      const at=trim*STEPS,i=Math.min(STEPS-1,Math.floor(at));return clamp((row[i]+(row[i+1]-row[i])*(at-i))/Math.max(...row),0,1);
    }
    // −1: ease, 1: haul, 0: she pulls as well as she can.
    advice(trim){
      const r=this.range;if(!r)return null;const slack=this.said?0:.02;
      return this.said=trim<r.from-slack?1:trim>r.to+slack?-1:0;
    }
  }
  global.TackTrimGuide={look,Guide,HELD,holdable};
  if(typeof module!=='undefined')module.exports={look,Guide,HELD,holdable};
})(globalThis);
