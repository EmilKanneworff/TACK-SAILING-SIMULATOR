/* The helm of the fast motor craft: the lever every engine in the game has,
   and beside it each craft's own buttons and words. The ferry keeps her bridge,
   and Helms hands every call to the one who has the wheel. */
(function(global){
  'use strict';
  const KNOT=1.943844,{text,DEG}=global.TackTrim,HELD=['KeyQ','KeyE','KeyT'],SHIFT=['ShiftLeft','ShiftRight'],LEVER={ArrowUp:1,KeyW:1,ArrowDown:-1,KeyS:-1};
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ahead=s=>s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta);
  const fresh=()=>({throttle:0,lights:false});
  const PANEL=`
<div class="bridge-panel" role="group" aria-label="Bådens udstyr">
  <div class="bridge-buttons">
    <button type="button" data-press="KeyQ" title="Motorerne trækker hver sin vej, så båden drejer på stedet mod bagbord" aria-label="Drej på stedet mod bagbord. Hold nede"><span aria-hidden="true">◀</span> På stedet <kbd>Q</kbd></button>
    <button type="button" data-press="KeyE" title="Motorerne trækker hver sin vej, så båden drejer på stedet mod styrbord" aria-label="Drej på stedet mod styrbord. Hold nede">På stedet <span aria-hidden="true">▶</span> <kbd>E</kbd></button>
    <button type="button" data-order="moor" aria-pressed="false"><span>Fortøj</span> <kbd>H 4</kbd></button>
    <button type="button" data-order="lights" aria-pressed="false">Lanterner <kbd>L</kbd></button>
    <button type="button" data-stand aria-pressed="false" title="Tager gassen af og bakker til sidst, til båden ligger stille. Tryk igen for at afbryde">Brems <kbd>X</kbd></button>
    <button type="button" data-press="KeyT" aria-label="Horn. Hold nede">Horn <kbd>T</kbd></button>
  </div>
  <div class="bridge-status"><span title="Bagbord motor, omdrejninger i minuttet"></span><span title="Styrbord motor, omdrejninger i minuttet"></span></div>
</div>`;

  const SPIN=[['På stedet','Motorerne trækker hver sin vej, så båden drejer på stedet mod bagbord'],['På stedet','Motorerne trækker hver sin vej, så båden drejer på stedet mod styrbord']],STAND='Tager gassen af og bakker til sidst, til båden ligger stille. Tryk igen for at afbryde';
  // Her own page of help. The rest of the page is about sails.
  const COMMON=[['H · R','Åbn havneudstyret · Kast anker, stop og hal ind.'],['C · K · G','Skift kamera · Kig bagud fra rattet, tryk igen for at se frem · Hold G, og bevæg musen for at kigge rundt. Du kan også trække på vandet.'],['Mellemrum','Pause og fortsæt. Start forfra ligger i Menu'],['? · V · B','Hjælp · Vejr og vind · Vælg båd']];
  const page=({eyebrow,title,intro,keys,tips,pause='Mellemrum'})=>'<div class="eyebrow">'+eyebrow+'</div><h2>'+title+'</h2><p>'+intro+'</p><div class="help-grid">'+[...keys,...COMMON.map(([key,text])=>[key.replace('Mellemrum',pause),text])].map(([key,text])=>'<span>'+key+'</span><span>'+text+'</span>').join('')+'</div>'+tips.map(([name,text])=>'<p><b>'+name+'</b> '+text+'</p>').join('');

  // Where the engines stand, in degrees and in words.
  // A button on the card beside the engine, held down like the one in the dock.
  const trimHeld=(id,label,way,key)=>({id,as:'hold',label,key,wire:button=>global.TackTrim.hold(button,way)});
  // One press runs them all the way. The button is lit while they move.
  const trimAll=(up,down)=>[['trim-up',up,1,'U'],['trim-down',down,-1,'J']].map(([id,label,way,key])=>({id,label,key,on:global.TackTrim.now?.run===way,run:()=>global.TackTrim.now?.travel(way)}));
  const trimWords=m=>{const d=(m?.trim||0)/DEG;return 'Motorerne står '+text(d)+(d>14.5?' · vippet op':d>9.5?' · for højt':d>=3?' · godt til fart':d<=1?' · godt til start og sving':'')+(m?.trimAuto?' · auto':'');};

  const RIB={
    help:{eyebrow:'RIB 600',title:'Gas. Rat. Bølger.',intro:'En åben gummibåd på 9,45 meter med to motorer på 300 hk. Med let last når den cirka 54 knob.',keys:[
      ['↑ / ↓','Skub gashåndtaget frem eller tilbage. Hold tasten nede, og det løber hurtigt. Det bliver, hvor du slipper det, og standser i neutral.'],
      ['← / →','Drej rattet. Begge motorer drejer med. 0 retter rattet op.'],
      ['Q / E','Drej på stedet mod bagbord / styrbord. Den ene motor går frem, den anden bak.'],
      ['U','Vip motorerne helt op af vandet eller helt ned med ét tryk. Tryk igen for at standse dem undervejs. J sænker dem også.'],
      ['+ / −','Trim motorerne op / ned, så længe du holder. Shift + ↑ / ↓ virker også.'],
      ['O','Auto-trim til og fra. Motorerne finder selv den bedste vinkel.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['H, så 4–6','Fortøj ved en bro, eller kast los.'],
      ['L · T','Lanterner · Horn']],tips:[
      ['Kom op at plane.','Giv rigeligt gas. Stævnen løfter sig først. Ved cirka 19 knob falder den igen, og båden bliver hurtig og let at styre.'],
      ['Sving.','Båden lægger sig indad i svinget og mister fart. Under 30 knob vender den på et par bådlængder. Ved fuld fart bliver svinget større, så tag gassen af først.'],
      ['Trim.','Start med motorerne trimmet ned, så kommer båden hurtigt op at plane. Trim så op til det grønne felt: Stævnen løfter sig, og farten stiger. Er de for højt, hopper stævnen, og skruerne suger luft. Trim ned igen før et skarpt sving.'],
      ['Bølger.','Båden kan hoppe. På Let tager rorsmanden selv gas af, når den flyver. På Svær gør du det selv.'],
      ['Fra land.','Vælg “På land med bil og trailer” på startsiden. Så bakker du traileren ned ad rampen i Faaborg og sætter båden i vandet.'],
      ['I havnen.','Sejl under 5 knob. Så laver båden næsten ingen bølger, og Q og E drejer den på stedet. På lavt vand kan du vippe motorerne op med U og ned igen med J.']]},
    difficulty:{easy:'Du styrer gas og rat. Rorsmanden tager selv lidt af gassen i skarpe sving, og når båden hopper på bølgerne.',hard:'Du styrer alt. Gassen bliver, hvor du slipper den, også i skarpe sving og når båden flyver hen over bølgerne.'},
    camera:'DREJ PÅ STEDET Q / E · MOTORER OP U / NED J · BREMS X',cameras:{4:'Ved rattet'},
    quay:'Tag gassen af, og drej fri med Q eller E',
    names:{bridge:'Rat og gas',motor:'Motorer'},
    actions:{
      bridge:(card,c)=>[...card.lever(c),card.order(c,'lights'),card.held('horn','Horn','KeyT','T'),{id:'wheel',as:'title',label:'Rat'},...card.steer()],
      motor:(card,c)=>[...card.lever(c),{id:'trim',as:'title',label:'Trim'},trimHeld('trim-in','Ned',-1,'−'),trimHeld('trim-out','Op',1,'+'),...trimAll('Helt op','Helt ned'),card.order(c,'trimAuto'),card.note('trim-how',trimWords(c.s.motor)),
        {id:'spin',as:'title',label:'Drej på stedet'},card.held('spin-port','Bagbord','KeyQ','Q'),card.held('spin-starboard','Styrbord','KeyE','E'),card.note('spin-how','Hold nede. Den ene motor går frem, den anden bak.')],
      moor:(card,c)=>[card.order(c,'moor','main')]
    },
    readings(m){return ['Bb ','Sb '].map((side,i)=>{const e=m.engines[i];return side+global.TackLever.revs(e.shown??e.rpm)+(e.gear<0?' bak':'');});},
    // What to do next, in the order a helmsman thinks of it.
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,spinning=Math.abs(m.bow||0)>.2;
      if(helm.standing)return ['Båden bremser','Hun falder ned i vandet og standser næsten af sig selv',false];
      if(m.wetArea<.5&&way>12)return ['Båden er i luften','Hold rattet lige, til hun lander',false];
      if(m.slam>1.6&&way>20)return ['Hårdt slag mod bølgen','Tag lidt af gassen i høj sø',true];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motorerne går gennem frigear først',false];
      if(spinning&&Math.abs(way)<7)return ['Drejer på stedet','Den ene motor går frem, den anden bak',false];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · drej på stedet med Q og E',false]:['Båden glider','Motorerne er i frigear. Tryk Brems (X) for at standse',false];
      const trim=(m.trim||0)/DEG;
      if(trim>14.5)return ['Motorerne er vippet op','Tryk U, så går de ned i vandet',false];
      if(gas<0)return ['Bakker','Styr med ← og → · motorerne trækker agterenden med',false];
      if(way<6&&gas<.2)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<19&&trim>7&&gas>.3)return ['Stævnen peger højt','Trim ned med −, så kommer båden hurtigere op at plane',true];
      if(way<19)return gas<.3?['Stævnen løfter sig','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen. Stævnen falder igen, når båden planer',false];
      if(trim>9.5)return ['For meget trim','Skruerne suger luft, og stævnen hopper. Trim ned med −',true];
      if(Math.abs(state.heel)>.20)return ['Skarpt sving',trim>7?'Trim ned med −, så griber skruerne bedre':'V-bunden bider sig fast, og båden lægger sig indad',false];
      if(!m.trimAuto&&trim<1&&way>25)return ['Stævnen ligger lavt','Trim lidt op med +, så stiger farten',false];
      return way>45?['Fuld fart','Små bevægelser med rattet er nok nu',false]:['Båden planer','Styr med ← og → · tag gassen af i høj sø',false];
    }
  };
  const nozzleWords=m=>{const d=(m?.trim||0)/DEG;return 'Dysen peger '+(d>1?'op':d<-1?'ned':'lige agterud')+' · '+text(d)+(d>6.5?' · stævnen hopper':d>=1?' · godt til fart':' · godt til sving og bølger')+(m?.trimAuto?' · auto':'');};
  const JETSKI={
    // The trigger springs back: it is only as open as it is held.
    spring:true,trim:{kind:'jet',out:12,good:[1,5],air:6.5},hide:['lights','horn'],hold:['Hold gas','Gassen bliver, hvor den er. Tryk igen, eller tryk en pil, for at slippe den (N)'],
    side:[['Læn dig','Flyt vægten mod bagbord'],['Læn dig','Flyt vægten mod styrbord']],
    stand:'Lukker spanden ned over strålen, så båden bremser, til den ligger stille. Tryk igen for at afbryde',
    help:{eyebrow:'Jetski 320',title:'Gas. Styr. Læn dig ind.',intro:'En vandscooter på 3,66 meter med 320 hk og en vandstråle. Den når 100 km/t på cirka 4 sekunder og 64 knob i top.',keys:[
      ['↑','Giv gas. Hold tasten nede. Når du slipper, går motoren i tomgang.'],
      ['↓','Brems. Holder du længere, bakker den.'],
      ['← / →','Drej styret. Strålen drejer med, og det er den, der svinger båden. 0 retter styret op.'],
      ['Q / E','Læn dig mod bagbord / styrbord.'],
      ['N','Hold gassen, hvor den er. Tryk en pil for at slippe den.'],
      ['U','Trim dysen helt op eller helt ned med ét tryk. J trimmer den også ned.'],
      ['+ / −','Trim dysen op / ned, så længe du holder. Shift + ↑ / ↓ virker også.'],
      ['O','Auto-trim til og fra.'],
      ['X · H','Brems til stop · Fortøj ved en bro, eller kast los']],tips:[
      ['Giv gas for at styre.','Det er strålen, der drejer båden. Slipper du gassen i fart, holder motoren lidt kraft til svinget, men den drejer mindre. Langsomt og uden gas glider den ligeud, så giv lidt gas for at dreje.'],
      ['Sving.','Føreren læner sig selv indad. Fra 40 knob vender den helt rundt på godt fire sekunder og mister en del fart.'],
      ['Bølger.','Den hopper let. Når den er i luften, suger pumpen luft, og motoren løber op i omdrejninger. På Let slipper føreren selv gassen. På Svær gør du det.'],
      ['Hvis du vælter.','Føreren falder af, og snoren om håndleddet stopper motoren. Den rettes op, og føreren kravler op igen bagfra.'],
      ['Fra land.','Vælg “På land med bil og trailer” på startsiden, og sæt den i vandet fra rampen i Faaborg.']]},
    difficulty:{easy:'Du styrer gas og styr. Føreren læner sig selv ind i svinget og slipper lidt af gassen i skarpe sving og i luften.',hard:'Du styrer alt. Slip selv gassen, når den hopper, og læn dig med Q og E. Vælter den, falder føreren af.'},
    camera:'LÆN DIG Q / E · BREMS ↓ · HOLD GAS N',cameras:{4:'Fra sadlen'},
    quay:'Giv lidt gas, og drej styret væk fra kajen',
    names:{bridge:'Styr og gas',motor:'Vandstråle'},
    actions:{
      bridge:(card,c)=>[...card.lever(c),card.order(c,'cruise'),{id:'wheel',as:'title',label:'Styr'},...card.steer(),{id:'lean',as:'title',label:'Læn dig'},card.held('lean-port','Bagbord','KeyQ','Q'),card.held('lean-starboard','Styrbord','KeyE','E')],
      motor:(card,c)=>[{id:'trim',as:'title',label:'Dysens trim'},trimHeld('trim-in','Ned',-1,'−'),trimHeld('trim-out','Op',1,'+'),...trimAll('Helt op','Helt ned'),card.order(c,'trimAuto'),card.note('trim-how',nozzleWords(c.s.motor))],
      moor:(card,c)=>[card.order(c,'moor','main')]
    },
    readings(m){return [global.TackLever.revs(m.engines[0].shown??m.engines[0].rpm),m.rider.on?m.bucket<-.3?'Spanden er nede':'':'Snoren er trukket'];},
    word(state,helm){
      const v=helm.order.throttle,m=state.motor,way=ahead(state);if(m&&!m.rider.on)return 'Motoren er stoppet';
      return helm.standing||v<-.03&&way>1.2?'Bremser':v<-.03?'Bak '+Math.round(-v*100)+' %':v>.03?(helm.order.cruise?'Holder ':'Gas ')+Math.round(v*100)+' %':Math.abs(way)>.3?'Tomgang · glider':'Tomgang';
    },
    // The bucket turns the jet forward, and she stops in a few lengths.
    stop(way){return Math.abs(way)<.3?0:-Math.sign(way)*clamp(.16+Math.abs(way)*.16,0,1);},
    advice(state,helm){
      const m=state.motor,r=m.rider,way=ahead(state)*KNOT,gas=m.order||0;
      if(!r.on)return r.away<1.1?['Føreren faldt af','Snoren om håndleddet stoppede motoren',true]:['Føreren svømmer tilbage','Om et øjeblik kravler føreren op bagfra',false];
      if(helm.standing||gas<-.03&&way>3)return ['Bremser','Spanden er nede over strålen og vender den fremad',false];
      if(m.wetArea<.03&&way>10)return ['I luften',helm.easy?'Føreren slipper gassen, til den lander':'Slip gassen, og hold styret lige, til den lander',!helm.easy];
      if(m.slam>1.8&&way>20)return ['Hårdt slag mod bølgen','Slip lidt af gassen, og skær bølgerne skråt',true];
      if(gas<-.03)return ['Bakker','Styr med ← og →',false];
      if(gas<.03)return Math.abs(way)<.8?['Ligger stille','Hold ↑ for at give gas',false]:way>12?['Glider uden gas','Den drejer mindre uden gas. Giv gas for et skarpere sving',false]:['Glider','Hold ↓ for at bremse',false];
      if(way<6&&gas<.25)return ['Havnefart','Så langsomt laver den næsten ingen bølger',false];
      if(way<15)return ['Stævnen løfter sig','Hold gassen, så kommer den op at plane',false];
      if((m.trim||0)/DEG>6.5)return ['Dysen peger for højt','Stævnen hopper. Trim ned med −',true];
      if(Math.abs(state.heel)>.26)return ['Skarpt sving','Hold gassen. Slipper du den, glider den ud',false];
      return way>58?['Fuld fart','Små bevægelser med styret er nok nu',false]:['Den planer','Styr med ← og → · læn dig med Q og E',false];
    }
  };
  const MAHOGNI={
    // Her shafts are fixed, so there is nothing to trim.
    trim:false,
    help:{eyebrow:'Mahogni V12',title:'To motorer. To ror. Rolig hånd.',intro:'En lakeret mahognibåd på 8,45 meter med to V12-motorer på 220 hk. Skruerne sidder på faste aksler under bunden, og bag dem drejer to ror båden. Den når cirka 40 knob og kører roligt ved 32.',keys:[
      ['↑ / ↓','Skub gashåndtagene frem eller tilbage. Hold tasten nede. Gassen bliver, hvor du slipper den, og standser i neutral.'],
      ['← / →','Drej rattet. De to ror drejer med. 0 retter rattet op.'],
      ['Q / E','Drej på stedet mod bagbord / styrbord. Den ene motor går frem, den anden bak.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['M · 6','Fortøj ved en bro, eller kast los · Fendere ud eller ind'],
      ['L · T','Lanterner · Horn']],tips:[
      ['I havnen: brug motorerne.','Rorene virker kun, når der løber vand forbi dem. Ved lav fart drejer båden næsten ikke med rattet. Brug Q og E, og ret op med korte tryk.'],
      ['Kom op at plane.','Båden er tung og begynder roligt. Stævnen løfter sig ved cirka 11 knob. Hold gassen. Ved cirka 20 knob falder stævnen igen, og farten stiger.'],
      ['Sving.','Båden lægger sig indad og svinger i en stor, jævn bue. En halv omgang tager cirka 11 sekunder ved 32 knob. Tag gassen lidt af, hvis buen skal være mindre.'],
      ['Bølger.','Bunden er flad agter, så båden slår i høj sø. Sæt farten ned, og skær bølgerne skråt.'],
      ['Stop i god tid.','Båden vejer 2800 kg og glider langt. Tag gassen af i god tid, og bak til sidst.']]},
    difficulty:{easy:'Du styrer gas og rat. Rorsmanden tager selv lidt af gassen i skarpe sving, og når båden hopper på bølgerne.',hard:'Du styrer alt. Gassen bliver, hvor du slipper den, også i skarpe sving og i høj sø.'},
    camera:'DREJ PÅ STEDET Q / E · BREMS X · FORTØJ M',cameras:{4:'Ved rattet'},
    quay:'Tag gassen af, og drej fri med Q eller E',
    names:{bridge:'Rat og gas',motor:'Motorer'},
    actions:{
      bridge:RIB.actions.bridge,
      motor:(card,c)=>[...card.lever(c),{id:'spin',as:'title',label:'Drej på stedet'},card.held('spin-port','Bagbord','KeyQ','Q'),card.held('spin-starboard','Styrbord','KeyE','E'),card.note('spin-how','Hold nede. Den ene motor går frem, den anden bak. Det er sådan, man drejer i havnen.')],
      moor:RIB.actions.moor
    },
    readings:RIB.readings,
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,spinning=Math.abs(m.bow||0)>.2,wheel=Math.abs(state.rudder||0);
      if(helm.standing)return ['Båden bremser','Den er tung og glider langt, før den ligger stille',false];
      if(m.wetArea<.5&&way>12)return ['Båden er i luften','Hold rattet lige, til den lander',false];
      if(m.slam>1.4&&way>16)return ['Hårdt slag mod bølgen','Tag gas af. Bunden er flad agter og slår i høj sø',true];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motorerne går gennem frigear først',false];
      if(spinning&&Math.abs(way)<7)return ['Drejer på stedet','Den ene motor går frem, den anden bak',false];
      if(wheel>.2&&Math.abs(way)<4)return ['Rorene virker ikke endnu','Der løber for lidt vand forbi dem. Drej med Q og E i stedet',true];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · drej på stedet med Q og E',false]:['Båden glider','Motorerne er i frigear. Tryk Brems (X) for at standse',false];
      if(gas<0)return ['Bakker','Rorene virker næsten ikke baglæns. Ret op med Q og E',false];
      if(way<6&&gas<.25)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<19)return gas<.45?['Stævnen løfter sig','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen. Stævnen falder igen, når båden planer',false];
      if(Math.abs(state.heel)>.17)return ['I svinget','Båden lægger sig indad i en stor, jævn bue',false];
      return way>37?['Fuld fart','Små bevægelser med rattet er nok nu',false]:way>28?['Marchfart','Motorerne går roligt, og båden ligger godt',false]:['Båden planer','Styr med ← og →',false];
    }
  };
  const GUMMI={
    // A pin in the bracket sets the engine; there is no trim to work, and with
    // one engine nothing turns her on the spot.
    trim:false,tilt:true,hide:['spin','lights'],
    // F: everybody leans towards the bow, to help her up onto the plane.
    lean:true,orders:(state,helm)=>({lean:!!helm.order.lean}),
    help:{eyebrow:'Gummibåd 380',title:'Håndstyr. Lille motor. Tæt på vandet.',intro:'En gummibåd på 3,76 meter med bund af aluminium og en sort 20 hk påhængsmotor, som du styrer med håndtaget på motoren. Med én om bord når den cirka 23 knob.',keys:[
      ['↑ / ↓','Drej gashåndtaget op eller ned. Hold tasten nede. Gassen bliver, hvor du slipper den, og standser i neutral.'],
      ['← / →','Båden drejer den vej. Du skubber håndstyret den modsatte vej, og hele motoren drejer med. 0 retter op.'],
      ['M, så 4–6','Læn frem til og fra. Vægten rykker mod stævnen, så båden lettere kommer op at plane.'],
      ['U','Vip motoren helt op af vandet, og tryk igen for at sænke den. Den bliver, hvor du sætter den, også når du starter den.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['H, så 4–6','Fortøj ved en bro, eller kast los.'],
      ['T','Horn']],tips:[
      ['Kom op at plane.','Giv fuld gas. Stævnen løfter sig, og efter cirka 7 sekunder ligger båden oven på vandet ved 15 knob.'],
      ['Sving.','Motoren drejer langt, så båden kan vende næsten på stedet. Ved fuld gas og fuldt udslag skrider den og mister det meste af farten.'],
      ['Bølger.','Båden er let og hopper på bølgerne. Tag gassen af i høj sø, og skær bølgerne skråt.'],
      ['Under broerne.','Den er lav nok til at sejle under gangbroen i kanalen.']]},
    difficulty:{easy:'Du styrer gas og håndstyr. Rorsmanden tager selv lidt af gassen i skarpe sving, og når båden hopper.',hard:'Du styrer alt. Gassen bliver, hvor du slipper den, også i skarpe sving og når båden flyver.'},
    camera:'GAS ↑ / ↓ · HÅNDSTYR ← / → · BREMS X',cameras:{4:'Ved håndstyret'},
    quay:'Tag gassen af, og drej fri med håndstyret',
    names:{bridge:'Håndstyr og gas',motor:'Motor'},
    actions:{
      bridge:(card,c)=>[...card.lever(c),card.held('horn','Horn','KeyT','T'),{id:'wheel',as:'title',label:'Håndstyr'},...card.steer()],
      motor:(card,c)=>[...card.lever(c)],
      moor:RIB.actions.moor
    },
    readings(m){const e=m.engines[0];return ['Motor '+global.TackLever.revs(e.shown??e.rpm)+(e.gear<0?' bak':''),''];},
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0;
      if(helm.standing)return ['Båden bremser','Den er let og standser hurtigt',false];
      if(m.wetArea<.3&&way>10)return ['Båden er i luften','Hold håndstyret lige, til den lander',false];
      if((m.trim||0)/DEG>14.5)return ['Motoren er vippet op','Tryk U, så går den ned i vandet',false];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motoren går gennem frigear først',false];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · styr med ← og →',false]:['Båden glider','Motoren er i frigear. Tryk Brems (X) for at standse',false];
      if(gas<0)return ['Bakker','Styr med ← og → · agterenden trækker først',false];
      if(way<5&&gas<.25)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<13)return gas<.6?['Stævnen løfter sig','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen. Stævnen falder igen, når båden planer',false];
      if(Math.abs(state.heel)>.16)return ['Skarpt sving','Rørene griber, og båden lægger sig indad',false];
      return way>20?['Fuld fart','Små bevægelser med håndstyret er nok nu',false]:['Båden planer','Styr med ← og → · tag gassen af i høj sø',false];
    }
  };
  // A craft with a file of its own adds itself here. See windsurf-helm.js.
  const CRAFT={rib:RIB,jetski:JETSKI,mahogni:MAHOGNI,gummi:GUMMI};

  class CraftHelm extends global.TackLever{
    constructor(api){
      super();this.api=api;this.order=fresh();this.held=new Set();this.leverHeld=0;this.taps=[];this.standing=false;
      this.mount('craft','båden glider');
      this.helpPage=document.createElement('div');this.helpPage.className='craft-help';document.querySelector('#help .modal').append(this.helpPage);
      const panel=this.mountPanel('craft','Styreplads',PANEL);this.status=[...panel.querySelectorAll('.bridge-status span')];this.trim=new global.TackTrim(document.getElementById('craftLever'),()=>api.wake());
      for(const b of panel.querySelectorAll('[data-order]'))b.onclick=()=>this.toggle(b.dataset.order);
      for(const b of panel.querySelectorAll('[data-press]'))this.holdButton(b,b.dataset.press);
      this.stopButton=document.querySelector('#craftLever .lever-stop');this.stopFace=[this.stopButton.textContent,this.stopButton.title];this.stopButton.onclick=()=>this.craft?.spring?this.toggle('cruise'):this.neutral();
      // A trigger on the screen is held by the finger that drags it.
      this.slider.addEventListener('pointerdown',()=>{this.sliding=true;});for(const type of ['pointerup','pointercancel','lostpointercapture'])this.slider.addEventListener(type,()=>{this.sliding=false;});
      this.slider.addEventListener('input',()=>{if(this.craft?.spring&&!this.sliding)this.order.cruise=true;});
    }
    // The words and buttons of the craft that has the helm now.
    fit(craft){
      this.fitted?.leave?.();this.fitted=craft;this.helpPage.innerHTML=page(craft.kit?craft.help:{...craft.help,keys:[...craft.help.keys,['I','Nøglen: tænd og sluk motoren']]});this.trim.fit(craft.trim||undefined);this.trim.box.hidden=true;
      const q=(s)=>this.panel.querySelector(s),spin=craft.side||SPIN;
      ['KeyQ','KeyE'].forEach((code,i)=>{const b=q('[data-press='+code+']'),[word,title]=spin[i];b.title=title;b.setAttribute('aria-label',title+'. Hold nede');b.childNodes[i?0:1].textContent=i?word+' ':' '+word+' ';});
      for(const code of ['KeyQ','KeyE'])q('[data-press='+code+']').hidden=!!craft.hide?.includes('spin');
      for(const name of ['lights','moor','horn','stand']){const b=q({horn:'[data-press=KeyT]',stand:'[data-stand]'}[name]||'[data-order='+name+']');b.hidden=!!craft.hide?.includes(name);}
      const horn=q('[data-press=KeyT]'),[word,told]=craft.horn||['Horn',''];horn.firstChild.textContent=word+' ';horn.classList.toggle('kept',!!craft.horn);horn.title=told;horn.setAttribute('aria-label',word+'. Hold nede');
      q('[data-stand]').firstChild.textContent=(craft.stopWord||'Brems')+' ';this.fitLever(craft.lever);craft.fit?.(this);
      q('[data-stand]').title=craft.stand||STAND;const [face,title]=craft.hold||this.stopFace;this.stopButton.textContent=face;this.stopButton.title=title;
    }
    // What the lever is called, and how far it goes. A sail has no astern.
    fitLever({label='Motor',title,aria,low=-1}={}){
      const s=this.slider;this.leverWords??=[s.title,s.getAttribute('aria-label')];document.querySelector('#craftLever .dock-label').textContent=label;
      s.min=low*100;s.classList.toggle('no-middle',!low);s.title=title||this.leverWords[0];s.setAttribute('aria-label',aria||this.leverWords[1]);
    }
    push(change){const stop=super.push(change),low=this.craft?.lever?.low;if(low!=null)this.order.throttle=Math.max(low,this.order.throttle);return stop;}
    // For the card beside a part that is pressed on the boat itself.
    get id(){return 'craft';}
    get names(){return this.craft.names;}
    get revsNote(){return this.status.map(e=>e.textContent).join(' · ');}
    face(name){
      const on=name==='moor'?!!this.api.berthed():name==='trimAuto'?this.trim.auto:!!this.order[name];
      return {on,key:{moor:'H',lights:'L',trimAuto:'O',cruise:'N',lean:'M'}[name],label:name==='moor'?on?'Kast los':'Fortøj':{lean:'Læn frem',lights:'Lanterner',trimAuto:'Auto-trim',cruise:'Hold gas'}[name]};
    }
    actionsFor(card,c,part){return this.craft.actions[part]?.(card,c);}
    get craft(){return CRAFT[this.api.boat()]||null;}
    reset(){this.neutral();this.trim.reset();this.order=fresh();this.held.clear();this.leverHeld=0;this.taps=[];this.craft?.begin?.(this);}
    release(){this.held.clear();this.trim.release();}
    toggle(name){
      if(name==='trimAuto'){this.trim.toggle();return;}
      if(name==='cruise'){this.standing=false;this.order.cruise=!this.order.cruise&&this.order.throttle>.03;this.pressed=true;return;}
      if(name!=='moor'){this.order[name]=!this.order[name];if(name==='off'&&this.order.off)this.neutral();return;}
      const fast=!!this.api.berthed();
      if(this.api.moor(!fast)){this.neutral();if(fast)this.api.toast('Trosserne er inde',3);}
      else this.api.toast(this.api.berthRefusal()||'Der er intet at fortøje ved her',4);
    }
    // Returns true when the key belongs to the helm.
    key(code){
      if(SHIFT.includes(code)){this.trim.shift=true;return true;}
      if(this.craft.takes?.(code,this)){this.held.add(code);return true;}
      if(LEVER[code]&&(!this.trim.shift||this.craft.trim===false))this.taps.push(LEVER[code]);
      if(this.craft.key?.(code,this))return true;
      if(code==='KeyF'&&this.craft.lean){this.toggle('lean');return true;}
      // The key in the lock. The windsurfer has no engine.
      if(code==='KeyI'&&!this.craft.kit){this.toggle('off');return true;}
      if(code==='KeyM'){if(!this.craft.hide?.includes('moor'))this.toggle('moor');return true;}
      if(code==='KeyL'){if(!this.craft.hide?.includes('lights'))this.toggle('lights');return true;}
      if(code==='KeyO'){if(this.craft.trim!==false)this.toggle('trimAuto');return true;}
      if(code==='KeyU'||code==='KeyJ'){if(this.craft.trim!==false||this.craft.tilt){if(code==='KeyU')this.trim.flip(this.motor);else this.trim.travel(-1);}return true;}
      if(code==='KeyN'){if(this.craft.spring)this.toggle('cruise');else this.neutral();return true;}
      if(code==='KeyX'){this.stand();return true;}
      if(HELD.includes(code)){this.held.add(code);return true;}
      return /^(Digit|Numpad)[123]$/.test(code)||code==='KeyZ';
    }
    keyUp(code){this.held.delete(code);if(SHIFT.includes(code))this.trim.shift=false;if(LEVER[code]){this.blocked=false;this.leverHeld=0;}}
    // Off the plane first: she drops into the water and stops herself. The
    // engines go astern only for the last of the way, as the gears can stand.
    standStill(state){
      const way=ahead(state),stop=this.craft?.stop;
      if(stop){const v=stop(way);if(v)this.order.throttle=v;else this.neutral();return;}
      if(Math.abs(way)<.15){this.neutral();return;}
      this.order.throttle=Math.abs(way)>4.2?0:-clamp(way*.30+Math.sign(way)*.06,-.42,.42);
    }
    control(push,dt,state){
      this.motor=state.motor;
      const o=this.order,fixed=this.craft?.trim===false&&!this.craft.tilt,trimming=!fixed&&this.trim.takes(push)?push:0,trim=fixed?0:this.trim.order(this.trim.shift?trimming:0,state.motor,this.highest(state));
      push=trimming?0:push;if(this.craft?.spring)this.trigger(push,dt,state);else this.run(push,dt,state);this.trimPush=trim;
      // No gas without the engine: the lever stays at rest until she is started.
      if(o.off)o.throttle=0;
      // Power on her lines lets them go, so she never pulls at the quay.
      if(Math.abs(o.throttle)>.08&&this.api.berthed()){this.api.moor(false);this.api.toast('Trosserne kastes',3);}
      const down=c=>this.held.has(c)?1:0;
      return {throttle:Math.abs(o.throttle)<.03&&!push?0:o.throttle,bow:down('KeyE')-down('KeyQ'),lights:o.lights,horn:!!down('KeyT'),trim,trimAuto:this.trim.auto,off:o.off,...o.stance?{stance:o.stance}:{},...this.craft?.orders?.(state,this)};
    }
    // Off the water altogether only when she is slow and out of gear.
    highest(state){
      const t=global.SailingBoats?.get?.(state.boatId)?.propulsion?.trim;if(!t)return undefined;if(t.tilt<=t.out)return t.out;
      const free=Math.abs(state.motor?.order||0)<=.3&&ahead(state)<=6;
      if(!free&&this.trim.run>0&&(state.motor.trim||0)/DEG>t.out-.2)this.api.toast('Motorerne er helt trimmet op. Tag farten af, og tryk U igen for at vippe dem op',4);
      return free?t.tilt:t.out;
    }
    // Open while it is held, and shut soon after it is let go. A key that is
    // struck and let go between two steps still counts as a short pull.
    trigger(push,dt,state){
      const o=this.order,move=(to,rate)=>{o.throttle+=clamp(to-o.throttle,-rate*dt,rate*dt);};
      for(const step of this.taps.splice(0))this.pulse={way:step,left:.07};
      if(!push&&this.pulse?.left>0){push=this.pulse.way;this.pulse.left-=dt;}
      // The key that is down when the trigger is held does not let go of it.
      if(!push)this.pressed=false;
      if(push&&o.cruise&&this.pressed)return;
      if(push){this.standing=false;o.cruise=false;if(o.throttle*push<0)o.throttle=0;move(push,push>0?2.6:3.5);}
      else if(this.standing)this.standStill(state);
      else if(!o.cruise&&!this.sliding)move(0,6);
    }
    // The cord on the helmsman's wrist stops the engines when she goes over.
    notices(state){
      const own=this.craft?.falls;
      if(!own&&(state.capsized||state.recovering||state.motor?.rider?.on===false))this.neutral();
      if(state.motor?.notice==='thrown')this.api.toast(own?own.thrown(state):'Føreren faldt af · snoren stoppede motoren',3);
      if(state.motor?.notice==='aboard')this.api.toast(own?own.aboard(state):'Oppe igen. Giv gas, når du er klar',2.5);
    }
    neutral(){super.neutral();if(this.order)this.order.cruise=false;}
    update(state){
      const craft=this.craft,m=state.motor;document.body.classList.toggle('craft-mode',!!craft);
      if(craft&&craft!==this.fitted)this.fit(craft);this.easy=state.crewDifficulty!=='hard';
      if(!craft||!m?.engines)return;
      const set=this.api.setText,fast=!!this.api.berthed(),word=craft.word?.(state,this)||this.word(state,fast);
      this.showSlider();set(this.orderText,word);this.slider.setAttribute('aria-valuetext',word);if(craft.gauge)this.showBar(0,clamp(craft.gauge(m),0,1));else this.showShaft(clamp(m.shaft||0,-1,1));this.showStand();
      for(const b of this.panel.querySelectorAll('[data-order]')){
        const face=this.face(b.dataset.order),label=b.querySelector('span');b.setAttribute('aria-pressed',String(face.on));if(label)set(label,face.label);
      }
      for(const b of this.panel.querySelectorAll('[data-press]'))b.classList.toggle('input-active',this.held.has(b.dataset.press));
      if(craft.spring)this.stopButton.setAttribute('aria-pressed',String(!!this.order.cruise));else this.stopButton.removeAttribute('aria-pressed');
      this.trim.show(m,this.trimPush);
      craft.readings(m).forEach((text,i)=>set(this.status[i],text));
    }
    // A bar from the left end, for a lever without a middle.
    showBar(from,to){const a=(from*100).toFixed(1)+'%',b=(to*100).toFixed(1)+'%';if(this.bar!==a+b){this.bar=a+b;this.slider.style.setProperty('--from',a);this.slider.style.setProperty('--to',b);this.shown=null;}}
    advice(state){
      if(!state.motor?.engines)return null;
      if(this.order.off)return ['Motoren er slukket','Tryk I, eller Nøglen, for at starte',false];
      return this.api.berthed()?['Båden er fortøjet','Giv frem med ↑. Trosserne kastes af sig selv',false]:this.craft.advice(state,this);
    }
  }

  // The ferry's own words on the start page.
  const FERRY={difficulty:{easy:'Du styrer gas, rat og bovpropel. Færgen holder selv kursen, når rattet står lige.',hard:'Du styrer gas, rat og bovpropel. Færgen holder ikke selv kursen, så vind og bølger kan dreje den.'}};

  // One wheel at a time: the ferry's bridge, or the helm of a fast craft.
  class Helms{
    constructor(api){this.api=api;this.ferry=new global.TackFerryBridge(api);this.craft=new CraftHelm(api);}
    get now(){return this.craft.craft?this.craft:this.ferry;}
    // The words the page shows about her elsewhere.
    get cameraWords(){return this.craft.craft?.camera||(this.ferry.api.boat()==='faaborg3'?'BOVPROPEL Q / E · BROVINGE U · RAMPE F · FORTØJ M':'BOVPROPEL Q / E · RAMPE F · FORTØJ M');}
    difficultyWords(easy){return (this.craft.craft||(this.ferry.active?FERRY:null))?.difficulty[easy?'easy':'hard'];}
    get groundWords(){return this.craft.craft?.ground||'Bak stille ud mod dybere vand';}
    get rescueWords(){return this.craft.craft?.rescue||'Motoren er stoppet';}
    // What the short dock says: a word for how hard she works, and what it is.
    get work(){return this.craft.craft?.work?.(this.craft)||null;}
    // Rig and feet come back by themselves. A wheel or a tiller stays.
    get springs(){return !!this.craft.craft?.springs;}
    // A sail in the picture of the dock, or nothing for an engine.
    sail(state){return this.craft.craft?.sail?.(state)||null;}
    get quayWords(){return this.craft.craft?.quay||'Sæt motoren i neutral, og skub fri med bovpropellen';}
    cameraName(mode){return (this.craft.craft?.cameras||(this.ferry.active?{2:this.ferry.bow?'Porten':'Agter',4:'Styrehus'}:{}))[mode];}
    get order(){return this.now.order;}
    // A short press on a button in the dock is one notch of the lever.
    get taps(){return this.now.taps;}
    key(code){return (this.craft.craft||this.ferry.active)&&this.now.key(code);}
    keyUp(code){this.now.keyUp(code);}
    control(push,dt,state){return this.now.control(push,dt,state);}
    advice(state){return this.now.advice(state);}
    notices(state){this.now.notices(state);}
    reset(state){this.ferry.reset(state);this.craft.reset();}
    release(){this.ferry.release();this.craft.release();}
    update(state){this.ferry.update(state);this.craft.update(state);}
  }
  Helms.CRAFT=CRAFT;Helms.page={ahead,KNOT,DEG};
  global.TackHelms=Helms;
})(globalThis);
