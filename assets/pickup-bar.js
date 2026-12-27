/* Variants of the pickup's bar, for choosing between. Nothing here happens
   without ?pickupbar=, e.g. ?pickupbar=A2,B3. A: the driving controls, B: the
   hand brake, C: the readout, D: the gear, E: where the parts lie. Every one
   shows what the car itself does: pedals, wheel, lever and needle. */
(function(global){
  'use strict';
  const chosen=text=>Object.fromEntries(String(text||'').toUpperCase().split(',').filter(x=>/^[A-E][1-5]$/.test(x)).map(x=>[x[0].toLowerCase(),+x[1]]));
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const html=text=>{const t=document.createElement('template');t.innerHTML=text.trim();return t.content.firstChild;};
  const hold=(cls,code,label,inner)=>`<button type="button" class="${cls}" data-hold="${code}" aria-label="${label}. Hold nede" title="${label} (${{ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}[code]})">${inner}</button>`;
  const WHEEL='<svg class="pb-wheel" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42"/><circle class="hub" cx="50" cy="50" r="11"/><path d="M9 46 39 48M91 46 61 48M50 61V92"/><path class="top" d="M45 8h10"/></svg>';
  const ARC='<svg class="pb-arc" viewBox="0 0 100 58" aria-hidden="true"><path class="rim" d="M10 52A40 40 0 0 1 90 52"/><path class="ticks" d="M50 6v9M17 24l6 5M83 24l-6 5"/><path class="needle" d="M50 52V17"/><circle cx="50" cy="52" r="5"/></svg>';
  const sides=picture=>`<div class="pb-steer">${picture}<div class="pb-turn">${hold('pb-left','ArrowLeft','Styr til venstre','←')}${hold('pb-right','ArrowRight','Styr til højre','→')}</div></div>`;
  const ridges=(w,h)=>`<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><rect x="1.5" y="1.5" width="${w-3}" height="${h-3}" rx="7"/>${Array.from({length:Math.floor((h-14)/8)},(_,i)=>`<path d="M9 ${11+i*8}H${w-9}"/>`).join('')}</svg>`;
  const GAS=ridges(36,62),BRAKE=ridges(56,44);
  const pedal=(kind,picture,word)=>`<span class="pb-face">${picture}</span><span class="pb-word">${word}</span>`;
  const DRIVE={
    2:()=>sides(WHEEL)+`<div class="pb-pedals">${hold('pb-pedal pb-brake-pedal pb-down','ArrowDown','Bak eller brems',pedal('brake',BRAKE,'Bak'))}${hold('pb-pedal pb-gas-pedal pb-up','ArrowUp','Gas',pedal('gas',GAS,'Gas'))}</div>`,
    3:()=>sides(ARC)+`<div class="pb-pedals"><div class="pb-gears" role="group" aria-label="Gearvælger"><span data-g="P">P</span><button type="button" data-g="R">R</button><span data-g="N">N</span><button type="button" data-g="D">D</button></div><button type="button" class="pb-pedal pb-brake-pedal pb-stop" aria-label="Bremse. Hold nede">${pedal('brake',BRAKE,'Brems')}</button>${hold('pb-pedal pb-gas-pedal pb-fwd','ArrowUp','Gas frem',pedal('gas',GAS,'Gas'))}${hold('pb-pedal pb-gas-pedal pb-back','ArrowDown','Gas bak',pedal('gas',GAS,'Gas bak'))}</div>`,
    4:()=>sides(ARC)+`<div class="pb-pedals"><div class="pb-slider">${hold('pb-up','ArrowUp','Frem','<span>Frem</span>')}${hold('pb-down','ArrowDown','Bak eller brems','<span>Bak</span>')}<i class="pb-knob"></i></div></div>`
  };
  const LEVER='<svg class="pb-lever" viewBox="0 0 64 46" aria-hidden="true"><path class="floor" d="M4 40H60"/><path class="gate" d="M10 40q2-10 12-10t12 10"/><g class="arm"><path d="M20 36H50"/><path class="grip" d="M40 36H54"/><circle class="knob" cx="57" cy="36" r="2.6"/></g><circle cx="20" cy="36" r="4"/></svg>';
  const HAND={2:LEVER,3:'<b class="pb-lamp" aria-hidden="true">P</b>'+LEVER,4:'<span class="pb-switch" aria-hidden="true"><i></i></span>'};
  // 0 to 60 km/h over two thirds of a circle.
  const angle=kmh=>-120+clamp(kmh,0,60)*4;
  const GAUGE=()=>{const at=(a,r)=>{const t=(a-90)*Math.PI/180;return (50+r*Math.cos(t)).toFixed(1)+' '+(50+r*Math.sin(t)).toFixed(1);};let ticks='',marks='';for(let v=0;v<=60;v+=5){ticks+=`M${at(angle(v),43)}L${at(angle(v),v%10?39:36)}`;if(!(v%20))marks+=`<text x="${at(angle(v),28).split(' ')[0]}" y="${at(angle(v),28).split(' ')[1]}">${v}</text>`;}
    return `<svg class="pb-gauge" viewBox="0 0 100 82" role="img" aria-label="Fart i km/t"><path class="rim" d="M${at(-120,43)}A43 43 0 1 1 ${at(120,43)}"/><path class="ticks" d="${ticks}"/>${marks}<path class="needle" d="M50 55V13"/><circle cx="50" cy="50" r="4.5"/><text class="unit" x="50" y="74">km/t</text></svg>`;};

  function fit(launch,box,text=global.location?.search&&new URLSearchParams(global.location.search).get('pickupbar')){
    const v=chosen(text);if(!Object.keys(v).length)return null;
    const q=s=>box.querySelector(s),set=(node,name,value)=>{if(node&&node.getAttribute(name)!==value)node.setAttribute(name,value);};
    // In the corners the arrows would lie far apart: the pedals go there.
    if(v.e===4&&!(v.a>1))v.a=2;
    for(const [k,n] of Object.entries(v))box.dataset['pb'+k.toUpperCase()]=n;
    let drive=q('.launch-drive'),pads=null,brakeHeld=false;
    if(DRIVE[v.a]){
      box.classList.add('pb-own');
      const own=html(`<div class="pb-drive" data-a="${v.a}" role="group" aria-label="Styr og kør">${DRIVE[v.a]()}</div>`);
      drive.after(own);drive.remove();drive=own;
    }
    const stop=drive.querySelector('.pb-stop');
    if(stop){
      const press=on=>{brakeHeld=launch.braking=on;stop.classList.toggle('input-active',on);if(on)launch.api.wake();};
      stop.onpointerdown=e=>{e.preventDefault();stop.setPointerCapture?.(e.pointerId);press(true);};
      stop.onpointerup=stop.onpointercancel=stop.onlostpointercapture=()=>press(false);
      stop.onkeydown=e=>{if(e.code==='Enter'){e.preventDefault();press(true);}};stop.onkeyup=stop.onblur=()=>press(false);
    }
    let way=1,gear=null;
    for(const b of drive.querySelectorAll('.pb-gears button'))b.onclick=()=>{way=b.dataset.g==='D'?1:-1;launch.api.focusSea();frame();};
    const brake=q('[data-gear=brake]');
    if(HAND[v.b])brake.prepend(html(`<span class="pb-hand">${HAND[v.b]}</span>`));
    const dash=q('.launch-dash');
    if(v.c===2)dash.prepend(html(GAUGE()));
    if(v.c===3)dash.append(html('<div class="pb-prnd" aria-hidden="true"><i>P</i><i>R</i><i>N</i><i>D</i></div>'));
    if(v.d===3)q('.launch-gear .dial-row').prepend(html('<h4 class="pb-boat">Båden</h4>'),html('<h4 class="pb-car">Bil og trailer</h4>'));
    const needle=dash.querySelector('.pb-gauge .needle'),prnd=[...dash.querySelectorAll('.pb-prnd i')],wheel=drive.querySelector('.pb-wheel'),arc=drive.querySelector('.pb-arc .needle'),knob=drive.querySelector('.pb-knob'),
      up=drive.querySelector('.pb-pedal.pb-up'),down=drive.querySelector('.pb-pedal.pb-down'),fwd=drive.querySelector('.pb-fwd'),back=drive.querySelector('.pb-back');
    const press=(node,depth)=>{if(!node)return;const d=depth.toFixed(2);if(node.dataset.depth!==d){node.dataset.depth=d;node.style.setProperty('--p',d);}};
    const word=(node,text)=>{const w=node?.querySelector('.pb-word');if(w&&w.textContent!==text)w.textContent=text;};
    let held=()=>false;
    // Every picture: the car's own pedals, wheel, gear and speed.
    function frame(){
      const car=launch.state?.tow?.car;if(!car)return;
      const u=held('ArrowUp'),d=held('ArrowDown'),astern=!car.park&&car.gear<0,foot=car.foot||0,most=Math.max(car.gas,foot);
      // A key that is down moves its own pedal. With no key the car may drive itself.
      press(up,u?most:d?0:astern?foot:car.gas);press(down,d?most:u?0:astern?car.gas:foot);
      word(up,astern&&car.speed<-.06?'Brems':'Gas');word(down,!astern&&car.speed>.06?'Brems':'Bak');
      if(fwd){
        if(car.gear!==gear){gear=car.gear;if(gear)way=gear;}
        fwd.hidden=way<0;back.hidden=way>0;
        press(way>0?fwd:back,car.gear===way||car.park?car.gas:0);press(stop,brakeHeld?Math.max(foot,.2):foot);
        const now=car.park?'P':way>0?'D':'R';for(const g of drive.querySelectorAll('.pb-gears [data-g]'))g.classList.toggle('on',g.dataset.g===now);
      }
      if(knob){const push=car.park?(u?car.gas:d?-car.gas:0):car.gear*car.gas;press(knob,push);press(knob.parentNode,foot);}
      // A positive angle turns her to the right, as the right arrow does.
      const turn=car.steer/(34*Math.PI/180);
      if(wheel)wheel.style.transform=`rotate(${(turn*135).toFixed(1)}deg)`;
      if(arc)set(arc,'transform',`rotate(${(turn*75).toFixed(1)} 50 52)`);
      if(needle)set(needle,'transform',`rotate(${angle(Math.abs(car.speed)*3.6).toFixed(1)} 50 50)`);
      const now=car.park?0:car.gear<0?1:car.gear>0?3:2;prnd.forEach((n,i)=>n.classList.toggle('on',i===now));
      brake.classList.toggle('pb-strain',!!car.held);
    }
    return {
      // Once the keys are tied on, the controls may be moved out to the corners.
      place(){if(v.e===4){pads=html('<div id="pickupPads" hidden></div>');pads.append(drive);document.getElementById('hud').append(pads);}},
      frame(pressed){held=pressed;frame();},
      update(on){if(pads){if(pads.hidden===on)pads.hidden=!on;document.body.classList.toggle('pb-corners',on);}frame();}
    };
  }
  global.TackPickupBar={fit,chosen};
  if(typeof module==='object')module.exports={chosen,angle};
})(globalThis);
