/* The third trial of the sail menu, see sejlmenu.js: the boat herself from the
   side. The picture is not drawn. It is the boat in the game, seen by a second
   camera that follows her, so every sail shows as it stands. The sea's own
   canvas lies under the menu, and the picture is a window down to it. */
(function(global){
  'use strict';
  const NS='http://www.w3.org/2000/svg',LAYER=19,GROUND='#34606c',LENS=9;
  const node=(tag,attributes={})=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);return e;};
  const div=name=>{const e=document.createElement('div');e.className=name;return e;};
  class SailPicture{
    constructor(menu){
      this.menu=menu;const {prototype}=global.SailingScene,{render}=prototype,picture=this;
      prototype.render=function(...args){render.apply(this,args);picture.render(this);};
      this.lines=node('svg',{class:'sejl-linjer','aria-hidden':'true'});
    }
    get scene(){return this.menu.panel.api.scene();}

    // The main and its reefs stand aft of the mast, the headsails forward of it.
    build(list){
      const {body,views}=this.menu,aft=div('sejl-side'),fore=div('sejl-side');this.hole=div('sejl-rude');this.paths=new Map();this.lines.replaceChildren();
      for(const p of list){
        (p.kind==='sail'&&p.type!=='main'?fore:aft).append(views.get(p.n).root);
        const path=node('path'),ring=node('circle',{r:3});this.lines.append(path,ring);this.paths.set(p.n,{path,ring});
      }
      body.replaceChildren(aft,this.hole,...(fore.childElementCount?[fore]:[]),this.lines);this.aft=aft;this.frame=null;
      this.hole.onpointermove=event=>{if(event.pointerType!=='mouse')return;const type=this.at(event);this.hole.classList.toggle('kan',!!type);this.menu.light(type);};
      this.hole.onpointerleave=()=>this.menu.light(null);
      this.hole.onclick=event=>{const type=this.at(event),point=type&&this.list.find(p=>p.kind==='sail'&&p.type===type);if(point)this.menu.press(point.n);this.menu.panel.api.focusSea();};
    }
    sync(list){
      this.list=list;
      // New meshes come with every boat, and with a sail that has just been set.
      const {boatRoot,hemi,sun}=this.scene,now=performance.now();
      if(!(now-this.marked<400)){this.marked=now;boatRoot.traverse(o=>o.layers.enable(LAYER));hemi.layers.enable(LAYER);sun.layers.enable(LAYER);}
      this.draw();
    }
    // The part of the boat's own plane that the window shows, in metres.
    lay(){
      if(!this.hole)return;
      const {scene}=this,m=scene.model,T=scene.T,bow=m.stemHead?.x??m.hullSections.at(-1)[0],stern=m.hullSections[0][0];
      if(this.depthOf!==m.id){
        const box=new T.Box3(),part=new T.Box3(),into=new T.Matrix4();scene.hull.updateWorldMatrix(true,true);const back=scene.hull.matrixWorld.clone().invert();
        scene.hull.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.visible&&o.geometry.attributes.position?.count){o.geometry.boundingBox||o.geometry.computeBoundingBox();box.union(part.copy(o.geometry.boundingBox).applyMatrix4(into.multiplyMatrices(back,o.matrixWorld)));}});
        this.depthOf=m.id;this.depth=Math.max(-6,Math.min(-.5,box.min.y));
      }
      const x0=Math.min(stern,m.mastX-m.boomLength)-.03*m.mastTop,x1=Math.max(bow,m.gennakerTackX||0)+(m.extraSails?.14:.03)*m.mastTop,y0=this.depth-.02*m.mastTop,y1=1.03*m.mastTop;
      const at=this.hole.getBoundingClientRect(),room=this.menu.body.getBoundingClientRect();if(!at.width)return;
      const scale=Math.min(at.width/(x1-x0),at.height/(y1-y0));
      this.frame={x:(x0+x1)/2,y:(y0+y1)/2,scale,left:at.left-room.left,top:at.top-room.top,width:at.width,height:at.height,bow,m};
      this.hole.style.setProperty('--vand',(at.height/2+this.frame.y*scale).toFixed(1)+'px');this.lines.setAttribute('viewBox','0 0 '+room.width+' '+room.height);this.lines.style.width=room.width+'px';this.lines.style.height=room.height+'px';this.draw();
    }
    // A point on the boat as it lies in the menu.
    spot(x,y){const f=this.frame;return {x:f.left+f.width/2+(x-f.x)*f.scale,y:f.top+f.height/2-(y-f.y)*f.scale};}
    // Where each point of the menu belongs on the boat.
    goal(p){
      const {m,bow}=this.frame,foot=m.boomY+.6,B=global.SailingBoats;
      const middle={main:[m.mastX-.28*m.boomLength,m.boomY+.2*m.sailLuff],jib:[(2*m.jibTackX+m.jibHeadX)/3-.05*m.jibTackX,m.jibTackY+.42*(m.jibHeadY-m.jibTackY)]};
      if(p.kind==='reef'){
        const scale=m.rigidWing?1-.22*p.reef:m.kind==='foiler'?B.foilerSailScale(m,'main',p.reef/2):B.softSailReefScale(m,p.reef);
        return [m.mastX-.05*m.boomLength,m.boomY+m.sailLuff*scale*.985];
      }
      if(p.kind==='sheet'){
        if(p.type==='main'||!p.type)return [m.mastX-.94*m.boomLength,m.boomY];
        return p.type==='jib'?[m.jibTackX-(m.jibFoot||4)*.86,m.jibTackY+.5]:[m.mastX+.5,foot+.06*m.mastTop];
      }
      if(middle[p.type])return middle[p.type];
      // An extra sail that is down waits at the bow. When it is up the line goes to the cloth.
      const cloth=p.level>.3&&this.scene.boatRoot.userData.gear.sail(p.type);
      if(cloth?.visible){
        cloth.geometry.computeBoundingSphere();cloth.updateWorldMatrix(true,false);
        const at=cloth.geometry.boundingSphere.center.clone().applyMatrix4(cloth.matrixWorld);this.scene.hull.worldToLocal(at);return [at.x,at.y];
      }
      return [Math.max(bow,m.gennakerTackX||0),m.deckY+.5];
    }
    draw(){
      if(!this.frame||!this.list)return;
      const room=this.menu.body.getBoundingClientRect();
      for(const p of this.list){
        const line=this.paths.get(p.n),chip=this.menu.views.get(p.n).root,box=chip.getBoundingClientRect(),left=chip.parentNode===this.aft,to=this.spot(...this.goal(p));
        const x=(left?box.right:box.left)-room.left,y=box.top+box.height/2-room.top,d='M'+x.toFixed(1)+' '+y.toFixed(1)+'L'+to.x.toFixed(1)+' '+to.y.toFixed(1);
        if(line.d!==d){line.d=d;line.path.setAttribute('d',d);line.ring.setAttribute('cx',to.x.toFixed(1));line.ring.setAttribute('cy',to.y.toFixed(1));}
        const on=!!p.on&&!p.off||p.kind==='sheet'&&!p.off;for(const e of [line.path,line.ring])e.toggleAttribute('data-on',on);
      }
    }
    // The sail under the pointer: the cloth itself, or its place when it is down.
    at(event){
      if(!this.frame)return null;
      const {scene,frame:f}=this,{m}=f,box=this.hole.getBoundingClientRect(),x=f.x+(event.clientX-box.left-box.width/2)/f.scale,y=f.y-(event.clientY-box.top-box.height/2)/f.scale;
      const T=scene.T,ray=new T.Raycaster();ray.layers.set(LAYER);ray.setFromCamera(new T.Vector2(2*(event.clientX-box.left)/box.width-1,1-2*(event.clientY-box.top)/box.height),this.camera);
      const parts=scene.boatRoot.userData.gear,up=['gennaker','code0','spinnaker','jib','main'].map(name=>[name,parts.sail(name)]).filter(([,mesh])=>mesh?.visible);
      for(const [name,mesh] of up)if(this.list.some(p=>p.type===name)&&ray.intersectObject(mesh,false).length)return name;
      const inside=(...c)=>c.every(([ax,ay],i)=>{const [bx,by]=c[(i+1)%3];return (bx-ax)*(y-ay)-(by-ay)*(x-ax)<=0;});
      if(m.jibArea&&inside([m.jibTackX,m.jibTackY],[m.jibTackX-(m.jibFoot||4),m.jibTackY],[m.jibHeadX,m.jibHeadY]))return 'jib';
      return inside([m.mastX+.3,m.boomY-.8],[m.mastX-m.boomLength,m.boomY-.8],[m.mastX,m.mastTop])?'main':null;
    }

    // After the sea: the boat alone, in the window, by the same lights.
    render(world){
      if(!this.menu.shown||!this.frame||world!==this.scene)return;
      const T=world.T,{renderer,scene,hull}=world,f=this.frame,box=this.hole.getBoundingClientRect(),view=world.canvas.getBoundingClientRect();if(!box.width)return;
      const far=box.height/f.scale/2/Math.tan(LENS*Math.PI/360),camera=this.camera||=new T.PerspectiveCamera(LENS,1,1,2000);
      camera.layers.set(LAYER);camera.aspect=box.width/box.height;camera.near=far*.4;camera.far=far*1.8;camera.updateProjectionMatrix();
      camera.matrixAutoUpdate=false;camera.matrix.makeTranslation(f.x,f.y,far).premultiply(hull.matrixWorld);camera.matrixWorldNeedsUpdate=true;
      const {background}=scene,{autoClear,shadowMap,info}=renderer,auto=shadowMap.autoUpdate,reset=info.autoReset,moves=scene.matrixWorldAutoUpdate;
      const port=renderer.getViewport(this.port||=new T.Vector4()),cut=renderer.getScissor(this.cut||=new T.Vector4()),cuts=renderer.getScissorTest(),ground=renderer.getClearColor(this.ground||=new T.Color()),alpha=renderer.getClearAlpha();
      const x=box.left-view.left,y=view.bottom-box.bottom;
      try{
        scene.background=null;scene.matrixWorldAutoUpdate=false;shadowMap.autoUpdate=false;info.autoReset=false;renderer.autoClear=true;renderer.setRenderTarget(null);
        renderer.setClearColor(GROUND,1);renderer.setViewport(x,y,box.width,box.height);renderer.setScissor(x-2,y-2,box.width+4,box.height+4);renderer.setScissorTest(true);
        renderer.render(scene,camera);
      }finally{
        scene.background=background;scene.matrixWorldAutoUpdate=moves;shadowMap.autoUpdate=auto;info.autoReset=reset;renderer.autoClear=autoClear;
        renderer.setClearColor(ground,alpha);renderer.setViewport(port);renderer.setScissor(cut);renderer.setScissorTest(cuts);
      }
    }
  }
  global.TackSailPicture=SailPicture;
})(globalThis);
