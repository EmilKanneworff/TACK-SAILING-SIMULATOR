/* The narrow dock: what the sailor looks at under way, low in the middle of the
   screen, and nothing to press. The dock has three stages, see SlimDock.STAGES.
   The needles follow the readings with a short glide in CSS. */
(function(global){
  'use strict';
  const NS='http://www.w3.org/2000/svg',DEG=Math.PI/180;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const node=(tag,attributes={},...children)=>{
    const e=document.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);
    e.append(...children);return e;
  };
  const html=(tag,attributes={},...children)=>{
    const e=document.createElement(tag);
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);
    e.append(...children);return e;
  };
  // Angles are clockwise from straight up.
  const at=(degrees,r)=>[r*Math.sin(degrees*DEG),-r*Math.cos(degrees*DEG)].map(v=>v.toFixed(2));
  const tick=(degrees,from,to,name='')=>{const [x1,y1]=at(degrees,from),[x2,y2]=at(degrees,to);return node('line',{x1,y1,x2,y2,class:'slim-tick '+name});};
  const word=(text,degrees,r,turn=false)=>{const [x,y]=at(degrees,r);return node('text',{x,y,class:'slim-mark',...(turn?{transform:`rotate(${degrees} ${x} ${y})`}:{})},text);};
  // Full scale of the speed dial in knots.
  const SCALE={laser:16,dinghy:20,yacht:12,ac75:50,ac72:45,ferry:10,rib:60};

  // Turn the short way round, also past north.
  const near=(old,next)=>old==null?next:old+((next-old+540)%360+360)%360-180;
  function dial(name,label,view){
    const needle=node('g',{class:'slim-needle'}),value=node('text',{x:0,y:31,class:'slim-value'}),svg=node('svg',{viewBox:view,class:'slim-dial slim-'+name,role:'img','aria-label':label});
    return {svg,needle,value};
  }
  function heelDial(){
    const d=dial('heel','Krængning','-90 -84 180 122');
    for(let a=-90;a<=90;a+=15)d.svg.append(tick(a,a%45?70:66,78,a%45?'fine':''));
    for(const a of [-90,-45,45,90])d.svg.append(word(String(Math.abs(a)),a,a%90?52:50));
    d.needle.append(node('path',{d:'M0-62-5.5 0h11z',class:'slim-pointer'}));
    d.svg.append(d.needle,d.value);
    return {...d,set(r){d.needle.style.transform=`rotate(${clamp(r.heel,-90,90)}deg)`;d.value.textContent=Math.round(Math.abs(r.heel))+'°';}};
  }
  function speedDial(){
    const d=dial('speed','Fart i knob','-90 -84 180 122'),face=node('g');let full=0;
    d.needle.append(node('path',{d:'M0-64-3 0h6z',class:'slim-pointer'}));
    d.svg.append(face,d.needle,d.value);
    return {...d,set(r){
      const most=SCALE[r.boat]||12;
      if(most!==full){
        full=most;face.replaceChildren();const step=most>30?10:most>12?4:2;
        for(let v=0;v<=most+.01;v+=step/2){const a=-90+180*v/most,whole=v%step===0;face.append(tick(a,whole?66:70,78,whole?'':'fine'));if(whole)face.append(word(String(v),a,51));}
      }
      d.needle.style.transform=`rotate(${-90+180*clamp(r.knots/full,0,1.04)}deg)`;d.value.textContent=r.speed;
    }};
  }
  function compassDial(){
    const d=dial('compass','Kurs og vind','-92 -92 184 184'),rose=node('g',{class:'slim-needle'}),wind=node('g',{class:'slim-needle'});let turned=null,blown=null;
    for(let a=0;a<360;a+=10)rose.append(tick(a,a%30?69:65,77,a%30?'fine':''));
    for(let a=0;a<360;a+=30)rose.append(word({0:'N',90:'Ø',180:'S',270:'V'}[a]||String(a/10),a,52,true));
    wind.append(node('path',{d:'M0-64-8-86h16z',class:'slim-wind'}));
    d.svg.append(rose,node('path',{d:'M0-38-22 26 0 13 22 26z',class:'slim-boat'}),wind,d.value);d.value.setAttribute('y',9);
    return {...d,set(r){
      turned=near(turned,-r.heading);rose.style.transform=`rotate(${turned}deg)`;d.value.textContent=Math.round(r.heading)%360+'°';
      const known=Number.isFinite(r.windAngle);wind.style.visibility=known?'':'hidden';
      if(known){blown=near(blown,r.windAngle);wind.style.transform=`rotate(${blown}deg)`;}
    }};
  }
  // The boat from above, and the wind she feels blowing in over her.
  function windDial(){
    const d=dial('wind','Vind','-92 -92 184 184'),blow=node('g',{class:'slim-needle'});let blown=null;
    for(let a=0;a<360;a+=30)d.svg.append(tick(a,a%90?71:67,78,a%90?'fine':''));
    d.svg.append(node('path',{d:'M0-50C17-26 19 6 12 36H-12C-19 6-17-26 0-50z',class:'slim-hull'}));
    blow.append(node('path',{d:'M0-34-13-60H-5V-88H5V-60H13z',class:'slim-wind'}));
    const unit=node('text',{x:0,y:29,class:'slim-unit'},'m/s');
    d.svg.append(blow,d.value,unit);d.value.setAttribute('y',12);
    return {...d,set(r){
      d.value.textContent=r.wind;const known=Number.isFinite(r.windAngle);blow.style.visibility=known?'':'hidden';
      if(known){blown=near(blown,r.windAngle);blow.style.transform=`rotate(${blown}deg)`;}
    }};
  }
  const reading=(label,key)=>{const b=html('b'),small=html('small',{},label),root=html('span',{class:'slim-reading'},small,b);
    return {root,set(r){const v=r[key];root.hidden=v==null;if(v==null)return;const [text,name]=Array.isArray(v)?v:[v,label];if(b.textContent!==text)b.textContent=text;if(small.textContent!==name)small.textContent=name;}};};

  const FACES={
    // A single line of text.
    line:()=>[reading('Fart','speedText'),reading('Vind','windText'),reading('Relativ vind','apparentText'),reading('Kurs','headingText'),reading('Krængning','progress'),reading('Skøde','work')],
    // Instruments straight on the picture, without a box.
    dials:()=>[heelDial(),compassDial(),speedDial()],
    // Small instruments in a narrow bar.
    mixed:()=>[heelDial(),reading('Vind','windText'),compassDial(),reading('Skøde','work'),speedDial()],
    // Speed, course and wind as round instruments along the left side.
    side:()=>[speedDial(),compassDial(),windDial()]
  };

  class SlimDock{
    constructor(face='mixed'){
      this.root=html('section',{id:'slimDock',class:'slim-dock','data-face':face,'aria-label':'De vigtigste instrumenter',hidden:''});
      this.parts=FACES[face]();this.root.append(...this.parts.map(p=>p.root||p.svg));
    }
    show(on){this.root.hidden=!on;}
    update(readings){if(!this.root.hidden)for(const part of this.parts)part.set(readings);}
  }
  SlimDock.STAGES=['full','slim','away'];
  SlimDock.FACES=Object.keys(FACES);
  global.TackSlimDock=SlimDock;
})(globalThis);
