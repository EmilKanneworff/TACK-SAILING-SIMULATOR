/* Short lessons in the game. A lesson is data: a list of steps, each with a line
   of text, what to point at and what ends it. The runner only reads the boat and
   what the sheet's word says, so a lesson works on every sailing boat. */
(function(global){
  'use strict';
  const D=Math.PI/180;
  // until: tells (the close-up is open), word ('haul', 'ease', 'good': what the
  // sheet's word says), trim (how far in the sheet is, 0 to 1, from and to), turned (degrees from the course the step began on), and
  // hold (seconds of sailing it must be so). A step without until has "Videre".
  // needs: what the boat must be able to do, or the step is left out.
  const LESSONS=[
    {id:'telltails',title:'Tell tails',about:'Trådene, der viser om sejlet står rigtigt',
      sea:{speed:5,direction:200,x:0,y:-9500,angle:90},
      steps:[
        {text:'På sejlet sidder små tråde. Ligger de fladt bagud, trækker sejlet godt.'},
        {text:'Se dem tæt på. Tryk Æ eller knappen Tell tails.',point:['#tellButton'],until:{tells:true}},
        {text:'Slæk helt ud: hold S eller ↓. Se tråden blafre. Sejlet vil hales ind.',point:['.helm-keys','#bridgeThrottle','#tellView'],until:{trim:[0,.15],word:'haul',hold:1.5}},
        {needs:'overhaul',text:'Hal helt ind: hold W eller ↑. Nu hænger tråden i læ. Sejlet vil slækkes.',point:['.helm-keys','#bridgeThrottle','#tellView'],until:{trim:[.85,1],word:'ease',hold:1.5}},
        {text:'Find midten. Slæk og hal, til der står GODT over storsejlet.',point:['#tellView'],until:{word:'good',hold:2}},
        {title:'Prøv selv',text:'Drej båden med A eller D. Trim så til, til trådene strømmer igen, og hold det i 3 sekunder.',point:['#tellView'],until:{turned:25,word:'good',hold:3}}
      ]},
    {id:'tacking',title:'Stagvend uden at gå i stå',about:'Fart først, så roret, så skødet'},
    {id:'reef',title:'Reb sejlet',about:'Mindre sejl, når det blæser'},
    {id:'gusts',title:'Vindpust',about:'Se pustet komme, og vær klar'},
    {id:'rules',title:'Hvem skal vige?',about:'De vigtigste vigeregler'}
  ];
  const SLIP=2.5; // seconds a word may slip before the count starts over
  const WORDS={haul:1,ease:-1,good:0};
  const turn=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))/D;
  // Where a step stands. `facts` is {tells, word, trim, heading, time}; `memo` is kept
  // for the step and starts empty.
  function check(until,facts,memo){
    if(!until)return false;
    memo.from??=facts.heading;
    if(until.turned&&!memo.turned)memo.turned=turn(facts.heading,memo.from)>=until.turned;
    const ok=(!until.tells||facts.tells)&&(!until.trim||facts.trim>=until.trim[0]&&facts.trim<=until.trim[1])&&(until.word==null||facts.word===WORDS[until.word])&&(!until.turned||memo.turned);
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
  class Runner{
    constructor(api){
      this.api=api;this.run=null;this.marks=[];
      const make=(tag,props,parent)=>{const n=Object.assign(document.createElement(tag),props);parent?.append(n);return n;};
      this.make=make;
      const card=this.card=make('section',{id:'lessonCard',className:'lesson-card',hidden:true},document.body);
      card.setAttribute('aria-label','Lektion');
      this.count=make('small',{},card);this.head=make('h3',{},card);
      this.text=make('p',{id:'lessonText'},card);this.text.setAttribute('aria-live','polite');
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
    start(id){
      const lesson=LESSONS.find(l=>l.id===id);if(!lesson?.steps)return;
      this.stop();
      const why=this.api.refuses();if(why){this.api.toast(why,5);return;}
      this.api.sail(lesson.sea);
      this.run={lesson,steps:lesson.steps.filter(s=>!s.needs||this.api.can(s.needs)),step:-1,state:this.api.state(),memo:{},began:this.api.state().time};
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
      const total=run.steps.length,step=run.steps[run.step],over=!step;
      this.count.textContent=over?run.lesson.title:run.lesson.title+' · '+(run.step+1)+' af '+total;
      this.head.textContent=over?'Godt klaret':step.title||'';this.head.hidden=!this.head.textContent;
      this.text.textContent=over?'Du har gennemført lektionen på '+Math.round(this.api.state().time-run.began)+' sekunder.':step.text;
      this.next.hidden=over||!!step.until;this.skip.hidden=over||!step.until;
      this.again.hidden=this.more.hidden=!over;
      this.point(step?.point||[]);
      if(over)this.api.calm();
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
      const step=run.steps[run.step];
      if(step&&check(step.until,this.api.facts(),run.memo))this.advance();
    }
  }
  const api={LESSONS,check,Runner};
  global.TackLessons=api;
  if(typeof module!=='undefined')module.exports=api;
})(globalThis);
