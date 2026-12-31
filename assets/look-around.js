/* Looking around. Hold a mouse button or a finger on the sea and drag, or hold
   G and move the mouse. Let go, and the eyes return to the course. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),TURN=.0052,TILT=.0038;
class SailingLook{
  constructor(){this.yaw=0;this.pitch=0;this.key=false;this.pointer=null;this.last=null;this.finger=false;}
  get held(){return this.key||this.pointer!==null;}
  get active(){return this.held||this.yaw!==0||this.pitch!==0;}
  press(event){if(this.pointer!==null)return false;this.pointer=event.pointerId;this.finger=event.pointerType==='touch';this.last=[event.clientX,event.clientY];return true;}
  lift(event){if(event.pointerId===this.pointer){this.pointer=null;this.last=null;}}
  move(event){
    if(this.pointer!==null?event.pointerId!==this.pointer:!this.key)return;
    const now=[event.clientX,event.clientY],last=this.last;this.last=now;
    if(!last)return;
    // A mouse or a finger takes hold of the picture and pulls it along, as in a
    // map: drag to the right and what lies to the left comes into view (the
    // owner's choice, 28 Dec). With G held the mouse turns the head instead.
    // Up and down follow the mouse either way: drag up and the eyes go up
    // (the owner, 28 Dec evening: left and right were right, up and down not).
    // A drag turns the eyes the way the mouse goes, both ways, as G does
    // (owner, 29 Dec evening: the other way round from the grab).
    const sense=1,tilt=1;
    this.yaw=clamp(this.yaw+sense*(now[0]-last[0])*TURN,-Math.PI,Math.PI);
    this.pitch=clamp(this.pitch-tilt*(now[1]-last[1])*TILT,-1.1,1.1);
  }
  hold(on){if(on===this.key)return;this.key=on;if(this.pointer===null)this.last=null;}
  release(){this.key=false;this.pointer=null;this.last=null;}
  reset(){this.release();this.yaw=this.pitch=0;}
  // Back to the course in about half a second once nothing is held.
  settle(dt){
    if(this.held)return;
    const keep=Math.exp(-dt*7);this.yaw*=keep;this.pitch*=keep;
    if(Math.abs(this.yaw)+Math.abs(this.pitch)<.002)this.yaw=this.pitch=0;
  }
}
root.SailingLook=SailingLook;
if(typeof module!=='undefined'&&module.exports)module.exports=SailingLook;
})(typeof globalThis!=='undefined'?globalThis:this);
