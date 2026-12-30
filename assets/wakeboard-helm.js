/* Wakeboard 23 at the helm: the Mahogni's wheel and lever for one engine on a
   fixed shaft, so nothing turns her on the spot and there is nothing to trim.
   Tanks, surf gates and wedge are under Y. Words and help are her own. */
(function(global){
  'use strict';
  const {CRAFT,page:{ahead,KNOT}}=global.TackHelms,OTHER=CRAFT.mahogni;
  CRAFT.wakeboard={...OTHER,
    hide:['spin'],
    help:{eyebrow:'Wakeboard 23',title:'Tryk Bølge.',intro:'En båd på 7,0 meter til wakeboard og surf med tårn, en V8 på 400 hk og 1700 kg vand i tankene, når de er fulde. Hun når cirka 36 knob tom.',keys:[
      ['↑ / ↓','Skub gashåndtaget frem eller tilbage. Gassen bliver, hvor du slipper den, og standser i neutral.'],
      ['← / →','Drej rattet. Roret bag skruen drejer båden. 0 retter rattet op.'],
      ['Y, så 5','Bølge: fulde tanke, wedge nede og surf-side med ét tryk. Igen tømmer.'],
      ['Y, så 4 og 6','Badering · Surf-side'],
      ['Y to gange, så 4–5','Ballast · Wedge (oppe, halvt nede, nede)'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['H, så 4–6','Fortøj ved en bro · Fendere ud eller ind'],
      ['L · T','Lanterner · Horn']],tips:[
      ['Surf.','Tryk Bølge (Y, så 5), og hold 10–11 knob.'],
      ['Wakeboard.','Hold 19–24 mph (17–21 knob). Vand i tankene giver en dybere båd.'],
      ['Med fuld ballast.','Båden vejer over 4 ton. Hun skal have meget gas for at komme op at plane, og hun glider langt.'],
      ['I havnen.','Roret virker kun, når der løber vand forbi det. Giv korte tryk frem, mens rattet er lagt over.']]},
    camera:'BØLGE Y 5 · BREMS X · FORTØJ H',
    names:{bridge:'Rat og gas',motor:'Motor'},
    actions:{bridge:OTHER.actions.bridge,motor:(card,c)=>[...card.lever(c)],moor:OTHER.actions.moor},
    readings(m){const e=m.engines[0];return ['Motor '+global.TackLever.revs(e.shown??e.rpm)+(e.gear<0?' bak':''),''];},
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,full=(state.gear?.ballast||0)>.5,wheel=Math.abs(state.rudder||0);
      if(helm.standing)return ['Båden bremser','Hun er tung og glider et stykke',false];
      if(m.wetArea<.5&&way>12)return ['Båden er i luften','Hold rattet lige, til hun lander',false];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motoren går gennem frigear først',false];
      if(wheel>.2&&Math.abs(way)<3)return ['Roret virker ikke endnu','Der løber for lidt vand forbi det. Giv et kort tryk gas',true];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · styr med ← og →',false]:['Båden glider','Motoren er i frigear. Tryk Brems (X) for at standse',false];
      if(gas<0)return ['Bakker','Roret virker næsten ikke baglæns',false];
      if(way<6&&gas<.25)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<9)return ['Stævnen løfter sig',full?'Fuld ballast: giv godt med gas':'Giv mere gas for at komme op at plane',false];
      if(way<12)return ['Surffart','10–12 mph. Vælg side med Surf-side (Y)',false];
      if(way<22)return ['Wakeboardfart','19–24 mph. Hold gassen roligt',false];
      return way>32?['Fuld fart','Små bevægelser med rattet er nok nu',false]:['Båden planer','Styr med ← og →',false];
    }
  };
})(globalThis);
