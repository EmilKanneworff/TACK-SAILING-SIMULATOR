/* Short lessons in the game. A lesson is data: a list of steps, each with a line
   of text, what to point at and what ends it. The runner only reads the boat and
   what the sheet's word says, so a lesson works on every sailing boat. */
(function(global){
  'use strict';
  const D=Math.PI/180;
  // until: tells (the close-up is open), word ('haul', 'ease', 'good': what the
  // sheet's word says), trim (how far in the sheet is, 0 to 1, from and to), turned (degrees from the course the step began on), and
  // hold (seconds of sailing it must be so). A step without until has "Videre".
  // speed (knots through the tack lesson), tacked (she has put her bow through
  // the wind), kept (knots she must not stay under while near head to wind), puff
  // (in a puff or out of it), eased and hauled (the sheet moved since the step
  // began), ride (a puff eased out and hauled in again), gave (kept clear of
  // the practice boat).
  // meet: a practice boat is sent: `angle` is the player's course off the wind
  // and `other` hers, degrees, the sign says the tack; `pace` is her share of
  // the player's speed where she is to be overtaken.
  // needs: what the boat must be able to do, or the step is left out.
  const LESSONS=[
    {id:'telltails',title:'Tell tails',about:'Trådene, der viser om sejlet står rigtigt',
      sea:{speed:5,direction:200,x:0,y:-9500,angle:90},
      steps:[
        {text:'På sejlet sidder små tråde. Ligger de fladt bagud, trækker sejlet godt.'},
        {text:'Se dem tæt på. Tryk Æ eller knappen Tell tails.',point:['#tellButton'],until:{tells:true}},
        {text:'Slæk helt ud: hold S eller ↓. Se tråden blafre. Sejlet vil hales ind.',point:['.helm-keys','#bridgeThrottle','#tellView'],until:{trim:[0,.25],word:'haul',hold:1.5}},
        {needs:'overhaul',text:'Hal helt ind: hold W eller ↑. Nu hænger tråden i læ. Sejlet vil slækkes.',point:['.helm-keys','#bridgeThrottle','#tellView'],until:{trim:[.75,1],word:'ease',hold:1.5}},
        {text:'Find midten. Slæk og hal, til der står GODT over storsejlet.',point:['#tellView'],until:{word:'good',hold:2}},
        {title:'Prøv selv',text:'Drej båden med A eller D. Trim så til, til trådene strømmer igen, og hold det i 3 sekunder.',point:['#tellView'],until:{turned:25,word:'good',hold:3}}
      ]},
    {id:'tacking',title:'Stagvend uden at gå i stå',about:'Fart først, så roret, så skødet',needs:'tack',
      without:'Et råsejl kan ikke stagvende. Vælg en anden sejlbåd under Vælg båd.',
      sea:{speed:5,direction:200,x:0,y:-9500,angle:60,trimmed:true,balanced:true},
      steps:[
        {text:'At stagvende er at dreje stævnen gennem vinden. Uden fart går båden i stå.'},
        {text:'Fart først: sejl på skrå op mod vinden, og trim med W og S, til farten er god.',point:['.helm-keys','#bridgeThrottle'],until:{speed:2,hold:3}},
        {text:'Vend: hold A, og drej op gennem vinden. Når sejlet fylder på den anden side, så tryk 0 (ret roret).',point:['.helm-keys'],until:{tacked:true},hard:'På Svær: flyt vægten til den nye luvside med Q eller E, når sejlet skifter side.'},
        {text:'Fald lidt af med D, hvis båden står stille. Hal ind, og få farten igen.',point:['.helm-keys','#bridgeThrottle'],until:{speed:2,hold:3}},
        {title:'Prøv selv',text:'Vend tilbage: få fart, hold D helt gennem vinden, og tryk 0. Farten må ikke dø undervejs.',until:{tacked:true,speed:2,kept:.3,hold:1},hard:'På Svær: flyt vægten til den nye luvside med Q eller E, når sejlet skifter side.'}
      ]},
    {id:'reef',title:'Reb sejlet',about:'Mindre sejl, når det blæser'},
    {id:'gusts',title:'Vindpust',about:'Se pustet komme, og vær klar',
      sea:{speed:6,direction:200,x:0,y:-9500,angle:70,gusts:.8,trimmed:true,balanced:true},
      steps:[
        {text:'Vinden kommer i pust. Et pust ses som mørkt vand til luv, før det rammer.'},
        {text:'Sejl videre, og hold øje med vandet til luv. Vent på det næste pust.',until:{puff:true}},
        {text:'Nu er pustet her. Slæk lidt ud: tryk S.',point:['.helm-keys','#bridgeThrottle'],until:{eased:.05},hard:'På Svær holder du også båden ned med vægten: 1, 2 eller 3.'},
        {text:'Vent, til pustet er væk. Hal så ind igen med W.',point:['.helm-keys','#bridgeThrottle'],until:{puff:false,hauled:.05}},
        {title:'Prøv selv',text:'Næste pust: slæk, når det rammer, og hal ind, når det er forbi.',until:{ride:.05}}
      ]},
    {id:'rules',title:'Hvem skal vige?',about:'De vigtigste vigeregler',
      sea:{speed:5,direction:200,x:0,y:-9500,angle:50,trimmed:true,balanced:true},
      steps:[
        {text:'Når to både mødes, skal den ene vige. Pilen og teksten øverst siger, når det er dig.'},
        {text:'Modsatte halse: har du vinden fra bagbord, viger du. Fald af med D, og gå bag om.',point:['.helm-keys'],meet:{angle:50,other:-50},until:{gave:true}},
        {text:'Samme halse, og du er til luv: så viger du. Luf op med A, væk fra den anden.',point:['.helm-keys'],meet:{angle:80,other:62},until:{gave:true}},
        {text:'Indhenter du en båd bagfra, viger du. Styr uden om med A eller D.',point:['.helm-keys'],meet:{angle:80,other:80,pace:.45},until:{gave:true}},
        {title:'Prøv selv',text:'Der kommer en båd. Se, hvor vinden kommer fra, og vig i god tid.',meet:{angle:65,other:-45},until:{gave:true}}
      ]}
  ];
  const SLIP=2.5; // seconds a word may slip before the count starts over
  const STALL=5; // seconds head to wind without way before she has stalled
  const WORDS={haul:1,ease:-1,good:0};
  const turn=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))/D;
  // Where a step stands. `facts` is {tells, word, trim, heading, time}; `memo` is kept
  // for the step and starts empty.
  function check(until,facts,memo){
    if(!until)return false;
    memo.from??=facts.heading;
    if(until.turned&&!memo.turned)memo.turned=turn(facts.heading,memo.from)>=until.turned;
    const tacked=!until.tacked||crossed(until,facts,memo);
    // A puff that is already on is not waited for: the next one is.
    if(facts.puff===false)memo.lull=true;
    // The sheet, from where it was when the step began or the puff did.
    const moved=facts.trim-(memo.trim??=facts.trim);
    if(until.eased&&-moved>=until.eased)memo.eased=true;
    if(until.hauled){
      if(facts.puff!==false||moved<0)memo.trim=Math.min(memo.trim,facts.trim);
      if(facts.trim-memo.trim>=until.hauled)memo.hauled=true;
    }
    if(until.ride){
      if(!memo.out){
        if(!facts.puff)memo.trim=facts.trim;
        else if(memo.trim-facts.trim>=until.ride)memo.out={low:facts.trim};
      }else{
        memo.out.low=Math.min(memo.out.low,facts.trim);
        if(!facts.puff&&facts.trim-memo.out.low>=until.ride)memo.rode=true;
      }
    }
    const ok=tacked&&(!until.speed||facts.speed>=until.speed)&&(until.puff==null||(until.puff?facts.puff&&memo.lull:!facts.puff||memo.hauled))&&(!until.eased||memo.eased)&&(!until.hauled||memo.hauled)&&(!until.ride||memo.rode)&&(!until.gave||!!facts.meet?.gave)&&(!until.tells||facts.tells)&&(!until.trim||facts.trim>=until.trim[0]&&facts.trim<=until.trim[1])&&(until.word==null||facts.word===WORDS[until.word])&&(!until.turned||memo.turned);
    // A boat gathering way moves her own wind, and the word slips for a moment:
    // the seconds got so far are kept unless it stays wrong.
    if(!ok){
      memo.bad??=facts.time;memo.last=null;
      if(facts.time-memo.bad>SLIP)memo.got=0;
      return false;
    }
    memo.got=(memo.got||0)+(memo.last==null?0:facts.time-memo.last);
    memo.bad=null;memo.last=facts.time;
    return memo.got>=(until.hold||0)-1e-9;
  }
  // Has she gone through the wind since the step began? A gybe only moves the
  // mark. With `kept`, a tack she stalled in does not count: sail on and go again.
  function crossed(until,facts,memo){
    const side=Math.sign(facts.twa)||0,off=Math.abs(facts.twa);
    memo.side||=side;
    if(until.kept){
      // Nearly stopped is no harm; lying there head to wind is.
      if(off<35&&facts.speed<until.kept){memo.low??=facts.time;if(facts.time-memo.low>STALL)memo.stalled=true;}
      else memo.low=null;
      if(memo.stalled&&off>=40&&facts.speed>=(until.speed||0)){memo.stalled=false;memo.side=side;}
    }
    if(side&&side!==memo.side&&off>100)memo.side=side;
    return !memo.stalled&&!!side&&side!==memo.side&&off>=35;
  }
  class Runner{
    constructor(api){
      this.api=api;this.run=null;this.marks=[];
      const make=(tag,props,parent)=>{const n=Object.assign(document.createElement(tag),props);parent?.append(n);return n;};
      this.make=make;
      const card=this.card=make('section',{id:'lessonCard',className:'lesson-card',hidden:true},document.body);
      card.setAttribute('aria-label','Lektion');
      this.count=make('small',{},card);this.head=make('h3',{},card);
      this.text=make('p',{id:'lessonText'},card);this.text.setAttribute('aria-live','polite');
      // Where the lesson is not about her weight it starts on Let, and the
      // player may take it on Svær instead. Kept for the visit, not saved.
      this.level='easy';
      const levels=this.levels=make('div',{className:'lesson-level',hidden:true},card);
      make('span',{textContent:'Sværhedsgrad'},levels);
      this.levelButtons=[['easy','Let'],['hard','Svær']].map(([value,text])=>{
        const b=make('button',{type:'button',textContent:text},levels);b.dataset.level=value;
        b.addEventListener('click',e=>{this.choose(value);if(e.detail)this.api.done();});return b;});
      const bar=make('div',{className:'lesson-bar'},card),press=(id,text,run)=>{
        const b=make('button',{id,type:'button',textContent:text},bar);
        b.addEventListener('click',e=>{run();if(e.detail)this.api.done();});return b;};
      this.next=press('lessonNext','Videre',()=>this.advance());
      this.skip=press('lessonSkip','Spring over',()=>this.advance());
      this.again=press('lessonAgain','Prøv igen',()=>this.start(this.run.lesson.id));
      this.more=press('lessonMore','Alle lektioner',()=>{this.stop();this.api.list();});
      this.quit=press('lessonClose','Luk',()=>this.stop());
      this.list();
    }
    list(){
      const box=document.getElementById('lessonList');if(!box)return;
      box.replaceChildren(...LESSONS.map((lesson,i)=>{
        const b=this.make('button',{type:'button',disabled:!lesson.steps});b.dataset.lesson=lesson.id;
        this.make('b',{textContent:(i+1)+'. '+lesson.title},b);
        this.make('small',{textContent:lesson.about},b);
        this.make('i',{textContent:lesson.steps?'Start':'Kommer'},b);
        b.addEventListener('click',()=>this.start(lesson.id));
        return b;
      }));
    }
    choose(level){
      this.level=level==='hard'?'hard':'easy';
      for(const b of this.levelButtons)b.setAttribute('aria-pressed',String(b.dataset.level===this.level));
      // Only a lesson with the choice touches the difficulty.
      if(!this.run?.lesson.sea.balanced)return;
      this.api.level?.(this.level);
      const step=this.run.steps[this.run.step];if(step&&!this.run.retry)this.text.textContent=this.say(step);
    }
    // A step's words, with what Svær asks besides.
    say(step){return step.text+(this.level==='hard'&&step.hard?' '+step.hard:'');}
    start(id){
      const lesson=LESSONS.find(l=>l.id===id);if(!lesson?.steps)return;
      this.stop();
      const why=this.api.refuses()||(lesson.needs&&!this.api.can(lesson.needs)?lesson.without:'');if(why){this.api.toast(why,5);return;}
      this.api.sail(lesson.sea);
      this.run={lesson,steps:lesson.steps.filter(s=>!s.needs||this.api.can(s.needs)),step:-1,state:this.api.state(),memo:{},began:this.api.state().time};
      this.levels.hidden=!lesson.sea.balanced;this.choose(this.level);
      this.card.hidden=false;this.advance();
      this.loop=requestAnimationFrame(()=>this.frame());
    }
    stop(){
      if(!this.run)return;
      cancelAnimationFrame(this.loop);this.run=null;this.card.hidden=true;this.point([]);this.api.calm();
    }
    advance(){
      const run=this.run;if(!run||run.step>=run.steps.length)return;
      run.step++;run.memo={};
      const met=run.steps[run.step]?.meet;
      if(met){this.api.meet(run.lesson.sea,met);run.state=this.api.state();}
      const total=run.steps.length,step=run.steps[run.step],over=!step;
      this.count.textContent=over?run.lesson.title:run.lesson.title+' · '+(run.step+1)+' af '+total;
      this.head.textContent=over?'Godt klaret':step.title||'';this.head.hidden=!this.head.textContent;
      this.text.textContent=over?'Du har gennemført lektionen på '+Math.round(this.api.state().time-run.began)+' sekunder.':this.say(step);
      this.next.hidden=over||!!step.until;this.skip.hidden=over||!step.until;
      this.again.hidden=this.more.hidden=!over;
      this.point(step?.point||[]);
    }
    // A pulsing frame round each thing the step speaks of.
    point(targets){
      while(this.marks.length>targets.length)this.marks.pop().box.remove();
      targets.forEach((selector,i)=>{
        this.marks[i]??={box:this.make('div',{className:'lesson-mark'},document.body)};
        this.marks[i].selector=selector;
      });
      this.place();
    }
    place(){
      for(const {box,selector} of this.marks){
        const node=document.querySelector(selector),r=node?.getClientRects().length?node.getBoundingClientRect():null;
        box.hidden=!r?.width;
        if(r?.width)Object.assign(box.style,{left:r.left-5+'px',top:r.top-5+'px',width:r.width+10+'px',height:r.height+10+'px'});
      }
    }
    frame(){
      const run=this.run;if(!run)return;
      // Another boat, a restart or a flight ends the lesson.
      if(this.api.state()!==run.state||this.api.away()){this.stop();return;}
      this.loop=requestAnimationFrame(()=>this.frame());
      this.card.classList.toggle('covered',this.api.covered());
      for(const m of this.marks)m.box.classList.toggle('covered',this.api.covered());
      this.place();
      const step=run.steps[run.step];if(!step)return;
      const facts=this.api.facts();
      // The boats touched, or passed without her giving way: once more.
      if(step.meet&&facts.meet?.failed){
        run.retry??={at:facts.time+2.5,why:facts.meet.failed};
        this.text.textContent=run.retry.why==='hit'?'I stødte sammen. Vi prøver igen.':'Du vigede ikke. Vi prøver igen.';
        if(facts.time>=run.retry.at){run.retry=null;run.memo={};this.api.meet(run.lesson.sea,step.meet);run.state=this.api.state();this.text.textContent=this.say(step);}
        return;
      }
      if(check(step.until,facts,run.memo)){this.advance();return;}
      if(step.until?.kept){
        const text=run.memo.stalled?'Båden gik i stå. Fald lidt af, få fart, og vend igen.':this.say(step);
        if(this.text.textContent!==text)this.text.textContent=text;
      }
    }
  }
  const api={LESSONS,check,Runner};
  global.TackLessons=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
