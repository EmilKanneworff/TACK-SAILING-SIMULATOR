/* The Minijet's place at the helm: words, buttons and help. The pedal springs
   back as the jetski's trigger does; the wheel turns the nozzle. */
(function(global){
  'use strict';
  const {CRAFT,page:{ahead,KNOT}}=global.TackHelms;
  const MINIJET={
    spring:true,trim:false,hide:['lights','horn','spin'],hold:['Hold gas','Pedalen bliver, hvor den er. Tryk igen, eller tryk en pil, for at slippe den (N)'],
    stand:'Lukker spanden ned over strålen, så båden bremser, til den ligger stille. Tryk igen for at afbryde',
    help:{eyebrow:'Minijet 22',title:'Pedal. Rat. Tæt på vandet.',intro:'En lille jetbåd i aluminium på 3,05 meter. Du sidder lavt bag vindskærmen med benene under fordækket og styrer med rat. En firetaktsmotor på 60 hk fra en vandscooter driver en vandstråle, og båden når cirka 32 knob.',keys:[
      ['↑','Træd på pedalen. Hold tasten nede. Når du slipper, går motoren i tomgang.'],
      ['↓','Brems. Holder du længere, bakker den.'],
      ['← / →','Drej rattet. Dysen drejer med, og det er strålen, der svinger båden. 0 retter rattet op.'],
      ['N','Hold pedalen, hvor den er. Tryk en pil for at slippe den.'],
      ['X · M','Brems til stop · Fortøj ved en bro, eller kast los']],tips:[
      ['Giv gas for at styre.','Det er strålen, der drejer båden. Uden gas drejer den kun lidt, selv med rattet helt over.'],
      ['Kom op at plane.','Træd pedalen helt ned. Stævnen løfter sig lidt, og efter cirka 3 sekunder ligger den oven på vandet ved 20 knob.'],
      ['Sving.','Den drejer skarpt. Ved fuld fart og fuldt rat krænger den og mister fart.'],
      ['Hvis du vælter.','Du falder ud, og motoren stopper. Den rettes op, og du kravler op igen fra siden.']]},
    difficulty:{easy:'Du styrer pedal og rat. Båden er lille og tilgivende.',hard:'Du styrer alt. Vælter den i et skarpt sving, falder du ud.'},
    camera:'PEDAL ↑ · BREMS ↓ · RAT ← / →',cameras:{4:'I sædet'},
    quay:'Giv lidt gas, og drej rattet væk fra kajen',
    names:{bridge:'Rat og pedal',motor:'Vandstråle'},
    actions:{
      bridge:(card,c)=>[...card.lever(c),card.order(c,'cruise'),{id:'wheel',as:'title',label:'Rat'},...card.steer()],
      motor:(card,c)=>[...card.lever(c)],
      moor:(card,c)=>[card.order(c,'moor','main')]
    },
    readings(m){const e=m.engines[0];return ['Motor '+Math.round(Math.min(1,(e.shown??e.rpm)/7000)*100)+' %',m.rider.on?m.bucket<-.3?'Spanden er nede':'':'Føreren er faldet ud'];},
    word(state,helm){
      const v=helm.order.throttle,m=state.motor,way=ahead(state);if(m&&!m.rider.on)return 'Motoren er stoppet';
      return helm.standing||v<-.03&&way>1.2?'Bremser':v<-.03?'Bak '+Math.round(-v*100)+' %':v>.03?(helm.order.cruise?'Holder ':'Gas ')+Math.round(v*100)+' %':Math.abs(way)>.3?'Ingen gas · glider':'Ligger stille';
    },
    stop(way){return Math.abs(way)<.3?0:-Math.sign(way)*Math.min(1,.16+Math.abs(way)*.16);},
    advice(state,helm){
      const m=state.motor,r=m.rider,way=ahead(state)*KNOT,gas=m.order||0;
      if(!r.on)return r.away<1.1?['Føreren faldt ud','Motoren stoppede af sig selv',true]:['Føreren svømmer tilbage','Om et øjeblik kravler føreren op fra siden',false];
      if(helm.standing||gas<-.03&&way>3)return ['Bremser','Spanden er nede over strålen og vender den fremad',false];
      if(m.wetArea<.03&&way>8)return ['I luften','Slip pedalen, og hold rattet lige, til den lander',!helm.easy];
      if(gas<-.03)return ['Bakker','Styr med ← og →',false];
      if(gas<.03)return Math.abs(way)<.8?['Ligger stille','Hold ↑ for at træde på pedalen',false]:['Glider','Uden gas drejer den næsten ikke. Giv lidt gas for at styre',false];
      if(way<5&&gas<.3)return ['Havnefart','Så langsomt laver den næsten ingen bølger',false];
      if(way<14)return ['Stævnen løfter sig','Hold pedalen nede, så kommer den op at plane',false];
      if(Math.abs(state.heel)>.24)return ['Skarpt sving','Hun drejer hårdt. Slip lidt, hvis hun skrider',false];
      return way>25?['Fuld fart','Små bevægelser med rattet er nok nu',false]:['Den planer','Styr med ← og →',false];
    }
  };
  CRAFT.minijet=MINIJET;
})(globalThis);
