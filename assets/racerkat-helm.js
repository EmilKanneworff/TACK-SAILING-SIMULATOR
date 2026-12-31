/* Racerkat 40 at the helm: the RIB's wheel, two levers and trim. Words and help
   are her own. */
(function(global){
  'use strict';
  const {CRAFT,page:{ahead,KNOT}}=global.TackHelms,RIB=CRAFT.rib;
  CRAFT.racerkat={...RIB,
    help:{eyebrow:'Racerkat 40',title:'To skrog. Over 90 knob.',intro:'En offshore-katamaran på 13,4 meter med to påhængsmotorer på 500 hk. Luften under dækket mellem skrogene bærer noget af vægten ved høj fart. Hun når cirka 94 knob i stille vand.',keys:[
      ['↑ / ↓','Skub gashåndtagene frem eller tilbage. De bliver, hvor du slipper dem, og standser i neutral.'],
      ['← / →','Drej rattet. Begge motorer drejer med. 0 retter rattet op.'],
      ['Q / E','Drej på stedet mod bagbord / styrbord. Den ene motor går frem, den anden bak.'],
      ['U','Vip motorerne helt op af vandet eller helt ned med ét tryk. J sænker dem også.'],
      ['+ / −','Trim motorerne op / ned, så længe du holder. O slår auto-trim til og fra.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['H, så 4–6','Fortøj ved en bro, eller kast los.'],
      ['L · T','Lanterner · Horn']],tips:[
      ['Fuld fart.','Der går cirka 13 sekunder fra stille til over 90 knob.'],
      ['Sving.','Ved høj fart skal rattet næsten ikke flyttes. Svinget bliver stort, så tag gassen af først.'],
      ['Bølger.','I store bølger flyver hun. På Let tager føreren selv gas af. På Svær gør du det, ellers kan hun gå rundt.'],
      ['I havnen.','Hun er lang og hurtig. Sejl under 5 knob, og drej med Q og E.']]},
    difficulty:{easy:'Du styrer gas og rat. Føreren tager selv gas af i skarpe sving og når båden flyver.',hard:'Du styrer alt, også når båden flyver hen over bølgerne.'},
    camera:'DREJ PÅ STEDET Q / E · MOTORER OP U / NED J · BREMS X',cameras:{4:'Fra cockpittet'},
    names:{bridge:'Rat og gas',motor:'Motorer'},
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,spinning=Math.abs(m.bow||0)>.2;
      if(helm.standing)return ['Båden bremser','Hun falder ned i vandet og glider et stykke',false];
      if(m.wetArea<.5&&way>20)return ['Båden er i luften','Hold rattet lige, til hun lander',false];
      if(m.slam>1.6&&way>30)return ['Hårdt slag mod bølgen','Tag lidt af gassen i høj sø',true];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motorerne går gennem frigear først',false];
      if(spinning&&Math.abs(way)<7)return ['Drejer på stedet','Den ene motor går frem, den anden bak',false];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · drej på stedet med Q og E',false]:['Båden glider','Motorerne er i frigear. Tryk Brems (X) for at standse',false];
      if(gas<0)return ['Bakker','Styr med ← og →',false];
      if(way<6&&gas<.2)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<30)return gas<.3?['Stævnene løfter sig','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen',false];
      return way>80?['Fuld fart','Rør næsten ikke rattet',false]:way>55?['Hurtigt','Små bevægelser med rattet er nok',false]:['Båden planer','Styr med ← og →',false];
    }
  };
})(globalThis);
