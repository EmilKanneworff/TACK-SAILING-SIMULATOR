/* Binoculars with a bearing (owner, 1 Jan): Ø puts them to the eye and takes
   them down again. The picture is seven times nearer and the compass bearing,
   0 to 359, stands under it. They are held on the bearing, not on the boat, as a
   hand bearing compass is, so that a mark or a ferry whose number stays the
   same while she comes nearer is on a collision course. Drag to look round.
   The same for every boat and on foot: what she is comes from her place and
   her length, never from her name. Not in the air (owner, 2 Jan). */
(function(global){
  'use strict';
  const ZOOM=7,KEY='Quote';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const NAMES=['N','NNØ','NØ','ØNØ','Ø','ØSØ','SØ','SSØ','S','SSV','SV','VSV','V','VNV','NV','NNV'];
  // The game's world is x east and three.js has -z north. Headings are counted
  // from east against the clock, bearings from north with it.
  // The owner wants them on the boats and on foot, not in the helicopter or the seaplane.
  const aloft=()=>!!global.TackAirMode?.active;
  const compass=(x,z)=>((Math.atan2(x,-z)*180/Math.PI)%360+360)%360;
  const ofHeading=theta=>compass(Math.cos(theta),-Math.sin(theta));
  const shown=degrees=>(Math.round(degrees)%360+360)%360;
  // Where she looks from the bow: "12° til styrbord".
  function offBow(bearing,heading){
    const off=((shown(bearing)-shown(heading))%360+540)%360-180;
    if(off===0)return 'Lige forude';
    if(off===-180)return 'Lige agterude';
    return Math.abs(off)+'° til '+(off>0?'styrbord':'bagbord');
  }
  // The eye above the boat, and how near it may see: nearer than that is her
  // own hull and rig, which a look through binoculars never shows.
  function eyeOf(length=5,deck=.5){return {height:Math.max(2.4,deck+1.9),near:clamp(length*.75,3,30)};}
  class Binoculars{
    constructor(){this.on=false;this.aim=0;this.tilt=0;this.heading=0;this.saved=null;this.root=null;this.ready=()=>false;this.text='';}
    get zoom(){return this.on?ZOOM:1;}
    get bearing(){return shown(this.aim);}
    open(heading){
      if(this.on||aloft()||!this.ready())return false;
      this.on=true;this.aim=heading??this.heading;this.tilt=0;this.build();if(this.root)this.root.hidden=false;this.write();
      global.document?.body.classList.add('binoculars-on');return true;
    }
    close(){
      if(!this.on)return false;
      this.on=false;if(this.root)this.root.hidden=true;global.document?.body.classList.remove('binoculars-on');return true;
    }
    toggle(){return this.on?this.close():this.open();}
    // A drag, or G and the mouse, turns the glasses instead of the camera, a
    // seventh as fast, and the camera keeps still.
    steer(look){
      if(!this.on||!look)return;
      this.aim=((this.aim+look.yaw*180/Math.PI/ZOOM)%360+360)%360;
      this.tilt=clamp(this.tilt+look.pitch/ZOOM,-1.1,.5);
      look.yaw=look.pitch=0;
    }
    // Laid on the camera for one picture and taken off again, as the jolt is, so
    // that the camera's own filter never sees it.
    apply(scene,s){
      const camera=scene.camera;
      // Taken up on a boat and then into the air: they come down.
      if(this.on&&aloft())this.close();
      this.afoot=!!scene.afoot?.on;
      // On foot forward is where the eyes already look.
      if(this.afoot){const ahead=camera.getWorldDirection(scene.V());this.heading=compass(ahead.x,ahead.z);}
      else this.heading=ofHeading(s.theta);
      if(!this.on)return false;
      this.saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),up:camera.up.clone(),near:camera.near,zoom:camera.zoom};
      // On foot the eyes are already where the camera is.
      if(!scene.afoot?.on){
        const model=scene.model||{},at=scene.V(s.x,Math.max(0,scene.boatRoot.position.y),-s.y);
        const eye=eyeOf(model.length,model.deckY);
        camera.position.copy(at);camera.position.y+=eye.height;camera.near=eye.near;
      }
      const a=this.aim*Math.PI/180,flat=Math.cos(this.tilt);
      camera.up.set(0,1,0);
      camera.lookAt(camera.position.x+Math.sin(a)*flat,camera.position.y+Math.sin(this.tilt),camera.position.z-Math.cos(a)*flat);
      camera.zoom=ZOOM;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
      this.write();return true;
    }
    restore(camera){
      const was=this.saved;if(!was)return;this.saved=null;
      camera.position.copy(was.position);camera.quaternion.copy(was.quaternion);camera.up.copy(was.up);
      camera.near=was.near;camera.zoom=was.zoom;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    }
    build(){
      if(this.root||!global.document)return;
      const make=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text)e.textContent=text;return e;};
      const style=make('style');
      style.textContent='#binoculars{position:fixed;inset:0;z-index:3;pointer-events:none;color:#fff;font-family:inherit;text-align:center}'
        +'#binoculars[hidden]{display:none}'
        +'#binoculars .bino-glass{position:absolute;left:50%;top:46%;width:min(92vw,128vh);height:min(62vh,66vw);transform:translate(-50%,-50%);border-radius:999px;box-shadow:0 0 0 200vmax rgba(3,6,10,.94),inset 0 0 40px 14px rgba(3,6,10,.75)}'
        +'#binoculars .bino-hair{position:absolute;left:50%;width:1px;background:rgba(255,255,255,.85);box-shadow:0 0 2px #000}'
        +'#binoculars .bino-hair.top{top:28%;height:16%}#binoculars .bino-hair.low{bottom:28%;height:16%}'
        +'#binoculars .bino-reading{position:absolute;left:50%;top:calc(46% - min(31vh,33vw) + 14px);transform:translateX(-50%);min-width:190px;padding:8px 18px;border-radius:12px;background:rgba(6,12,18,.78)}'
        +'#binoculars .bino-reading b{display:block;font-size:40px;line-height:1.05;font-variant-numeric:tabular-nums}'
        +'#binoculars .bino-reading span{display:block;font-size:14px;opacity:.85}'
        +'#binoculars .bino-shut{position:absolute;right:16px;top:16px;pointer-events:auto;font:inherit;color:#fff;background:rgba(6,12,18,.85);border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:9px 16px;cursor:pointer}';
      this.root=make('div');this.root.id='binoculars';this.root.setAttribute('role','group');this.root.setAttribute('aria-label','Kikkert med pejling');
      const glass=make('div','bino-glass'),reading=make('div','bino-reading'),shut=make('button','bino-shut','Luk kikkert (Ø)');
      glass.append(make('i','bino-hair top'),make('i','bino-hair low'));
      this.number=make('b');this.side=make('span');reading.append(make('span','','Pejling'),this.number,this.side);
      shut.type='button';shut.onclick=()=>{this.close();document.getElementById('sea')?.focus({preventScroll:true});};
      this.root.append(glass,reading,shut);document.head.append(style);document.body.append(this.root);
    }
    // Written only when a word changes, so that the number stands still.
    write(){
      if(!this.number)return;
      const number=String(this.bearing).padStart(3,'0')+'°',side=NAMES[Math.round(this.bearing/22.5)%16]+(this.afoot?'':' · '+offBow(this.aim,this.heading));
      if(number+side===this.text)return;this.text=number+side;this.number.textContent=number;this.side.textContent=side;
    }
    // Before the game's own keys, so that Esc lowers them first.
    keys(target){
      target.addEventListener('keydown',e=>{
        if(e.metaKey||e.ctrlKey||e.altKey||e.target?.matches?.('input:not([type=range]),select,textarea,[contenteditable=true]'))return;
        if(e.code===KEY){if(!this.on&&(aloft()||!this.ready()))return;e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)this.toggle();return;}
        if(!this.on||!this.ready())return;
        if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();this.close();}
        // The camera key means another view: the glasses come down.
        else if(e.code==='KeyC')this.close();
      },true);
    }
  }
  const one=new Binoculars();
  if(global.addEventListener)one.keys(global);
  Object.assign(one,{ZOOM,KEY,compass,ofHeading,offBow,eyeOf});
  global.TackBinoculars=one;
  if(typeof module!=='undefined'&&module.exports)module.exports=one;
})(typeof globalThis!=='undefined'?globalThis:this);
