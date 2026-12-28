/* Speed, wind and course while the dock is put away: a thin line of figures low
   in the middle of the screen, with no box behind them. */
(function(global){
  'use strict';
  const make=(tag,className,...children)=>{const e=document.createElement(tag);if(className)e.className=className;e.append(...children);return e;};
  const write=(e,text)=>{if(e.textContent!==text)e.textContent=text;};
  class AwayHud{
    constructor(){
      this.root=make('section','away-hud');this.root.setAttribute('aria-label','Fart, vind og kurs');
      this.parts={};
      for(const [key,name] of [['speed','Fart'],['wind','Vind'],['heading','Kurs']]){
        const label=make('small','',name),value=make('b'),unit=make('em'),part=make('span','away-gauge',label,value,unit);
        part.dataset.reading=key;this.parts[key]={label,value,unit};this.root.append(part);
      }
      // The wind's arrow is seen from the boat, bow up.
      this.mark=make('i','away-mark');this.mark.setAttribute('aria-hidden','true');this.root.children[1].append(this.mark);
    }
    update({speed,unit,wind,from,angle,heading}){
      const air=this.parts.wind;
      write(this.parts.speed.value,speed);write(this.parts.speed.unit,unit);
      write(air.label,from?'Vind fra '+from:'Vind');write(air.value,wind??'Stille');write(air.unit,wind===null?'':'m/s');
      write(this.parts.heading.value,heading);
      this.mark.hidden=angle===null;
      if(angle!==null)this.mark.style.transform='rotate('+angle.toFixed(2)+'rad)';
    }
  }
  global.TackAwayHud=AwayHud;
})(globalThis);
