/* The boats' gear as data: every order the crew can give on the chosen boat.
   A tool in TOOLS says which boats have it, what it is doing now, why it cannot
   be used, and what a press does. This file answers the keys, lets the player
   press the same parts on the boat itself, and makes buttons that follow the
   real state. gear-dock.js decides where the buttons sit in the dock.
   Orders go through TackGear and are read back from SailingGear.read, so a
   button always shows what the boat has really done. See docs/udstyr-aftale.md. */
(function(global){
  'use strict';
  const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const whole=x=>String(Math.round(x)).replace('-','−'),metres=x=>x.toFixed(x<9.95?1:0).replace('.',',')+' m',percent=x=>Math.round(100*x)+' %';
  const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  const heading=theta=>String((Math.round(90-theta/DEG)%360+360)%360).padStart(3,'0')+'°';
  const windAngle=a=>Math.round(Math.abs(a)/DEG)+'° '+(a<0?'BB':'SB');
  

  // Icons are 24 by 24. A part of class live follows --v, the real state.
  const HULL='<path d="M2 8h20l-3 4.5H6z"/>';
  const ICONS={
    furl:'<path d="M7 3v17"/><path class="live fill" style="transform-origin:7px 12px;transform:scaleX(calc(1 - var(--v,0)))" d="M7 4l10 14H7z"/><path d="M4 21h16"/>',
    release:'<path d="M5 3v18M5 5c4-3 6 3 9 0s4 1 6 0M5 11c4-3 6 3 9 0s4 1 6 0M5 17c3-2 5 2 7 0"/>',
    heaveTo:'<path d="M12 3v14M12 5 6 15h6M12 4c5 3 7 7 7 11z"/><path class="water" d="M3 20c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    vang:'<path d="M6 3v18M6 9h15"/><path class="live fill" style="transform-origin:6px 19px;transform:rotate(calc((1 - var(--v,.5))*9deg))" d="M6 19 16 9"/>',
    traveller:'<path d="M3 18h18M5 16v4M19 16v4M12 4v6"/><rect class="live fill" style="transform:translateX(calc(var(--v,0)*6px))" x="9.5" y="12" width="5" height="5" rx="1"/>',
    preventer:'<path d="M5 3v18M5 9h15"/><path class="fill" style="fill:none" d="M18 9l3 11H9"/>',
    board:HULL+'<path class="live fill" style="transform:translateY(calc((1 - var(--v,1))*-8px))" d="M10.5 12h4v9l-3.2-1z"/><path class="water" d="M1 12.5h3M20 12.5h3"/>',
    rudder:'<path d="M1 7h15l-1 4.5H1z"/><path class="live fill" style="transform-origin:18px 8px;transform:rotate(calc((1 - var(--v,1))*-88deg))" d="M16.7 7h3v13h-2.4z"/>',
    righting:'<g class="live" style="transform-origin:12px 15px;transform:rotate(calc((1 - var(--v,1))*88deg))"><path d="M4 14h16l-3 4H7z"/><path class="fill" d="M12 3v9h6z"/></g><path class="water" d="M2 21c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    engine:'<circle cx="12" cy="12" r="1.8"/><path class="fill" d="M12.6 10c-2.6-6.5 3.8-7.6 2.7-3.2zM14 12.8c6.9 1 5.2 7.2 1.5 4.4zM10.1 12.6c-4.3 5.5-8.6.7-4.4-1.2z"/>',
    pilot:'<circle cx="12" cy="12" r="9"/><path class="live fill" style="transform-origin:12px 12px;transform:rotate(calc(var(--v,0)*1deg))" d="M12 5l3.5 11-3.5-2-3.5 2z"/>',
    anchor:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10.5h8M4 14c1 9 15 9 16 0"/>',
    berth:'<path d="M4 21V9M9 21V9M2 9h10"/><path class="fill" style="fill:none" d="M12 12c4 4 7 0 10 2"/>',
    fenders:'<path d="M5 3h14M12 3v4"/><rect class="live fill" style="transform:translateY(calc((1 - var(--v,0))*-7px)) scaleY(calc(.45 + .55*var(--v,0)));transform-origin:12px 8px" x="8.5" y="7" width="7" height="14" rx="3.5"/>',
    balance:'<path d="M12 5v14M7 20h10M12 6.5 4 8.5M12 6.5l8 2"/><path class="fill" d="M1.5 14 4 8.5 6.5 14zM17.5 14 20 8.5l2.5 5.5z"/>',
    land:'<path d="M2 19 22 13"/><path class="fill" d="M3 9h7l3 4-1 2.6-9 2.7z"/><path d="M13 14.5 19 9.5M15 7.5h7l-2 4-6 1.6z"/>',
    tube:'<path d="M2 5h6"/><ellipse class="live fill" style="opacity:calc(.35 + .65*var(--v,0))" cx="15" cy="14" rx="7" ry="4.5"/><ellipse cx="15" cy="14" rx="3" ry="1.8"/><path d="M8 5c2 2 3 4 4 6"/><path class="water" d="M2 21c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    wave:'<path d="M2 17c4 0 5-11 12-11 4 0 6 3 5 5-1.4-1.8-4.600-1.4-4.600 1.500 0 3 3 4.500 7.600 4.500"/><path class="water" d="M2 21c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    ballast:'<path d="M3 8h18l-3 11H6z"/><path class="live fill" style="transform-origin:12px 19px;transform:scaleY(var(--v,0))" d="M4.5 9h15l-2.7 9H7.2z"/><path class="water" d="M2 22c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    surf:'<path d="M12 3c4 4 5 9 4 14H8c-1-5 0-10 4-14z"/><path class="live" style="transform-origin:12px 19px;transform:rotate(calc((var(--v,.5) - .5)*50deg))" d="M12 17v5"/><path class="water" d="M2 21c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    wedge:'<path d="M3 7h16l-2 6H4z"/><path class="live fill" style="transform-origin:5px 13px;transform:rotate(calc(var(--v,0)*24deg))" d="M5 13h9v2H5z"/><path class="water" d="M2 21c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    mooring:'<circle class="fill" cx="12" cy="13" r="5.5"/><path d="M12 7.5V4a2 2 0 1 1 3 2"/><path class="water" d="M2 20c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>'
  };
  const svg=name=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>';

  const has=name=>c=>c.gear.has(name);
  // On the longship the engine's place is taken by sixty oars.
  const oarsView=c=>{const o=c.command.engine,out=c.s.oars?.out??0;
    return {name:'Årer',state:o==null?out>.02?'Tages ind':'Inde':out<.98?'Lægges ud':!o?'Ude, hviler':(o>0?'Ror ':'Bakker ')+percent(Math.abs(o)),lit:o!=null,off:c.reason('engine')};};
  const toggle=(name,after)=>(c,p)=>{const on=!p.ordered(name);p.order(name,on||null);if(on)after?.(c,p);};
  const TOOLS=[
    {id:'furl',name:'Rul fok',group:'sail',hint:'',part:'jib',on:has('furl'),detail:'slider',step:.25,
      view:c=>({state:c.g.furl<.01?'Rullet ud':c.g.furl>.99?'Rullet ind':percent(c.g.furl)+' inde',value:c.g.furl,lit:c.g.furl>.01,
        off:c.sail('jib').level<.02&&c.g.furl<.99?'Fokken er rullet ind':c.reason('furl')}),
      slider:{min:0,max:1,get:c=>c.command.furl??0,text:v=>v<.01?'Helt ude':v>.99?'Helt inde':percent(v)+' inde',set:(v,p)=>p.order('furl',v||null),ends:['Ude','Inde']}},
    {id:'release',name:'Slip skøder',group:'sail',key:'KeyL',hint:'L',on:has('release'),
      view:c=>({state:c.g.release?'Sluppet':'Fast',full:c.g.release?'Sluppet. Sejlene blafrer':'Skøderne er fast',pressed:!!c.command.release,off:c.reason('release')}),
      press:toggle('release',(c,p)=>p.order('heaveTo',null))},
    {id:'heaveTo',name:'Læg bi',group:'sail',key:'KeyI',hint:'I',on:has('heaveTo'),
      view:c=>({state:c.g.heaveTo.on?c.g.heaveTo.settled?'Ligger bi':'Lægger bi':'Fra',pressed:!!c.command.heaveTo,busy:c.g.heaveTo.on&&!c.g.heaveTo.settled,off:c.reason('heaveTo')}),
      press:toggle('heaveTo',(c,p)=>{p.order('release',null);p.order('pilot',null);})},
    {id:'vang',name:'Kicker',group:'sail',key:'KeyK',hint:'K',part:'vang',on:has('vang'),detail:'slider',step:.15,
      view:c=>({state:c.g.vang>.8?'Stram':c.g.vang<.3?'Løs':'Halvt',value:c.g.vang,full:percent(c.g.vang)+' stram',lit:c.command.vang!=null,off:c.reason('vang')}),
      slider:{min:0,max:1,get:c=>c.command.vang??global.SailingGear.VANG??.55,text:v=>percent(v)+' stram',set:(v,p)=>p.order('vang',Math.abs(v-(global.SailingGear.VANG??.55))<.02?null:v),ends:['Løs','Stram']}},
    {id:'traveller',name:'Skødevogn',group:'sail',key:'KeyT',hint:'T',part:'traveller',on:has('traveller'),detail:'slider',step:.25,
      view:c=>({state:Math.abs(c.g.traveller)<.04?'Midt':percent(Math.abs(c.g.traveller))+(c.g.traveller<0?' BB':' SB'),value:c.g.traveller,lit:!!c.command.traveller,off:c.reason('traveller')}),
      slider:{min:-1,max:1,get:c=>c.command.traveller??0,text:v=>Math.abs(v)<.04?'Midt':percent(Math.abs(v))+(v<0?' BB':' SB'),set:(v,p)=>p.order('traveller',Math.abs(v)<.04?null:v),ends:['Bagbord','Styrbord']}},
    {id:'preventer',name:'Bomsikring',group:'sail',key:'KeyO',hint:'O',part:'main',on:has('preventer'),
      view:c=>({state:c.g.preventer.on?'Sat':'Fra',full:c.g.preventer.on?'Sat. Bommen kan ikke slå over':'Fra',pressed:!!c.command.preventer,off:c.reason('preventer')}),
      press:toggle('preventer')},

    {id:'board',name:'Sværd',group:'foils',key:'KeyJ',hint:'J',part:'board',on:has('board'),
      view:c=>{const v=c.g.board,goal=c.command.board??1,still=Math.abs(v-goal)<.02;
        return {state:!still?goal>v?'Sænkes':'Løftes':v>.97?'Nede':v<.03?'Oppe':'Halvt',value:v,lit:v<.97,busy:!still,off:c.reason('board')};},
      press:(c,p)=>{const v=c.command.board??1;p.order('board',v>.75?.5:v>.25?0:null);}},
    {id:'rudder',name:'Ror',group:'foils',key:'KeyU',hint:'U',part:'rudder',on:has('rudder'),
      view:c=>{const v=c.g.rudderDown,goal=c.command.rudderUp?0:1,still=Math.abs(v-goal)<.02;
        return {state:!still?goal>v?'Sænkes':'Løftes':v>.5?'Nede':'Oppe',value:v,lit:v<.97,busy:!still,off:c.reason('rudder')};},
      press:toggle('rudderUp')},

    {id:'righting',name:'Rejs båden',group:'crew',on:c=>c.model.id==='laser'||!!c.model.wings,
      view:c=>({state:c.s.recovering?percent(clamp(c.s.recovery||0,0,1)):c.s.capsized?'Kæntret':'Oprejst',value:c.s.recovering?clamp(c.s.recovery||0,0,1):c.s.capsized?0:1,
        lit:!!(c.s.recovering||c.s.capsized),full:c.s.recovering?(c.model.wings?'De to står på sværdet og rejser båden':'Sejleren står på sværdet og rejser båden'):'Båden er kæntret'}),
      status:true},
    {id:'balance',name:'Balancehjælp',group:'crew',key:'KeyN',hint:'N',on:has('balance'),
      view:c=>{const easy=c.env.difficulty==='easy',on=easy||c.command.balance===true;return {state:on?'Til':'Fra',value:+on,lit:on,pressed:easy?undefined:on,off:easy?'På Let er hjælpen altid til. På Svær sætter du selv vægten':'',
        full:on?'Til. De to flytter sig selv indad, når vinden slipper':'Fra. De to giver sig lidt, men går aldrig et helt trin ind'};},
      press:(c,p)=>p.order('balance',c.command.balance===true?null:true)},

    {id:'engine',name:'Motor',group:'engine',hint:'M',on:has('engine'),
      view:c=>{const o=c.command.engine,rpm=c.g.engine.rpm;if(c.model.oars)return oarsView(c);return {state:o==null?rpm>50?'Stopper':'Slukket':rpm<800?'Starter':!o?'Tændt, neutral':(o>0?'Frem ':'Bak ')+percent(Math.abs(o)),lit:o!=null,off:c.reason('engine')};}},
    {id:'pilot',name:'Autopilot',group:'harbour',key:'KeyP',hint:'P',on:has('pilot'),detail:'pilot',
      view:c=>{const p=c.g.pilot,on=p.mode!=='off';return {state:on?p.mode==='wind'?windAngle(p.value):heading(p.value):'Fra',full:on?p.mode==='wind'?'Holder vinklen til vinden':'Holder kursen':'Fra',
        value:on&&p.mode==='course'?90-p.value/DEG:0,pressed:!!c.command.pilot,off:c.reason('pilot')};},
      press:(c,p)=>{if(c.command.pilot)p.order('pilot',null);else{p.order('heaveTo',null);p.order('pilot',{mode:'course',value:c.s.theta});}}},
    {id:'anchor',name:'Anker',group:'harbour',hint:'R',part:'anchor',on:has('anchor'),detail:'anchor',
      view:c=>{const a=c.g.anchor,A=global.TackAnchor;return {state:A.word(a),full:A.sentence(a),
        lit:a.phase!=='stowed',busy:A.tone(a)==='work'||a.dragging,pressed:!!c.command.anchor,off:c.reason('anchor')};},
      press:(c,p)=>global.TackAnchor.press(c,p)},
    {id:'berth',name:'Fortøj',group:'harbour',hint:'',on:c=>c.gear.has('berth')&&c.model.kind!=='motor',
      view:c=>{const b=c.g.berth;return {state:b.phase==='fast'?'Fast':b.phase==='taking'?!c.command.berth?'Kaster los':b.reason?'Når ikke ind':'Haler ind':b.distance<30?metres(b.distance):'Fri',
        full:b.phase==='fast'?'Fortøjet ved '+b.name:b.phase==='taking'?!c.command.berth?'Linerne tages ind':b.reason||'Linerne sættes':b.distance<30?metres(b.distance)+' til broen':'Fri af broen',
        pressed:!!c.command.berth,busy:b.phase==='taking'&&!b.reason,off:c.reason('berth')};},
      press:toggle('berth',(c,p)=>{p.order('pilot',null);p.order('engine',c.command.engine==null?null:0);})},
    {id:'fenders',name:'Fendere',group:'harbour',hint:'',part:null,on:has('fenders'),
      view:c=>{const f=c.g.fenders,goal=c.command.fenders?1:0,still=Math.abs(f.out-goal)<.02;
        return {state:f.jammed?'Ingen plads':!still?goal?'Sættes':'Tages ind':goal?'Ude':'Inde',value:f.out,pressed:!!goal,off:c.reason('fenders')};},press:toggle('fenders')},
    {id:'mooring',name:'Bøje',group:'harbour',hint:'',part:'mooring',on:has('mooring'),
      view:c=>{const m=c.g.mooring;return {state:m.phase==='fast'?'Fast':m.distance<200?metres(m.distance):'Fri',full:m.phase==='fast'?'Fortøjet ved bøjen':m.distance<200?metres(m.distance)+' til bøjen':'Fri',
        pressed:!!c.command.mooring,off:c.reason('mooring')};},press:toggle('mooring',(c,p)=>p.order('pilot',null))},
    {id:'tube',name:'Badering',group:'leg',part:null,on:has('tube'),detail:'slider',step:1,
      view:c=>{const o=!!c.command.tube,hold=!!c.command.tubeHold,t=c.g.tube,on=t?t.riders.filter(r=>r.on).length:0,all=t?.riders.length??c.command.tubeRiders??2;
        return {state:!o?'Inde':hold?'Holder fast':'Ude',full:!o?'Ringen ligger i båden':!all?'Ringen er ude uden nogen på':'Ringen er ude, '+on+' af '+all+' på'+(hold?'. De holder fast':'. Kun hårde sving begge veje med fuld gas smider dem af'),value:+o,pressed:o,off:c.reason('tube')};},
      press:(c,p)=>{if(!c.command.tube)p.order('tube',true);else if(!c.command.tubeHold)p.order('tubeHold',true);else{p.order('tube',null);p.order('tubeHold',null);}},
      slider:{min:0,max:3,get:c=>c.command.tubeRiders??2,text:v=>riders(Math.round(v)),set:(v,p)=>p.order('tubeRiders',Math.round(v)),ends:['Tom','3']}},
    // One press for the big wave: every tank full, the wedge down and a gate
    // out, to starboard unless a side was chosen. The next press empties her.
    {id:'wave',name:'Bølge',group:'leg',part:null,on:has('ballast'),
      view:c=>{const on=waving(c),now=c.g.ballast??0,filling=on&&now<.99;
        return {state:!on?'Fra':filling?'Fylder '+percent(now):'Klar',full:!on?'Tryk for den store bølge':(filling?'Fylder tankene, ':'Klar. Fulde tanke, ')+'bølge i '+(c.command.surf<0?'bagbord':'styrbord')+' side. Hold 10–11 knob',value:on?now:0,lit:on,busy:filling,off:c.reason('ballast')};},
      press:(c,p)=>{const on=waving(c);p.order('ballast',on?null:1);if(c.gear.has('wedge'))p.order('wedge',on?null:1);if(c.gear.has('surf'))p.order('surf',on?null:c.command.surf||1);}},
    {id:'surf',name:'Surf-side',group:'leg',part:null,on:has('surf'),
      view:c=>{const o=c.command.surf??0;return {state:!o?'Fra':o<0?'Bagbord':'Styrbord',full:!o?'Begge klapper er inde':'Bølgen til surf i '+(o<0?'bagbord':'styrbord')+' side',value:(o+1)/2,lit:!!o,off:c.reason('surf')};},
      // Off, port, starboard and off again, also with the big wave on: each of
      // the wave's three works by itself (owner, 31 Dec).
      press:(c,p)=>{const o=c.command.surf??0;p.order('surf',!o?-1:o<0?1:null);}},
    {id:'ballast',name:'Ballast',group:'leg',part:null,on:has('ballast'),detail:'slider',step:.25,
      view:c=>{const goal=c.command.ballast??0,now=c.g.ballast??0,still=Math.abs(now-goal)<.01,kg=Math.round(now*(c.model.ballast?.max??0)/10)*10;
        return {state:!still?goal>now?'Fylder':'Tømmer':now<.01?'Tom':percent(now),full:now<.01&&still?'Tankene er tomme':(still?'':(goal>now?'Fylder, ':'Tømmer, '))+kg+' kg vand i tankene',value:now,lit:goal>0||now>.01,busy:!still,off:c.reason('ballast')};},
      press:(c,p)=>p.order('ballast',c.command.ballast?null:1),
      slider:{min:0,max:1,get:c=>c.command.ballast??0,text:v=>v<.01?'Tom':percent(v)+' fyldt',set:(v,p)=>p.order('ballast',v||null),ends:['Tom','Fuld']}},
    {id:'wedge',name:'Wedge',group:'leg',part:null,on:has('wedge'),
      view:c=>{const o=c.command.wedge??0;return {state:!o?'Oppe':o<1?'Halvt nede':'Nede',full:!o?'Pladen under hækken er oppe':'Pladen presser hækken ned',value:o,lit:!!o,off:c.reason('wedge')};},
      press:(c,p)=>{const o=c.command.wedge??0;p.order('wedge',!o?.5:o<1?1:null);}},
    // In the harbour group, the same as the short press on E. Only there when she
    // lies made fast where one can step ashore.
    {id:'ashore',name:'Gå i land',group:'harbour',part:null,hint:'',on:()=>!!global.SAILING_GAME?.walker?.spot,
      view:()=>({state:'Til fods',full:'Gå op på kajen',off:''}),press:()=>global.SAILING_GAME.walker.act()},
    {id:'land',name:'Fra land',group:'harbour',part:null,on:c=>!!global.TackLaunch?.has(c.model.id),
      view:()=>({state:'Bil og trailer',full:'Start på land med pickup og trailer. Bak ned ad rampen, og slæk spillet',off:global.FriVindLobby?.fleet?.session?'Kun når du sejler alene':''}),press:()=>global.TackLaunch.now.fromLand()}
  ];
  const waving=c=>c.command.ballast===1&&(!c.gear.has('wedge')||c.command.wedge===1)&&(!c.gear.has('surf')||!!c.command.surf);
  const riders=n=>n?n+(n===1?' person':' personer'):'Tom ring';
  // Orders the crew may refuse or give up. They are taken back, so that a
  // control never claims something the boat is not doing.
  const HELD={anchor:g=>g.anchor.phase!=='stowed',heaveTo:g=>g.heaveTo.on,preventer:g=>g.preventer.on,mooring:g=>g.mooring.phase==='fast',berth:g=>g.berth.phase!=='free',pilot:g=>g.pilot.mode!=='off'};
  const LOST={anchor:'Ankeret er oppe.',heaveTo:'Båden ligger ikke længere bi.',preventer:'Bomsikringen er sluppet.',mooring:'Båden er fri af bøjen.',berth:'Linerne er inde.'};
  const DROPPED={hand:'Autopiloten er slået fra. Du styrer selv.',slow:'Autopiloten slog fra. Båden har for lidt fart.',capsize:'Autopiloten slog fra.'};

  const make=(tag,attributes={},...children)=>{
    const element=document.createElement(tag);
    for(const [key,value] of Object.entries(attributes))if(key==='html')element.innerHTML=value;else if(value!=null)element.setAttribute(key,value);
    element.append(...children);return element;
  };

  // What each tool does, for the help panel.
  const OARS_DOES='M og så 4 tager sejlet ned og lægger årerne ud. ↑ og ↓ sætter takten frem og bak, mellemrum lader roerne hvile, og X bremser. Q drejer stævnen mod styrbord og E mod bagbord: den ene side ror, den anden bakker. Spurter de længe, bliver de trætte. M igen tager årerne ind og sætter sejlet.';
  const DOES={
    ashore:'Gå fra båden op på kajen, når hun er fortøjet. Kort tryk på E, eller H og så E (eller tallet ud for Gå i land). E igen ved båden går om bord.',
    wave:'Ét tryk fylder tankene helt, mest agter, sænker wedgen og vælger surf-side, så bølgen bliver stor. Tryk igen for at tømme.',ballast:'Pumperne fylder eller tømmer tankene i bunden. Fuld ballast gør båden 1700 kg tungere og sætter den dybere.',surf:'Vælg i hvilken side bølgen til surf skal dannes: fra, bagbord eller styrbord.',wedge:'En plade under hækken presser hækken ned: oppe, halvt eller helt nede.',
    furl:'Forsejlet rulles ind i trin. Skift+F ruller det ud.',release:'Sejlene blafrer, og farten går af båden.',heaveTo:'Båden ligger næsten stille, mens fokken står bak.',
    vang:'Stram kickeren, så bommen holdes nede. Skift+K slækker.',traveller:'Flyt skødevognen mod styrbord. Skift+T flytter den mod bagbord.',preventer:'Sæt bomsikring på læns, så bommen ikke slår over.',
    board:'Løft sværdet i trin. Med sværdet oppe driver båden mere til siden, men glider lettere.',rudder:'Løft roret op eller sænk det. Med roret oppe kan båden næsten ikke styres.',
    balance:'På Svær sætter du selv vægten med 1, 2 og 3, og de to giver sig kun lidt inden for trinnet. Slå hjælpen til, hvis de to selv skal gå ind, når vinden slipper. De går aldrig længere ud, end du har valgt.',
    engine:'M og så 4 tager sejlene ned og starter motoren. ↑ og ↓ giver gas frem og bak, mellemrum er neutral, og X bremser. Q drejer stævnen mod styrbord og E mod bagbord med bovpropellen. M og så 4 igen sætter sejlene, som de var.',pilot:'Autopiloten holder kursen. Rører du roret, styrer du selv.',
    anchor:'R, H og så 5 eller ankerknappen. Slip anker, når farten er under 2 knob. Linen stopper selv ved 5 gange dybden, og Hal ind tager ankeret op. 8 haler 5 meter line ind, og 9 slipper 5 meter mere.',berth:'Gør fast ved en bro, eller kast los.',fenders:'Sæt fendere ud, eller tag dem ind.',mooring:'Gør fast ved en bøje, eller slip den.',tube:'Sæt badering ud på 18 meter reb. Tryk igen, så holder de fast, og en tredje gang tager ringen ind. Skyderen vælger 1 til 3 personer.',land:'Begynd på land med pickup og trailer. Bak ned ad rampen, og sæt båden i vandet.'
  };

  // A grey button says why in two or three words. The whole reason is in its
  // title and is said when it is pressed.
  const BRIEF=[[/kæntret/,'Kæntret'],[/høj fart/,'For høj fart'],[/lidt fart/,'For lidt fart'],[/lidt vind/,'For lidt vind'],[/dybt/,'For dybt'],[/lavt vand/,'For lavt'],
    [/fra broen/,'Ingen bro'],[/fra bøjen/,'Ingen bøje'],[/fast$|fortøjet$/,'Ligger fast'],[/rullet ind/,'Rullet ind'],[/Bommen/,'Bom inde'],[/Luf op/,'Luf op først'],[/store forsejl/,'Spiler er oppe']];
  const brief=reason=>BRIEF.find(([test])=>test.test(reason))?.[1]||reason;

  // The big sails are set from the sail chooser. The panel still knows them:
  // they can be pressed on the boat, and a dock may offer one when it fits.
  const sailTool=(type,name)=>({id:type,name,part:type,sail:type,group:'extra',on:c=>type==='main'?c.model.kind!=='motor':type==='jib'?!!c.model.jibArea:!!c.model.extraSails?.includes(type),
    view:c=>{const w=c.sail(type),moving=w.phase==='rising'||w.phase==='lowering';
      return {name:type==='main'&&c.model.rigidWing?'Vinge':name,state:moving?percent(Math.min(.99,w.level)):w.text,full:w.text,value:w.level,pressed:w.ordered,busy:w.phase==='waiting',off:w.blocked};},
    press:(c,p)=>p.api.toggleSail(type)});
  const SAILS=[['main','Storsejl'],['jib','Fok'],['code0','Code 0'],['gennaker','Gennaker'],['spinnaker','Spiler']].map(entry=>sailTool(...entry));
  const ALL=[...TOOLS,...SAILS];

  // The keys that do a tool's work. F, G, H, J and M open groups, so a tool
  // with one of those, or with none, shows the way through its group.
  const keys=tool=>{const own=tool.hint;return own&&!'FGHJM'.includes(own)?own:global.TackKeyGroups?.now?.path(tool.id)||own;};

  class GearPanel{
    constructor(api){
      this.api=api;this.views=new Map();this.changed=new Set();this.boat=null;this.pending={};this.noticed='';this.reasons={};this.reasonsAt=-1;
      this.pointer();
    }

    // What every tool looks at. One object is reused for all of them.
    context(){
      const {api}=this,s=api.state(),env=api.env(),G=global.SailingGear,c=this.c??={gear:new Set(),reason:name=>this.reasons[name]||'',sail:type=>api.sail(type)};
      c.s=s;c.env=env;c.model=api.model();c.command=global.TackGear?.command||{};c.g=G?G.read(s,env):IDLE;
      return c;
    }
    tools(group){const c=this.context();return (group==='extra'?SAILS:TOOLS).filter(t=>(!group||t.group===group)&&t.on(c));}
    tool(id){return ALL.find(t=>t.id===id);}
    ordered(name){return !!global.TackGear?.command[name];}
    order(name,value){
      global.TackGear?.order(name,value);
      if(HELD[name])if(value)this.pending[name]={at:performance.now(),held:false};else delete this.pending[name];
    }
    say(text,seconds=4){this.api.toast(text,seconds);}

    // ---- Buttons ----------------------------------------------------------
    // The name over an icon and the state.
    button(tool){
      const name=make('span',{class:'gear-name'},tool.name),state=make('small',{class:'gear-state','aria-hidden':'true'}),full=make('span',{class:'sr-only'});
      const root=make(tool.status?'div':'button',{class:'gear-tool gear-card','data-tool':tool.id,...(tool.status?{role:'status'}:{type:'button','aria-keyshortcuts':tool.hint?.length===1?tool.hint:null})});
      const key=make('kbd',{'aria-hidden':'true'}),parts={root,tool,name,state,full,key};
      const face=make('span',{class:'gear-face',html:tool.sail?sailIcon(tool.sail):svg(tool.icon||tool.id)});parts.svg=face.firstElementChild;
      face.append(state);root.append(face,name,full);if(!tool.status)root.append(key);
      if(tool.detail)root.setAttribute('aria-haspopup','dialog');
      root.onclick=event=>{this.press(tool,root);if(event.detail&&!tool.detail)this.api.focusSea();};
      root.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')this.light(tool.part||null);});
      root.addEventListener('pointerleave',()=>this.light(null));
      this.views.set(root,parts);
      if(this.api.state())this.draw(parts,this.context());
      return root;
    }
    drop(container){for(const root of this.views.keys())if(container.contains(root))this.views.delete(root);container.replaceChildren();}
    // Every write is compared first, so that a quiet boat costs no layout.
    draw(parts,c){
      const {root,tool}=parts,v=tool.view(c),{setText}=this.api,name=v.name||tool.name;
      const using=v.pressed||v.lit,off=v.off&&!v.pressed?v.off:'';
      setText(parts.name,name);setText(parts.state,off&&!using?brief(off):v.state);
      const full=v.full||v.state,said=': '+full+(off?'. '+off:'');
      setText(parts.full,said);
      // Fra land has its own card, and the browser's tooltip would lie over it.
      const hint=keys(tool);setText(parts.key,hint);
      const title=tool.id==='land'&&!off?'':name+' · '+(off||full)+(hint?' ('+hint+')':'');
      if(parts.title!==title)root.title=parts.title=title;
      if(parts.on!==!!using)root.toggleAttribute('data-on',parts.on=!!using);
      if(parts.busy!==!!v.busy)root.toggleAttribute('data-busy',parts.busy=!!v.busy);
      if(!tool.status){
        if(v.pressed!==undefined&&parts.pressed!==!!v.pressed)root.setAttribute('aria-pressed',String(parts.pressed=!!v.pressed));
        if(parts.off!==!!off)root.setAttribute('aria-disabled',String(parts.off=!!off));
      }
      if(parts.svg&&v.value!==undefined){const value=v.value.toFixed(2);if(parts.value!==value)parts.svg.style.setProperty('--v',parts.value=value);}
    }

    // One press sets a thing going. What needs more than on and off opens its
    // own small panel, and there it is also taken back.
    press(tool,anchor){
      if(!this.api.ready()||tool.status)return;
      const c=this.context();this.readReasons(c,true);
      const v=tool.view(c);this.api.wake();
      if(tool.sail){tool.press(c,this);if(v.off)this.say(v.off);this.update();return;}
      if(v.off&&!v.pressed){this.say(v.off+(/[.!]$/.test(v.off)?'':'.'));return;}
      if(tool.id==='anchor'){
        // In look B the dial is the button. In look A it opens the card, and
        // lets the anchor go when that is the next thing to do.
        const b=global.TackAnchor.look==='b';
        if(b||global.TackAnchor.next(c.g.anchor,c.command)==='slip')tool.press(c,this);
        // The strip has the button from here on, so an open group is put away.
        if(b)this.layout?.close();else if(anchor)this.layout?.fold(tool,anchor);
        this.update();return;
      }
      if(!v.pressed||!tool.detail)tool.press?.(c,this);
      if(tool.detail&&anchor)this.layout?.fold(tool,anchor);
      this.update();
    }
    turnOff(tool){tool.press(this.context(),this);this.update();}
    readReasons(c,now){
      const time=performance.now();if(!now&&time-this.reasonsAt<220&&this.reasonsFor===c.s.boatId)return;
      this.reasonsAt=time;this.reasonsFor=c.s.boatId;const G=global.SailingGear;
      for(const name of c.gear){
        // What is already in use can always be taken back.
        const using=name==='rudder'?c.command.rudderUp:HELD[name]&&HELD[name](c.g);
        this.reasons[name]=using||G.available(c.s,c.env,name).ok?'':G.available(c.s,c.env,name).reason||'Kan ikke bruges nu';
      }
    }

    update(){
      if(!this.api.state())return;
      const c=this.context();
      if(this.boat!==c.model.id){
        this.boat=c.model.id;this.pending={};this.reasons={};this.reasonsAt=-1;this.light(null);
        c.gear=new Set(global.SailingGear?.list(c.model.id)||[]);this.readReasons(c,true);this.layout?.build();this.fillHelp(c);
      }
      this.readReasons(c);this.settle(c);this.anchorButtons(c);
      if(global.TackAnchor)(this.anchorWatch??=new global.TackAnchor.Watch((text,seconds)=>this.say(text,seconds))).update(c.g.anchor,c.model.id,c.gear.has('engine')||c.model.kind==='motor');
      if(global.TackKnocks)(this.knocks??=new global.TackKnocks.Teller((text,seconds)=>this.say(text,seconds))).update(c.s,c.env);
      for(const parts of this.views.values())this.draw(parts,c);
      this.layout?.update(c);
      if(global.TackAnchor?.look==='b'&&c.gear.has('anchor'))(this.strip??=new global.TackAnchor.Strip(()=>{
        if(!this.api.ready())return;global.TackAnchor.press(this.context(),this);this.api.wake();this.update();this.api.focusSea();
      })).update(c.g.anchor,c.command);else if(this.strip){this.strip.remove();this.strip=null;}
    }
    // The anchor is always at hand, also where the dials are put away: on the
    // narrow dock, and on a phone's whole dock under sail, beside Mere.
    anchorButtons(c){
      if(!this.spare){
        const places=[document.getElementById('slimDock'),document.querySelector('#sailingDock .dock-navigation')];if(!places[0]||!places[1])return;
        this.spare=places.map((place,i)=>{
          const b=make('button',{type:'button',class:i?'dock-anchor':'slim-anchor','aria-haspopup':'dialog',html:svg('anchor')+'<b></b><kbd aria-hidden="true">R</kbd>'});
          b.onclick=event=>{this.press(this.tool('anchor'),b);if(event.detail)this.api.focusSea();};
          if(i)place.insertBefore(b,document.getElementById('dockMore'));else place.append(b);return b;
        });
      }
      const has=c.gear.has('anchor'),out=has&&c.g.anchor.phase!=='stowed',word=out?Math.round(c.g.anchor.rode||0)+' m':'Anker';
      for(const b of this.spare){
        if(b.hidden===has)b.hidden=!has;
        if(!has)continue;
        this.api.setText(b.querySelector('b'),b.className==='slim-anchor'&&out?'Anker '+word:word);b.toggleAttribute('data-on',out);b.setAttribute('aria-label','Anker'+(out?': '+word+' line':''));
      }
    }
    // Orders the crew refuses or gives up are taken back.
    fillHelp(c){
      const threads=document.getElementById('telltaleHelp');if(threads)threads.hidden=c.model.kind==='motor';
      const list=document.getElementById('gearHelp');if(!list)return;
      list.replaceChildren(...TOOLS.filter(t=>DOES[t.id]&&t.on(c)).flatMap(t=>[make('span',{},keys(t)||(t.group==='harbour'?'H':'F')),make('span',{},make('b',{},(t.id==='engine'&&c.model.oars?'Årer':t.name)+': '),t.id==='engine'&&c.model.oars?OARS_DOES:DOES[t.id])]));
    }
    settle(c){
      const stuck=c.g.berth?.reason||'';if(stuck!==this.stuck){this.stuck=stuck;if(stuck)this.say(stuck+'.',6);}
      const now=performance.now();
      for(const name in this.pending){
        const p=this.pending[name];
        if(!c.command[name]){delete this.pending[name];if(name==='pilot'&&p.held)this.pilotLost(c);continue;}
        const held=HELD[name](c.g);
        if(held)p.held=true;
        else if(p.held||now-p.at>2500){
          this.order(name,null);
          if(name==='pilot')this.pilotLost(c);else if(p.held)this.say(LOST[name]);
        }
      }
      // A boat taken over in mid-sail, for example after a lost connection.
      for(const name in HELD)if(c.command[name]&&!this.pending[name])this.pending[name]={at:now,held:HELD[name](c.g)};
    }
    pilotLost(c){this.say(DROPPED[c.s.gear?.pilot?.dropped]||DROPPED[this.steered?'hand':'slow']);}
    // The sailor's own hand on helm or sheet ends what the crew was holding.
    hands(steer,sheet){
      this.steered=!!steer;const command=global.TackGear?.command;if(!command)return;
      if(command.heaveTo&&(steer||sheet)){this.order('heaveTo',null);this.say('Du styrer selv. Båden ligger ikke længere bi.');}
      if(command.release&&sheet){this.order('release',null);this.say('Skøderne er fat igen.');}
      if(command.pilot&&steer&&this.pending.pilot?.held){this.order('pilot',null);this.say(DROPPED.hand);}
    }
    // What is in use, in one line.
    inUse(c=this.context()){
      const list=[],g=c.g,a=g.anchor;
      if(a.phase!=='stowed')list.push(global.TackAnchor.sentence(a)+(a.phase==='down'?' · dybde '+metres(a.depth)+' · line '+whole(a.rode)+' m':''));
      if(g.pilot.mode!=='off')list.push('Autopilot '+(g.pilot.mode==='wind'?windAngle(g.pilot.value):heading(g.pilot.value)));
      if(g.heaveTo.on)list.push(g.heaveTo.settled?'Ligger bi':'Lægger bi');
      if(g.release)list.push('Skøderne er sluppet');
      if(g.preventer.on)list.push('Bomsikring sat');
      if(g.berth.phase!=='free')list.push(g.berth.phase==='fast'?'Fortøjet ved '+g.berth.name:g.berth.reason||(c.command.berth?'Linerne sættes':'Linerne tages ind'));
      if(g.mooring.phase==='fast')list.push('Fortøjet ved bøjen');
      if(c.gear.has('board')&&g.board<.97)list.push(g.board<.03?'Sværdet er oppe':'Sværdet er '+percent(g.board)+' nede');
      if(c.gear.has('rudder')&&g.rudderDown<.97)list.push('Roret er oppe');
      return list;
    }

    // ---- Controls with more than on and off --------------------------------
    controls(tool){
      const {setText}=this.api,root=make('div',{class:'gear-controls','data-detail':tool.id});let sync;
      const row=()=>{const r=make('div',{class:'gear-row'});root.append(r);return r;};
      const button=(to,text,label,act)=>{const b=make('button',{type:'button','aria-label':label,title:label},text);b.onclick=()=>{if(this.api.ready()){act(this.context());this.update();}};to.append(b);return b;};
      const cell=(to,label)=>{const b=make('b');to.append(make('span',{class:'gear-reading'},make('small',{},label),b));return b;};
      if(tool.detail==='slider'){
        const {slider}=tool,output=make('output',{for:'gear-'+tool.id}),input=make('input',{type:'range',class:'sheet-range',id:'gear-'+tool.id,min:slider.min*100,max:slider.max*100,step:1,'aria-label':tool.name+'. '+slider.ends.join(' til ')});
        const line=row();line.classList.add('gear-slide');line.append(input);row().append(make('small',{},slider.ends[0]),output,make('small',{},slider.ends[1]));let dragging=false;
        input.onpointerdown=()=>{dragging=true;};input.onpointerup=input.onpointercancel=()=>{dragging=false;};
        input.oninput=()=>{slider.set(+input.value/100,this);this.update();};
        // A second press on the tool only opens this, so the tube is held on to
        // and taken in from here.
        let hold,take;
        if(tool.id==='tube'){const r=row();hold=button(r,'Holder fast','Bed dem holde fast',c=>this.order('tubeHold',c.command.tubeHold?null:true));
          take=button(r,'Tag ind','Tag baderingen ind',c=>{const out=!c.command.tube;this.order('tube',out?true:null);this.order('tubeHold',null);});}
        sync=c=>{
          if(hold){const out=!!c.command.tube;hold.disabled=!out;hold.setAttribute('aria-pressed',String(!!c.command.tubeHold));
            setText(take,out?'Tag ind':'Sæt ud');const label=out?'Tag baderingen ind':'Sæt baderingen ud';if(take.title!==label){take.title=label;take.setAttribute('aria-label',label);}}
          const v=slider.get(c),value=String(Math.round(v*100));
          if(!dragging&&input.value!==value)input.value=value;
          const fill=((input.value/100-slider.min)/(slider.max-slider.min)*100).toFixed(0)+'%';
          if(input.style.getPropertyValue('--fill')!==fill)input.style.setProperty('--fill',fill);
          setText(output,slider.text(v,c));input.setAttribute('aria-valuetext',output.textContent);input.disabled=!!tool.view(c).off;
        };
      }else if(tool.detail==='pilot'){
        const top=row(),turns=row(),course=button(top,'Hold kurs','Hold kursen',()=>this.pilotHold('course')),wind=button(top,'Hold vindvinkel','Hold vinklen til vinden',()=>this.pilotHold('wind')),turn=degrees=>()=>this.pilotTurn(degrees);
        const steps=[button(turns,'−10°','10 grader mod bagbord',turn(-10)),button(turns,'−1°','1 grad mod bagbord',turn(-1))];
        const value=make('output');turns.append(value);
        steps.push(button(turns,'+1°','1 grad mod styrbord',turn(1)),button(turns,'+10°','10 grader mod styrbord',turn(10)));
        const stop=button(top,'Slå fra','Slå autopiloten fra (P)',()=>this.order('pilot',null));
        sync=c=>{const p=c.command.pilot;course.setAttribute('aria-pressed',String(p?.mode==='course'));wind.setAttribute('aria-pressed',String(p?.mode==='wind'));
          for(const b of [...steps,stop])b.disabled=!p;
          setText(value,!p?'Fra':p.mode==='wind'?windAngle(p.value):heading(p.value));};
      }else{
        const A=global.TackAnchor,now=make('p',{class:'anchor-now',role:'status'}),picture=new A.Picture();root.classList.add('anchor-controls');
        const go=button(root,'Slip anker','Slip anker (R)',c=>A.press(c,this));go.className='anchor-go';
        const read=row(),meter=make('div',{class:'anchor-scope','aria-hidden':'true'},make('i'));
        const rode=cell(read,'Line ude'),depth=cell(read,'Dybde'),scope=cell(read,'Forhold'),hold=cell(read,'Træk');
        const graded=make('small',{class:'anchor-grade'});root.append(meter,graded,now,picture.root);
        const work=row(),less=button(work,'Hal 5 m ind','Hal 5 meter line ind (8)',()=>this.stepRode(-5)),more=button(work,'Slip 5 m mere','Slip 5 meter mere line (9)',()=>this.stepRode(5));
        const note=make('p');root.append(note);
        sync=c=>{
          const a=c.g.anchor,down=a.phase==='down',out=a.phase!=='stowed',v=tool.view(c),step=A.next(a,c.command),off=step==='slip'&&!out&&v.off,f=A.figures(a);
          setText(go,A.LABEL[step]);go.dataset.step=step;go.disabled=!!off;if(go.title!==A.LABEL[step]+' (R)'){go.title=A.LABEL[step]+' (R)';go.setAttribute('aria-label',go.title);}
          setText(now,A.sentence(a));if(now.dataset.tone!==A.tone(a))now.dataset.tone=A.tone(a);picture.update(a,c.s,c.model);
          setText(depth,f.depth);setText(rode,f.rode);setText(scope,f.scope);
          // The bar is full at eight times the depth; the green part is five to seven.
          const fill=Math.min(100,out?(a.scope||0)/8*100:0).toFixed(0)+'%';if(meter.firstChild.style.width!==fill)meter.firstChild.style.width=fill;
          meter.dataset.grade=graded.dataset.grade=f.grade;setText(graded,A.GRADE[f.grade]);
          setText(hold,down||a.stage==='hauling'||a.stage==='breaking'?a.load<9950?whole(a.load/9.81)+' kg':(a.load/9810).toFixed(1).replace('.',',')+' t':'–');hold.toggleAttribute('data-warn',!!a.dragging);
          less.disabled=more.disabled=!down;work.hidden=step!=='haul';
          setText(note,off?off+'.':out?A.advice(a,c.gear.has('engine')||c.model.kind==='motor'):'');
        };
      }
      root.addEventListener('pointerup',event=>{if(event.target.closest('button'))this.api.focusSea();});
      return {root,sync};
    }
    toggleEngine(){
      const c=this.context();if(!this.api.ready())return;
      if(!c.gear.has('engine')){this.say('Denne båd har ingen motor.');return;}
      this.readReasons(c,true);const off=this.reasons.engine;
      if(c.command.engine!=null)this.stopEngine();else if(off)this.say(off+'.');else this.order('engine',0);
      this.api.wake();this.update();
    }
    stopEngine(){this.order('engine',null);this.order('bow',null);}
    // From -1, her bow to port, to 1, her bow to starboard.
    setBow(v){this.order('bow',v||null);}
    setEngine(v){this.order('engine',v);if(v){this.order('heaveTo',null);if(this.ordered('berth'))this.order('berth',null);}}
    stepEngine(by){const now=global.TackGear?.command.engine??0,next=clamp(Math.round((now+by)*10)/10,-1,1);this.setEngine(now*next<0?0:next);}
    pilotHold(mode){const {s}=this.context();this.order('pilot',{mode,value:mode==='course'?s.theta:s.wind?.twa??0});}
    // Plus is to starboard in both modes. That lowers theta, and brings a wind on
    // the starboard side closer to the bow.
    pilotTurn(degrees){const p=global.TackGear?.command.pilot;if(p)this.order('pilot',{mode:p.mode,value:wrap(p.value-degrees*DEG)});}
    // One notch on a tool that slides.
    step(tool,sign){
      const c=this.context(),{slider}=tool,off=tool.view(c).off;if(off){this.say(off+'.');return;}
      const next=clamp(slider.get(c)+sign*tool.step,slider.min,slider.max);
      slider.set(Math.round(next*100)/100,this);this.say(tool.name+': '+slider.text(next,c),2);
    }
    stepRode(by){
      const a=this.context().g.anchor;if(a.phase!=='down'){this.say('Ankeret skal ligge på bunden først.');return;}
      const most=global.SailingGear.ANCHOR?.[this.boat],full=most?most.chain+most.rope:120;
      this.order('rode',clamp(Math.round(((global.TackGear.command.rode??a.wanted)+by)/5)*5,Math.ceil(a.depth*1.2),full));
    }

    // Returns true when the key belongs to a tool on this boat.
    key(event){
      const {code,shiftKey,repeat}=event;if(!this.api.ready()||!this.boat)return false;
      // Held down, G looks around, so its dial waits for tap below.
      if(code!=='KeyG'&&this.layout?.dials.key(event))return true;
      const c=this.context(),run=act=>{act();this.api.wake();this.update();return true;};
      // Å is Detaljer, as every letter is taken.
      if(code==='BracketLeft'){if(!repeat)document.getElementById('telemetryToggle').click();return true;}
      // Where there is no engine, M says so.
      if(code==='KeyM'&&c.model.kind!=='motor'&&!c.gear.has('engine')){if(!repeat)this.toggleEngine();return true;}
      if(c.gear.has('engine')){
        const push=sign=>{const off=c.command.engine==null,now=c.command.engine??0;if(now)this.stepEngine(sign*.1);else this.setEngine(sign*.5);
          const v=c.command.engine;this.say((c.model.oars?off?'Årerne ud: ':'Årer: ':off?'Motoren starter: ':'Motor: ')+(v?(v>0?'frem ':'bak ')+percent(Math.abs(v)):'neutral'),2);};
        if(code==='Comma')return run(()=>push(-1));
        if(code==='Period')return run(()=>push(1));
      }
      // The anchor is R, and also H and then 5, on every boat that has one (owner, 29 Dec).
      if((code==='KeyR'||(code==='Digit5'||code==='Numpad5')&&this.layout?.group==='harbour')&&c.gear.has('anchor')){
        const anchor=this.tool('anchor');
        if(!repeat){if(c.g.anchor.phase!=='stowed'||anchor.view(c).pressed)run(()=>this.turnOff(anchor));else this.press(anchor);}
        return true;
      }
      if((code==='Digit8'||code==='Digit9')&&c.g.anchor.phase!=='stowed')return run(()=>this.stepRode(code==='Digit9'?5:-5));
      const tool=TOOLS.find(t=>t.key===code&&t.on(c));if(!tool)return false;
      if(tool.step)return run(()=>this.step(tool,shiftKey?-1:1));
      if(!repeat){if(tool.view(c).pressed||tool.id==='anchor'&&c.g.anchor.phase!=='stowed')run(()=>this.turnOff(tool));else this.press(tool);}
      return true;
    }
    // A short press on a key that does something else while it is held.
    tap(code){return this.api.ready()&&!!this.layout?.dials.key({code});}
    escape(){return !!this.layout?.close()||!!this.card?.reveal(false);}

    // ---- The boat itself -------------------------------------------------
    pointer(){
      const sea=document.getElementById('sea');let down=null,movedAt=0,idle=0;
      this.sea=sea;this.tip=make('div',{class:'part-tip','aria-hidden':'true',hidden:''},make('b'),make('small'),make('kbd'));
      document.getElementById('hud').append(this.tip);
      sea.addEventListener('pointerdown',event=>{
        // A part's card waits for the press to end: a drag only turns the camera.
        this.hover(null);if(!this.card?.shown)this.layout?.close();
        down=event.isPrimary&&event.button===0?{id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now()}:null;
      });
      sea.addEventListener('pointerup',event=>{
        const from=down;down=null;
        if(!from||from.id!==event.pointerId||performance.now()-from.at>700||!this.api.ready())return;
        const touch=event.pointerType!=='mouse';
        if(Math.hypot(event.clientX-from.x,event.clientY-from.y)>(touch?10:5))return;
        // The people aboard come before the parts of the boat.
        const about=global.TackGuestsView?.click(this.api.scene(),event.clientX,event.clientY);
        if(about!=null){if(about)this.say(about,2.5);return;}
        this.card?.press(global.SailingGearView?.pick(this.api.scene(),event.clientX,event.clientY,touch?24:14)||null,event);
      });
      sea.addEventListener('pointercancel',()=>{down=null;});
      sea.addEventListener('pointermove',event=>{
        if(event.pointerType!=='mouse')return;
        if(event.buttons||!this.api.ready()){this.hover(null);return;}
        const now=performance.now();if(now-movedAt<70)return;movedAt=now;
        const part=global.SailingGearView?.pick(this.api.scene(),event.clientX,event.clientY,14)||null;
        this.hover(part,event.clientX,event.clientY);
        clearTimeout(idle);if(part)idle=setTimeout(()=>this.hover(null),2600);
      });
      sea.addEventListener('pointerleave',()=>this.hover(null));
    }
    hover(part,x=0,y=0){
      if(!part&&!this.hovered)return;
      const {setText}=this.api;
      if(part!==this.hovered){
        const about=part&&this.card?.actions.describe(part);
        this.hovered=part;this.sea.classList.toggle('on-part',!!about);this.light(part);this.tip.hidden=!about;
        if(about){
          const [name,state,key]=this.tip.children;
          setText(name,about.name);setText(state,about.reason||about.state);setText(key,about.key||'');key.hidden=!about.key;
        }
      }
      if(!this.tip.hidden)this.tip.style.transform='translate('+Math.min(x+16,innerWidth-this.tip.offsetWidth-8)+'px,'+Math.max(8,y-40)+'px)';
    }
    // The part whose card is open stays lit.
    light(part){const scene=this.api.scene?.();if(scene)global.SailingGearView?.highlight(scene,part||this.card?.shown||null);}
  }
  const sailIcon=type=>'<span class="sail-plan-icon" data-shape="'+type+'" aria-hidden="true"><i></i></span>';
  // Boats without the gear simulation still sail; they only have no gear.
  const IDLE={board:1,rudderDown:1,furl:0,vang:.55,traveller:0,release:false,anchor:{phase:'stowed'},heaveTo:{},preventer:{},pilot:{mode:'off'},mooring:{phase:'free'},berth:{phase:'free'},engine:{},fenders:{out:0}};
  GearPanel.TOOLS=TOOLS;GearPanel.ICONS=ICONS;GearPanel.make=make;global.TackGearPanel=GearPanel;
})(globalThis);
