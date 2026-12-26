/* Sheets of white water thrown off a hull or a strut that cuts the surface.
 *
 * A sheet is woven from what really left the edge: every thread follows the
 * water launched at one place, every row is the water launched at one moment,
 * and each knot flies on its own ballistic path. A fast boat runs out from
 * under its own spray, so the same rule gives the short collar of a ferry and
 * the long low streamer behind a foil. */
(function(root){
  'use strict';
  const LIMIT=6000,G=9.81,DRAG=.75;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const smooth=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q);};

  /* Water a surface throws aside when it moves into the sea.
   *
   * A wedge that enters water squeezes a jet out along its side which runs
   * faster than the wedge itself, and the flatter the wedge the faster: about
   * (pi/2)/tan(deadrise) times (Wagner 1932). An upright side only lifts the
   * water as high as the speed it was met with. What counts is the speed at
   * right angles to the planking, so a blunt bow, a slamming bow and a flat
   * planing bottom all follow the same rule. normal points out of the hull,
   * slip is the velocity of the planking through the water, both with y up.
   * skim is the extra push under the leading edge of a planing bottom.
   * The jet only tears loose when the hull arrives faster than the heap in
   * front of it can run off as a wave, and a wave as long as the hull is wide
   * there runs sqrt(g width/2 pi). Slower than that the water just rises.
   * A planing bottom has already outrun that wave: there the jet never stops.
   * Where the hull first meets the sea the water it stops has nowhere to go but
   * up. The bow wave of a fine hull stands 2.2/(1+F) V^2 tan(a)/(g cos(a)) high,
   * a being half the angle of the bow and F the speed over sqrt(g draft)
   * (Noblesse et al. 2008), and it leaves the side as fast as that height asks.
   * entry is 1 at that edge and falls to 0 behind it, draft the depth there. */
  function launch(normal,slip,skim=0,width=1,entry=0,draft=.3){
    const into=Math.max(0,normal.x*slip.x+normal.y*slip.y+normal.z*slip.z)+skim;
    if(!(into>.12))return null;
    const across=Math.hypot(normal.x,normal.z),down=Math.max(0,-normal.y),way=Math.hypot(slip.x,slip.z);
    const wave=Math.sqrt(G*Math.max(.2,width)/(2*Math.PI)),torn=Math.max(smooth(.35*wave,1.3*wave,into),smooth(.02,.25,skim));
    const jet=Math.min(into*(1+torn*Math.min(3.85,1.55*down/Math.max(.05,across))),1.5+.62*way);
    const flat=across>1e-4?1/across:0;
    // Along the planking, and the push of the planking itself on top.
    const heap=entry>0?entry*across*Math.sqrt(4.4*way*into/(1+way/Math.sqrt(G*Math.max(.05,draft)))):0;
    const side=down*jet*.85+across*into*.8,rise=Math.max(across*jet*.9,.21*jet,heap)+.2*into;
    // Below a few centimetres surface tension and gravity keep it whole.
    const strength=smooth(.07,.62,jet*jet/(2*G));
    return {into,jet,strength,vx:normal.x*flat*side,vz:normal.z*flat*side,vh:rise};
  }

  class SpraySheet{
    constructor(scene){
      this.scene=scene;this.sheets=new Map();this.come=0;
      const T=scene.T,g=new T.BufferGeometry();
      const attribute=(name,size)=>g.setAttribute(name,new T.BufferAttribute(new Float32Array(LIMIT*size),size).setUsage(T.DynamicDrawUsage));
      attribute('position',3);attribute('weave',4);
      g.setIndex(new T.BufferAttribute(new Uint16Array(LIMIT*6),1).setUsage(T.DynamicDrawUsage));
      g.setDrawRange(0,0);
      const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
        uniforms:{...scene.waterUniforms,foamPattern:{value:scene.hullWater.texture}},
        vertexShader:`uniform float time,sea;attribute vec4 weave;varying vec4 thread;varying float above,away;
          ${scene.waveShader}
          ${root.SailingHullWater.waveShader}
          void main(){vec3 p=position;above=p.y-wave(p.xz).x-contactWave(p.xz).x;thread=weave;
            // Water that has come back lies on the sea; it never dives through it.
            p.y+=max(0.,.02-above);
            vec4 seen=viewMatrix*vec4(p,1.);away=-seen.z;gl_Position=projectionMatrix*seen;}`,
        fragmentShader:`uniform float sunStrength,fogDensity;uniform sampler2D foamPattern;varying vec4 thread;varying float above,away;
          void main(){
            float strength=thread.z,age=thread.w;
            if(strength<.004)discard;
            vec2 at=thread.xy;
            vec3 broad=texture2D(foamPattern,at*vec2(.21,.33)).rgb,fine=texture2D(foamPattern,at*vec2(.71,.93)+broad.rg*.11).rgb;
            vec3 drops=texture2D(foamPattern,at*vec2(2.3,2.9)+fine.rg*.07).rgb;
            // Whole where it leaves the edge, then holes, strings and drops.
            float grain=broad.r*.36+fine.r*.24+fine.g*.22+drops.g*.18;
            float held=strength*(1.12-.62*age);
            float limitAt=mix(.74,.27,clamp(held,0.,1.));
            float water=smoothstep(limitAt,limitAt+.17,grain);
            float mist=.30*strength*(1.-age)*smoothstep(.25,.75,broad.r*.6+fine.g*.4);
            float alpha=(1.-(1.-water*(.62+.36*strength))*(1.-mist))*(1.-smoothstep(.72,1.,age))*smoothstep(-.16,.02,above);
            alpha*=smoothstep(.25,.9,away)*exp(-pow(fogDensity*away,2.));
            if(alpha<.006)discard;
            float light=.66+.30*clamp(grain*1.5-.25,0.,1.)+.10*water;
            gl_FragColor=vec4(mix(vec3(.62,.75,.79),vec3(.97,.99,.98),light)*light*clamp(.72+.26*sunStrength,.6,1.),alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`});
      this.mesh=scene.mesh(g,material);this.mesh.name='Spray sheets';
      this.mesh.frustumCulled=false;this.mesh.renderOrder=3;
    }
    // Metres she has come, for laying out the pattern. It follows the way she
    // sails, not her place on the map: measured from the middle of the map, a
    // small turn far out moved it many metres between two rows, and squeezed
    // it into stripes.
    along(s){
      const dt=s.time-(this.clock??s.time);this.clock=s.time;
      if(dt>0&&dt<.5)this.come+=(s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta))*dt;
      return this.come;
    }
    clear(){this.sheets.clear();this.mesh.geometry.setDrawRange(0,0);}
    // The water leaving one edge now, one entry for each thread, null where
    // the edge is dry. The newest row stays fastened to the edge until the
    // next one takes over.
    weave(id,time,threads,{interval=.034,life=.95}={}){
      let sheet=this.sheets.get(id);
      if(!sheet||time<sheet.seen||threads.length!==sheet.width)this.sheets.set(id,sheet={rows:[],width:threads.length,committed:-Infinity});
      sheet.seen=time;sheet.life=life;
      const wet=threads.some(p=>p?.strength>.02);
      if(!wet&&!sheet.rows[0]?.wet){return;}
      const row={t:time,threads,wet};
      if(sheet.rows.length&&time-sheet.committed<interval)sheet.rows[0]=row;
      else{sheet.rows.unshift(row);sheet.committed=time;}
    }
    update(time){
      const g=this.mesh.geometry,position=g.attributes.position.array,weave=g.attributes.weave.array,index=g.index.array;
      let vertex=0,quads=0;
      for(const [id,sheet] of this.sheets){
        const {rows,width,life}=sheet;
        while(rows.length&&(time-rows.at(-1).t>life||rows[0].t>time+.001))rows.pop();
        if(!rows.length){if(time-sheet.seen>2)this.sheets.delete(id);continue;}
        // An edge that is no longer fed lets go of its last row.
        let above=-1,last=null;
        // A sheet that is drawn out gets thinner and tears to drops.
        const tear=(a,b,p,q)=>{
          const x=position[a*3]-position[b*3],y=position[a*3+1]-position[b*3+1],z=position[a*3+2]-position[b*3+2],now=x*x+y*y+z*z;
          if(now<.09)return;
          const u=p.x-q.x,v=p.y-q.y,w=p.h-q.h,born=.15+Math.sqrt(u*u+v*v+w*w);
          if(now<=2.56*born*born)return;
          const whole=1-smooth(1.6,3.6,Math.sqrt(now)/born);
          weave[a*4+2]*=whole;weave[b*4+2]*=whole;
        };
        for(const [n,row] of rows.entries()){
          if(vertex+width>LIMIT)break;
          const older=rows[n+1]?.threads;
          const age=time-row.t,q=age/life,travel=-Math.expm1(-DRAG*age)/DRAG,start=vertex;
          for(let k=0;k<width;k++,vertex++){
            const p=row.threads[k];
            weave[vertex*4+2]=0;
            if(!p){position[vertex*3+1]=-1e4;continue;}
            position[vertex*3]=p.x+p.vx*travel+(p.ax||0)*age*age*.5;
            position[vertex*3+1]=p.h+p.vh*travel-.5*G*age*age;
            position[vertex*3+2]=-(p.y+p.vy*travel+(p.ay||0)*age*age*.5);
            // Water thrown far keeps its grain as the sheet is drawn out, and is
            // sooner torn to drops.
            weave[vertex*4]=p.u+(p.far||0)*travel;weave[vertex*4+1]=p.v;
            // Where the edge was dry just before or after, the sheet has a rim
            // of its own, and a rim is ragged. Only at the hull it is whole.
            // The first water of a slam flies past what was thrown before it, so there
            // too the sheet has a rim, and not a fold as straight as a ruler.
            const slam=p.burst>.25&&older?.[k]&&(older[k].burst||0)<.5*p.burst;
            const rim=older&&!older[k]||slam||n&&!last.threads[k]||p.open&&(!k||k===width-1||!row.threads[k-1]||!row.threads[k+1]);
            weave[vertex*4+2]=rim?0:p.strength*(p.open&&(k===1||k===width-2)?.55:1);
            weave[vertex*4+3]=Math.min(1,q*(1+(p.torn||0)));
            if(k&&row.threads[k-1])tear(vertex,vertex-1,p,row.threads[k-1]);
            if(above>=0&&last.threads[k])tear(vertex,above+k,p,last.threads[k]);
          }
          if(above>=0)for(let k=0;k<width-1;k++){
            const a=above+k,b=start+k;
            if(position[a*3+1]<-1e3||position[a*3+4]<-1e3||position[b*3+1]<-1e3||position[b*3+4]<-1e3)continue;
            if(weave[a*4+2]+weave[a*4+6]+weave[b*4+2]+weave[b*4+6]<.01)continue;
            index[quads*6]=a;index[quads*6+1]=a+1;index[quads*6+2]=b;
            index[quads*6+3]=a+1;index[quads*6+4]=b+1;index[quads*6+5]=b;quads++;
          }
          above=start;last=row;
        }
      }
      this.used=vertex;
      g.setDrawRange(0,quads*6);
      for(const a of ['position','weave'])g.attributes[a].needsUpdate=true;
      g.index.needsUpdate=true;
    }
  }
  SpraySheet.launch=launch;
  root.SailingSpraySheet=SpraySheet;
})(typeof window==='undefined'?globalThis:window);
