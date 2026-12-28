/* Speed, wind and course while the dock is put away: three see-through
   instruments. A choice still open, only with ?hud=a|b|c: a, three round dials
   low in the middle; b, a thin strip at the top; c, one in each of three
   corners. Without the parameter nothing of it is made. */
(function(global){
  'use strict';
  const make=(tag,className,...children)=>{const e=document.createElement(tag);if(className)e.className=className;e.append(...children);return e;};
  const write=(e,text)=>{if(e.textContent!==text)e.textContent=text;};
  class AwayHud{
    constructor(look){
      this.root=make('section','away-hud');this.root.dataset.look=look;this.root.setAttribute('aria-label','Fart, vind og kurs');
      this.parts={};
      for(const [key,name,unit] of [['speed','Fart','knob'],['wind','Vind','m/s'],['heading','Kurs','']]){
        const label=make('small','',name),value=make('b'),units=make('em','',unit),mark=make('i','away-mark');
        mark.setAttribute('aria-hidden','true');
        const box=make('span','away-gauge',mark,label,value,units);box.dataset.reading=key;
        this.parts[key]={box,label,value,units,mark};this.root.append(box);
      }
      this.parts.heading.mark.append(make('span','','N'));
    }
    // The boxes that stand low on the screen, so messages keep clear of them.
    atBottom(){
      if(this.root.dataset.look==='a')return [this.root];
      return this.root.dataset.look==='c'?[this.parts.speed.box,this.parts.heading.box]:[];
    }
    update({knots,wind,from,angle,heading,north}){
      const {speed,heading:course}=this.parts,air=this.parts.wind;
      write(speed.value,knots);write(course.value,heading);
      write(air.label,from?'Vind fra '+from:'Vind');write(air.value,wind??'Stille');write(air.units,wind===null?'':'m/s');
      // The wind's mark is seen from the boat, bow up; north on the course dial too.
      air.mark.hidden=angle===null;
      if(angle!==null)air.mark.style.setProperty('--turn',angle.toFixed(2)+'rad');
      course.mark.style.setProperty('--turn',north.toFixed(0)+'deg');
    }
  }
  AwayHud.LOOKS=['a','b','c'];
  global.TackAwayHud=AwayHud;
})(globalThis);
