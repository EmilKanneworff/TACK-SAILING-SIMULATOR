/* Sportsfisker 54 at the helm: the Mahogni's wheel and levers for two engines
   on fixed shafts. Words and help are her own. */
(function(global){
  'use strict';
  const {CRAFT,page:{ahead,KNOT}}=global.TackHelms,OTHER=CRAFT.mahogni;
  CRAFT.sportsfisker={...OTHER,
    help:{eyebrow:'Sportsfisker 54',title:'Stor båd. To dieselmotorer. God tid.',intro:'En sportsfiskerbåd på 16,6 meter med flybridge og to dieselmotorer på 1550 hk. Den vejer omkring 37 ton og når cirka 40 knob.',keys:[
      ['↑ / ↓','Skub gashåndtagene frem eller tilbage. Gassen bliver, hvor du slipper den, og standser i neutral.'],
      ['← / →','Drej rattet. De to ror drejer med. 0 retter rattet op.'],
      ['Q / E','Drej på stedet mod bagbord / styrbord. Den ene motor går frem, den anden bak.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['M · 6','Fortøj ved en bro, eller kast los · Fendere ud eller ind'],
      ['L · T','Lanterner · Horn']],tips:[
      ['I havnen: brug motorerne.','Båden er tung. Drej med Q og E, og giv korte tryk.'],
      ['Kom op at plane.','Giv fuld gas. Det tager cirka et halvt minut at komme op på fuld fart.'],
      ['Sving.','Ved høj fart bliver svinget stort. Tag gassen af før et skarpt sving.'],
      ['Stop i god tid.','Båden vejer 37 ton og glider meget langt.']]},
    cameras:{4:'Fra flybridge'},
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,spinning=Math.abs(m.bow||0)>.2;
      if(helm.standing)return ['Båden bremser','Den er tung og glider langt, før den ligger stille',false];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motorerne går gennem frigear først',false];
      if(spinning&&Math.abs(way)<7)return ['Drejer på stedet','Den ene motor går frem, den anden bak',false];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · drej på stedet med Q og E',false]:['Båden glider','Motorerne er i frigear. Tryk Brems (X) for at standse',false];
      if(gas<0)return ['Bakker','Ret op med Q og E',false];
      if(way<7&&gas<.25)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<22)return gas<.6?['Halv fart','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen. Stævnen falder igen, når båden planer',false];
      if(Math.abs(state.heel)>.10)return ['I svinget','Båden lægger sig indad i en stor bue',false];
      return way>37?['Fuld fart','Små bevægelser med rattet er nok nu',false]:way>27?['Marchfart','Motorerne går roligt',false]:['Båden planer','Styr med ← og →',false];
    }
  };
})(globalThis);
