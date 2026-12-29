/* Daycruiser 21 at the helm: the RIB's wheel, lever and trim, with one engine,
   so nothing turns her on the spot. Words and help are her own. */
(function(global){
  'use strict';
  const {CRAFT,page:{ahead,KNOT}}=global.TackHelms,RIB=CRAFT.rib,DEG=Math.PI/180;
  const one=list=>list.filter(item=>!String(item.id||'').startsWith('spin')).map(item=>item.id==='trim-how'?{...item,text:String(item.text||'').replace('Motorerne står','Motoren står')}:item);
  const SPEEDBOAT={...RIB,
    hide:['spin'],
    help:{eyebrow:'Daycruiser 21',title:'Gas. Rat. Fart.',intro:'En daycruiser på 6,30 meter med kahyt, plads til syv og en V6 på 220 hk indenbords med hækaggregat. Den når cirka 38 knob.',keys:[
      ['↑ / ↓','Skub gashåndtaget frem eller tilbage. Det bliver, hvor du slipper det, og standser i neutral.'],
      ['← / →','Drej rattet. Motoren drejer med. 0 retter rattet op.'],
      ['U','Vip motoren helt op af vandet eller helt ned med ét tryk. J sænker den også.'],
      ['Shift + ↑ / ↓','Fintrim motoren ud / ind, så længe du holder.'],
      ['O','Auto-trim til og fra.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['H, så 4–6','Fortøj ved en bro, eller kast los.'],
      ['L · T','Lanterner · Horn']],tips:[
      ['Kom op at plane.','Giv fuld gas. Stævnen løfter sig, og efter cirka 8 sekunder planer båden ved 20 knob.'],
      ['Sving.','V-bunden bider sig fast, og båden lægger sig indad. Ved fuld fart bliver svinget stort, så tag gassen af først.'],
      ['Trim.','Start med motoren inde. Trim lidt ud, når båden planer, så stiger farten. For langt ude suger skruen luft.'],
      ['I havnen.','Sejl under 5 knob. Med én motor drejer den ikke på stedet, så kom ind i en blød bue.']]},
    difficulty:{easy:'Du styrer gas og rat. Føreren tager selv lidt gas af i skarpe sving og når båden hopper.',hard:'Du styrer alt. Gassen bliver, hvor du slipper den.'},
    camera:'MOTOR OP U / NED J · BREMS X',cameras:{4:'Ved rattet'},
    quay:'Giv lidt gas, og drej rattet væk fra kajen',
    names:{bridge:'Rat og gas',motor:'Motor'},
    actions:{...RIB.actions,motor:(card,c)=>one(RIB.actions.motor(card,c))},
    readings(m){const e=m.engines[0];return ['Motor '+global.TackLever.revs(e.shown??e.rpm)+(e.gear<0?' bak':''),''];},
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,trim=(m.trim||0)/DEG;
      if(helm.standing)return ['Båden bremser','Hun falder ned i vandet og standser næsten af sig selv',false];
      if(m.wetArea<.4&&way>12)return ['Båden er i luften','Hold rattet lige, til hun lander',false];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motoren går gennem frigear først',false];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · styr med ← og →',false]:['Båden glider','Motoren er i frigear. Tryk Brems (X) for at standse',false];
      if(trim>14.5)return ['Motoren er vippet op','Tryk U, så går den ned i vandet',false];
      if(gas<0)return ['Bakker','Styr med ← og → · motoren trækker agterenden med',false];
      if(way<6&&gas<.2)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<19)return gas<.3?['Stævnen løfter sig','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen. Stævnen falder igen, når båden planer',false];
      if(trim>9.5)return ['For meget trim','Skruen suger luft, og stævnen hopper. Trim ind med Shift og ↓',true];
      if(Math.abs(state.heel)>.20)return ['Skarpt sving','V-bunden bider sig fast, og båden lægger sig indad',false];
      return way>38?['Fuld fart','Små bevægelser med rattet er nok nu',false]:['Båden planer','Styr med ← og → · tag gassen af i høj sø',false];
    }
  };
  CRAFT.speedboat=SPEEDBOAT;
})(globalThis);
