/* The windsurfer's place at the helm: words, buttons, help and the choice of
   sail and foil. The lever is the boom. On Let the sailor eases it himself, and
   the lever says how much of the sail's best pull he uses. On Svær it is the
   angle of the boom itself. */
(function(global){
  'use strict';
  const {CRAFT,page:{ahead,KNOT,DEG}}=global.TackHelms,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),comma=(x,n=0)=>x.toFixed(n).replace('.',',');
  const SIZES=[4,5,6,7,8,9],PLAIN={sail:8,foil:false};
  // The wind a sailor of 80 kg takes each sail out in. The old rule of thumb is
  // 1.34 times the weight in kilos over the wind in knots.
  const windFor=area=>1.34*80/area/KNOT,bestFor=wind=>SIZES.reduce((a,b)=>Math.abs(windFor(b)-wind)<Math.abs(windFor(a)-wind)?b:a);
  const tidy=v=>({sail:SIZES.includes(+v?.sail)?+v.sail:PLAIN.sail,foil:v?.foil===true});
  let kit={...PLAIN},store=()=>{},wind=()=>6;
  const name=k=>k.sail+' m² · '+(k.foil?'foil':'finne');
  // On Svær, on the foil, the height is the weight on the feet: Shift with the
  // lever keys, as the trim of the engines. W and S are the sail, as on every boat.
  const rides=helm=>kit.foil&&!helm.easy,LIFT={ArrowUp:1,KeyW:1,ArrowDown:-1,KeyS:-1};
  const lifts=helm=>{let way=(helm.held.has('FoilUp')?1:0)-(helm.held.has('FoilDown')?1:0);if(helm.trim.shift)for(const code in LIFT)if(helm.held.has(code))way+=LIFT[code];return Math.sign(way);};
  // Why he fell in, and what to do about it the next time.
  const FELL={gust:['Et vindstød slyngede sejleren over forenden','Tryk Q eller E, så snart vindstødet varsles'],over:['Sejlet trak sejleren over','Slæk ud, næste gang sejlet trækker for hårdt'],
    nose:['Næsen gravede sig ned, og brættet stoppede brat','Slæk lidt, og fald ikke så langt af i høje bølger'],calm:['Vinden forsvandt, og sejleren faldt bagover','Læn dig ind over brættet, når sejlet mister trækket'],
    spin:['Finnen slap, og brættet drejede ud under sejleren','Slæk, og fald lidt af, så griber finnen igen'],vent:['Foilen kom for højt og sugede luft','Sænk brættet med Shift og ↓, før foilen når op til overfladen'],
    back:['Sejleren faldt bagover i vandet','Hal lidt mere ind, så sejlet holder dig oppe']};
  // The signs before a fall, while there is still time to do something.
  const signs=m=>({gust:['Vindstødet rykker i sejlet','Tryk Q eller E, og hold: ned i knæ, og slæk'],nose:['Næsen graver sig ned','Slæk med ↓ nu'],calm:['Sejlet mister trækket','Læn dig ind over brættet med '+(m.lee>0?'E':'Q')],
    spin:[m.foil?'Foilen skrider ud til siden':'Finnen slipper','Fald lidt af, og slæk et øjeblik, så griber den igen'],vent:['Foilen er næsten oppe af vandet','Sænk brættet med Shift og ↓ nu']})[m.peril?.why];

  const SURF={
    trim:false,springs:true,hide:['lights','moor','stand'],
    lever:{label:'Sejl',low:0,title:'Prikken er bommen: helt til venstre er sejlet slækket, helt til højre er det halet ind. Den lyse streg er, hvor hårdt sejlet trækker i dig',aria:'Sejlet. Nul er helt slækket, hundrede er halet helt ind'},
    hold:['Slip','Slip sejlet, så det flagrer frit (N)'],stopWord:'Slip',stand:'Slip sejlet, så det flagrer frit, og brættet mister fart',
    horn:['Pump','Pump med sejlet for at komme op at plane. Armene bliver trætte efter cirka 15 sekunder'],
    side:[['Læn dig','Læn dig mod bagbord. Væk fra sejlet hænger du lavt og langt ude og står imod trækket. Ved vindstød går sejleren i knæ og slækker sejlet'],['Læn dig','Læn dig mod styrbord. Væk fra sejlet hænger du lavt og langt ude og står imod trækket. Ved vindstød går sejleren i knæ og slækker sejlet']],
    help:{pause:'P',eyebrow:'Windsurfer',title:'Sejl. Finne. Balance.',intro:'Et bræt på 2,20 meter uden ror. Du styrer med riggen og fødderne. Vælg sejl fra 4 til 9 m², og sejl med finne eller foil. Den når cirka 30 knob med finne og 34 med foil.',keys:[
      ['↑ / ↓','Hal sejlet ind eller slæk det. Det bliver, hvor du slipper tasten.'],
      ['← / →','Drej. Sejleren tipper riggen frem for at falde af og bagud for at luffe. I fart trykker fødderne kanten ned.'],
      ['Q / E','Læn dig mod bagbord / styrbord. Ved vindstød: tryk en af dem, så går sejleren ned i knæ, flytter vægten tilbage og slækker sejlet.'],
      ['Mellemrum · T','Pump med sejlet. Hold tasten nede. Det hjælper brættet op at plane i let vind.'],
      ['W / S','Det samme som ↑ og ↓.'],
      ['Shift + ↑ / ↓','På foilen på Svær: løft eller sænk brættet med vægten på fødderne.'],
      ['X · N','Slip sejlet, så det flagrer frit.'],
      ['4–9 · F','Skift sejl, fra 4 til 9 m² · Skift mellem finne og foil. Lig stille imens.']],tips:[
      ['Kom op at plane.','Sejl på tværs af vinden, og hal ind. Med 8 m² og finne planer brættet fra cirka 6–7 m/s. Så går sejleren bagud i stropperne.'],
      ['Trapezen.','Når sejlet trækker hårdt nok, hægter sejleren krogen i linen på bommen. Så er det kropsvægten, der holder sejlet, og armene styrer kun. Pumper du, hægter sejleren sig af.'],
      ['Vend og bom.','Drej gennem vinden, og sejleren går rundt om masten. Drej væk fra vinden, og sejlet svinger rundt foran. Hav fart på, når du bommer.'],
      ['Valg af sejl.','Er vinden stærk, så tag et mindre sejl. Det er både lettere at holde og hurtigere. 8 m² passer til cirka 7 m/s, 6 m² til 9 m/s og 4 m² til 14 m/s.'],
      ['Foil.','Vingen sidder næsten en meter under brættet. Den løfter fra cirka 5–6 m/s vind, og så flyver brættet frit af bølgerne. På Svær styrer du højden med Shift og ↑ / ↓. Kommer den for højt, suger den luft, og brættet falder. Pas på grundt vand.'],
      ['Hold øje med tegnene.','Før et fald mærker du det: Sejlet rykker, trækket forsvinder, næsen dykker, eller finnen slipper. Teksten siger, hvad du kan nå at gøre. På Let redder sejleren sig selv.'],
      ['Hvis du falder.','Sejleren svømmer riggen rundt mod vinden og lader sejlet løfte sig op. Det hedder vandstart. Er der for lidt vind, kravler sejleren op og trækker sejlet op i snoren.']]},
    difficulty:{easy:'Du styrer kursen og hvor meget sejlet trækker. Sejleren slækker selv i vindstødene og holder balancen.',hard:'Du styrer bommen selv. Haler du for meget ind, staller sejlet, og bliver trækket for stort, bliver sejleren kastet i vandet. Et vindstød varsles: tryk Q eller E, så står du imod. Med foil styrer du også højden med Shift og ↑ / ↓.'},
    camera:'LÆN DIG Q / E · PUMP MELLEMRUM · SLIP X',cameras:{4:'Med sejlerens øjne'},
    quay:'Slip sejlet, og drej væk fra kajen',ground:'Drej ud mod dybere vand. Finnen eller foilen rører bunden',rescue:'Sejlet er sluppet',
    names:{bridge:'Sejl og styring',kit:'Sejl og finne'},
    actions:{kit:card=>{
        const pick=(id,label,next)=>({id,label,on:next.sail===kit.sail&&next.foil===kit.foil,run:()=>choose(next,card.api.bridge())});
        return [{id:'size',as:'choice',label:'Sejl i m²',key:'4–9',children:SIZES.map(sail=>pick('sail-'+sail,String(sail),{...kit,sail}))},
          {id:'under',as:'choice',label:'Under brættet',key:'F',children:[pick('fin','Finne',{...kit,foil:false}),pick('foil','Foil',{...kit,foil:true})]},
          {id:'kit-how',as:'note',state:kit.sail+' m² passer til cirka '+comma(windFor(kit.sail))+' m/s. Lig stille for at skifte.'}];},
      bridge:(card,c)=>[...card.lever(c),card.held('horn','Pump','KeyT','T'),...(rides(c)?[{id:'height',as:'title',label:'Højde på foilen'},card.held('rise','Op','FoilUp','⇧ ↑'),card.held('sink','Ned','FoilDown','⇧ ↓')]:[]),{id:'wheel',as:'title',label:'Drej'},...card.steer(),{id:'lean',as:'title',label:'Læn dig'},card.held('lean-port','Bagbord','KeyQ','Q'),card.held('lean-starboard','Styrbord','KeyE','E')]},
    falls:{thrown:s=>(FELL[s.motor.why]||FELL.back)[0]+' · gør klar til at komme op igen',aboard:s=>s.motor.start?'Oppe igen med vandstart':'Oppe igen. Hal ind for at sejle'},
    // On Let the sail starts sheeted, and on Svær at the angle that suits the wind.
    begin(helm){helm.order.throttle=1;helm.settle=true;},
    orders(state,helm){
      const m=state.motor;
      if(helm.settle&&m?.best){helm.settle=false;if(state.crewDifficulty==='hard'||helm.easy===false)helm.order.throttle=Math.max(.45,global.SailingBoard.leverFor(m.best));}
      const down=code=>helm.held.has(code)?1:0;
      return {throttle:helm.order.throttle,sail:kit.sail,foil:kit.foil,horn:!!(down('KeyT')||down('Space')),trim:rides(helm)?lifts(helm):0};
    },
    gauge:m=>clamp(m.load||0,0,1.2)/1.2,
    stop:()=>0,
    // Space pumps, as the arms do it: held down. The game is paused with P.
    takes:(code,helm)=>code==='Space'||!!LIFT[code]&&helm.trim.shift&&rides(helm),
    key(code,helm){
      const digit=/^(?:Digit|Numpad)([4-9])$/.exec(code);
      if(digit){choose({...kit,sail:+digit[1]},helm);return true;}
      if(code==='KeyF'){choose({...kit,foil:!kit.foil},helm);return true;}
      if(code==='KeyP'){const b=document.getElementById('pauseButton');if(!b.hidden)b.click();return true;}
      return false;
    },
    // Her own two choices, for the dials and the card they open.
    kit:{now:()=>kit,swap:helm=>choose({...kit,foil:!kit.foil},helm)},
    readings(m){return [name({sail:m.sail,foil:m.foil})+(m.foil&&m.lift>.3?' · '+Math.round(Math.max(0,m.high||0)*10)*10+' cm oppe':''),m.pump>.1?'Pumper med sejl og ben':!m.rider.on?'':(m.line||0)>.1?'Trapez '+Math.round(m.line*100)+' % af trækket':'Armene holder sejlet'];},
    word(state,helm){
      const m=state.motor,v=helm.order.throttle;if(!m)return '';
      if(m.act==='fall'||m.act==='swim')return 'I vandet';if(m.act==='climb')return m.start?'Vandstart':'Trækker sejlet op';
      if(m.act==='tack')return 'Vender';if(m.act==='gybe')return 'Bommer';if(v<.03)return 'Sejlet er sluppet';
      return helm.easy?'Trækker '+Math.round(v*100)+' %':'Bom '+Math.round(Math.abs(m.rig.sheet)/DEG)+'°';
    },
    work:helm=>[Math.round(helm.order.throttle*100)+' %','Sejl'],
    // The boom in the dock's picture, and where it pulls best.
    sail(state){const m=state.motor;return m?.rig?{angle:m.rig.sheet,best:m.rider.on&&m.act==='sail'?m.best:null}:null;},
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,w=state.wind||{},wide=Math.abs(w.twa||0)/DEG,boom=Math.abs(m.rig.sheet)/DEG,best=Math.abs(m.best||0)/DEG,flying=m.foil&&m.lift>.5;
      if(m.act==='fall'||m.act==='swim'&&m.fly)return [...(FELL[m.why]||FELL.back),true];
      // A gust is told before the other signs, while there is still time.
      if(!helm.easy&&m.act==='sail'){
        if(m.saved>0)return ['Du står imod','Knæene bøjet, vægten tilbage og sejlet slækket til det, du kan holde',false];
        if(m.peril?.warn>0)return ['Vindstød!','Tryk Q eller E, og hold: ned i knæ, og slæk',true];
        if(m.peril?.level>.2&&signs(m))return [...signs(m),true];
      }
      if(m.act==='swim')return m.start?['Sejleren svømmer riggen rundt','Masten skal ligge mod vinden, før sejlet kan løfte',false]:['Sejleren svømmer hen til brættet','Der er for lidt vind til vandstart',false];
      if(m.act==='climb')return m.start?['Vandstart','Vinden tager fat i sejlet og løfter sejleren op på brættet',false]:['Sejlet trækkes op','Sejleren står på brættet og haler i snoren',false];
      if(m.act==='tack')return ['Vender','Sejleren går rundt om masten',false];
      if(m.act==='gybe')return ['Bommer','Sejlet svinger rundt foran, og fødderne skifter',false];
      if((w.tws??9)<.4)return ['Vindstille','Åbn Vejr (V) for at ændre vinden',false];
      if(m.pump>.4)return ['Pumper','Hvert tag i sejlet, og benene skubber brættet og '+(m.foil?'foilen':'finnen')+' frem',false];
      if(helm.order.throttle<.03)return ['Sejlet flagrer','Hal ind med ↑, så begynder brættet at sejle',false];
      if(wide<38)return ['For tæt på vinden','Drej væk fra vinden, så sejlet kan trække',true];
      if(m.spin>.4)return ['Finnen slipper','Fald lidt af, og slæk et øjeblik, så griber den igen',true];
      if(!helm.easy&&m.over>.05)return ['For meget tryk i sejlet','Slæk med ↓ nu, eller vælg et mindre sejl',true];
      if(!helm.easy&&boom<best-9)return ['Sejlet er halet for langt ind','Slæk med ↓, til bommen står i det grønne felt',true];
      if(!helm.easy&&boom>best+12)return ['Sejlet er for løst','Hal ind med ↑, til bommen står i det grønne felt',false];
      if(flying)return way>26?['Fuld fart på foilen','Små bevægelser er nok nu',false]:['Brættet flyver',helm.easy?'Vingen bærer det hele. Styr med små bevægelser':'W løfter brættet, og S sænker det',false];
      if(m.strap>.6)return way>26?['Fuld fart','Sejleren hænger i trapezen med begge fødder i stropperne',false]:wide<65?['Planer mod vinden','Fald lidt af, hvis farten falder',false]:['Brættet planer','Styr med ← og → · fald lidt af for mere fart',false];
      if((m.rig.hooked||0)>.5&&m.act==='sail'&&way<=7)return ['Hægtet i trapezen','Linen trækker i bommen, så armene kan hvile. Hold kursen på tværs af vinden',false];
      if(way>7)return ['På vej op at plane','Hold kursen på tværs af vinden · pump med mellemrum',false];
      const need=windFor(m.sail)*(m.foil?.75:.9);
      if((w.tws??9)<need)return ['Glider roligt',m.foil||m.sail>=9?'Vinden er for svag til at '+(m.foil?'flyve':'plane')+'. Pump med mellemrum i vindstødene':'Vinden er for svag til at plane. Prøv et større sejl eller foil',false];
      return ['Glider','Sejl på tværs af vinden, og pump med mellemrum for at komme op at plane',false];
    }
  };
  CRAFT.windsurfer=SURF;

  let still=()=>true,toast=()=>{},changed=()=>{};
  // Another sail or another fin. On the water he must lie still for it.
  function choose(next,helm){
    next=tidy(next);if(next.sail===kit.sail&&next.foil===kit.foil)return true;
    if(!still()){helm?.api.toast('Slip sejlet (X), og lig stille for at skifte',3);return false;}
    kit=next;store({...kit});changed();toast('Nu med '+name(kit),2.5);return true;
  }
  // The same choice on the start page.
  class Choice{
    constructor(api){
      wind=api.wind;store=api.store;still=api.still;toast=api.toast;changed=()=>{this.show();};kit=tidy(api.saved);this.api=api;
      const row=this.row=document.createElement('div');row.className='intro-difficulty intro-surf';row.hidden=true;
      row.innerHTML='<label for="introSail">Sejl</label><select id="introSail" aria-describedby="introSailHelp">'+SIZES.map(a=>'<option value="'+a+'">'+a+' m²</option>').join('')+'</select><label for="introFoil">Under brættet</label><select id="introFoil"><option value="fin">Finne</option><option value="foil">Foil</option></select><small id="introSailHelp"></small>';
      document.querySelector('.intro-difficulty').after(row);[this.size,this.under]=row.querySelectorAll('select');this.help=row.querySelector('small');
      this.size.onchange=()=>choose({...kit,sail:+this.size.value});this.under.onchange=()=>choose({...kit,foil:this.under.value==='foil'});
    }
    sync(boat){const pause=document.getElementById('pauseButton');if(pause)pause.title='Pause ('+(boat==='windsurfer'?'P':'mellemrum')+')';this.row.hidden=boat!=='windsurfer';if(!this.row.hidden)this.show();}
    show(){
      this.size.value=String(kit.sail);this.under.value=kit.foil?'foil':'fin';const now=wind(),best=bestFor(now);
      this.help.textContent=kit.sail+' m² passer til cirka '+comma(windFor(kit.sail))+' m/s. Vinden er '+comma(now,1)+' m/s'+(best!==kit.sail?', og til den passer '+best+' m² bedst':'')+'. '+
        (kit.foil?'Foilen løfter brættet fra cirka 5–6 m/s.':'Med finne planer brættet fra cirka 6–7 m/s.');
    }
  }
  global.TackWindsurfChoice=Choice;Choice.tidy=tidy;Choice.windFor=windFor;
})(globalThis);
