/* The trim menu on G, one of the menus in dial-menu.js. The boat in the ring is
   seen from behind, where the trim shows: how far the head of the sail opens,
   where the sheet is made fast on the traveller, and what the vang holds. */
(function(global){
  'use strict';
  if(!global.TackDialMenu)return;
  const {ICONS}=global.TackGearDials,{Picture:Ring}=global.TackDialMenu,{TOOLS,make}=global.TackGearPanel,DEG=Math.PI/180;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),whole=x=>String(Math.round(x)),tool=id=>TOOLS.find(t=>t.id===id);
  const LIST=[[1,'release','Slip'],[2,'heaveTo'],[3,'vang'],[4,'traveller','Vogn'],[5,'preventer','Bomstop'],[6,'board'],[7,'rudder']];
  Object.assign(ICONS,{
    release:'<path d="M5 3v18M5 5c4-3 6 3 9 0s4 1 6 0M5 11c4-3 6 3 9 0s4 1 6 0M5 17c3-2 5 2 7 0"/>',
    heaveTo:'<path d="M12 3v14M12 5 6 15h6M12 4c5 3 7 7 7 11z"/><path class="water" d="M3 20c2-1.6 4 1.6 6 0s4 1.6 6 0 4 1.6 6 0"/>',
    vang:'<path d="M6 3v18M6 9h15"/><path class="fill" style="fill:none" d="M6 19 16 9"/>',
    traveller:'<path d="M3 18h18M5 16v4M19 16v4M12 4v6"/><rect class="live fill" style="transform:translateX(calc(var(--v,0)*6px))" x="9.5" y="12" width="5" height="5" rx="1"/>',
    preventer:'<path d="M5 3v18M5 9h15"/><path class="fill" style="fill:none" d="M18 9l3 11H9"/>',
    board:ICONS.foils,
    rudder:'<path d="M1 7h15l-1 4.5H1z"/><path class="live fill" style="transform-origin:18px 8px;transform:rotate(calc((1 - var(--v,1))*-88deg))" d="M16.7 7h3v13h-2.4z"/>'
  });
  // How a press sets what has more than on and off. Three ways to try.
  const WAY=clamp(+new URLSearchParams(location.search).get('trim')||1,1,3);
  const STEPS={vang:[0,.25,.55,.8,1],traveller:[0,.5,1,-1,-.5]};

  class Trim{
    constructor(menu){this.menu=menu;this.held=0;Object.assign(this,{id:'trim',letter:'G',dial:'trim',name:'Trim',words:'trimmenuen'});}
    get panel(){return this.menu.panel;}
    // The traveller counts from the middle up towards the wind.
    windward(c){return -(Math.sign(c.s.boom)||1);}
    share(c,id){return id==='vang'?tool('vang').slider.get(c):tool('traveller').slider.get(c)*this.windward(c);}
    order(c,id,v){tool(id).slider.set(id==='vang'?clamp(v,0,1):clamp(v,-1,1)*this.windward(c),this.panel);}
    say(id,v){return id==='vang'?(v>.9?'Helt stram':v<.1?'Helt løs':whole(100*v)+' % stram'):Math.abs(v)<.04?'I midten':whole(100*Math.abs(v))+' % mod '+(v>0?'luv':'læ');}
    read(c,stop){
      return LIST.filter(([,id])=>c.gear.has(id)).map(([n,id,short])=>{
        const t=tool(id),v=t.view(c),off=stop||(v.off&&!v.pressed?v.off:'');
        const point={n,id,name:short||t.name,icon:id,on:!!(v.pressed||v.lit),busy:!!v.busy,off,value:v.value??+!!v.pressed,text:v.full||v.state,run:()=>v.pressed?this.panel.turnOff(t):this.panel.press(t)};
        if(STEPS[id]){
          const now=id==='vang'?c.g.vang:c.g.traveller*this.windward(c),mid=id==='traveller'&&Math.abs(now)<.04;
          Object.assign(point,{value:id==='vang'?now:Math.abs(now),figure:mid?'Midt':whole(100*Math.abs(now)),unit:mid?'':id==='vang'?'% stram':now>0?'% luv':'% læ',text:this.say(id,now),busy:Math.abs(now-this.share(c,id))>.02,run:()=>this.set(c,id)});
          if(this.chosen===id)Object.assign(point,{hint:true,wait:WAY===2?t.name+': ↑ '+(id==='vang'?'strammer':'mod luv')+', ↓ '+(id==='vang'?'slækker':'mod læ')+'. Tryk '+n+' igen for at slutte':' '});
        }else if(id==='board'||id==='rudder')point.figure=id==='board'?whole(100*c.g.board)+' %':'';
        return point;
      });
    }
    set(c,id){
      if(WAY>1){this.choose(this.chosen===id?null:id);return;}
      // The next step from where it stands, and round again.
      const list=STEPS[id],v=this.share(c,id),at=list.reduce((best,x,i)=>Math.abs(x-v)<Math.abs(list[best]-v)?i:best,0),next=list[(at+1)%list.length];
      this.order(c,id,next);this.menu.say(tool(id).name+': '+this.say(id,next));
    }
    choose(id){
      this.chosen=id;this.held=0;this.slide?.remove();this.slide=null;
      if(!id||WAY!==3)return;
      const c=this.panel.context(),low=id==='vang'?0:-100,input=make('input',{type:'range',class:'sheet-range',min:low,max:100,step:1,value:Math.round(100*this.share(c,id)),'aria-label':tool(id).name}),out=make('output',{});
      const [a,b]=id==='vang'?['Løs','Stram']:['Læ','Luv'],show=()=>{input.style.setProperty('--fill',(input.value-low)/(100-low)*100+'%');out.textContent=tool(id).name+': '+this.say(id,input.value/100);};
      input.oninput=()=>{this.order(this.panel.context(),id,input.value/100);show();};show();
      this.slide=make('div',{class:'menu-slide'},out,make('small',{},a),input,make('small',{},b));this.menu.dock.dock.append(this.slide);
    }
    shown(on){if(!on)this.choose(null);}
    // While a thing is chosen the arrows work it, and the sheet rests.
    key(event){
      if(WAY!==2||!this.chosen)return false;
      const way={ArrowUp:1,KeyW:1,ArrowDown:-1,KeyS:-1}[event.code];if(!way)return false;
      if(!event.repeat){this.held=way;this.at=performance.now();addEventListener('keyup',up=>{if(up.code===event.code)this.held=0;},{once:true});}
      return true;
    }
    picture(c){return new Picture(this.menu,this,c);}
  }
  Object.assign(Trim,{letter:'G',title:'Trim',help:'Åbner trimmenuen med et kort tryk. 1 slipper skøderne, 2 lægger bi, 3 er kickeren, 4 skødevognen og 5 bomsikringen. G eller Esc lukker den.'});

  // ---- The boat from behind ---------------------------------------------------
  // The angles are the boat's own: boom, twist and heel. Her width and the track
  // are drawn larger than life, so that they can be read.
  const MAST=50,DECK=62,BOOM=54,HEAD=2,LONG=27;
  class Picture extends Ring{
    constructor(menu,kind,c){
      const has=id=>menu.now.has(id),part=(id,body)=>has(id)?'<g data-part="'+id+'">'+body+'<title>'+tool(id).name+'</title></g>':'';
      super(menu,'<path class="sea" d="M4 70q6-3 12 0t12 0 12 0 12 0 12 0 12 0 12 0 8 0"/><g class="heel">'
        +part('board','<path class="under" d=""/>')+part('rudder','<path class="under" d=""/>')
        +'<path class="hull" d="M31 '+DECK+'H69Q69 70 58 74H42Q31 70 31 '+DECK+'Z"/>'
        +part('heaveTo','<path class="jib" d=""/>')+'<path class="sail" d=""/><path class="mast" d="M50 '+DECK+'V'+HEAD+'"/><path class="boom" d=""/>'
        +part('preventer','<path class="line" d=""/>')+part('vang','<path class="line" d=""/>')
        +part('traveller','<path class="rail" d="M36 '+(DECK-1.5)+'H64"/><rect x="-3" y="'+(DECK-4)+'" width="6" height="4" rx="1"/>')+part('release','<path class="line" d=""/>')+'</g>','åben top');
      this.kind=kind;const find=q=>this.nodes[0].querySelector(q);this.turn=find('.heel');this.sail=find('.sail');this.boom=find('.boom');this.of=id=>find('[data-part='+id+']');this.last=0;
    }
    write(node,d){if(node&&node.getAttribute('d')!==d)node.setAttribute('d',d);}
    draw(c){
      const {kind}=this,{s,g}=c,now=performance.now(),dt=Math.min(.1,(now-this.last)/1000);this.last=now;
      if(kind.held&&kind.chosen){const id=kind.chosen;kind.order(c,id,kind.share(c,id)+kind.held*dt*.55);}
      const sail=s.sail?.main||{},angle=s.boom??0,side=Math.sign(angle)||1,twist=Math.abs(sail.twist??s.sail?.twist??c.model.baseTwist??.1),up=c.sail('main').level,flap=g.release?1:0;
      const out=v=>side*LONG*(1-.93*Math.pow(v,1.15))*Math.sin(Math.min(1.55,Math.abs(angle)+twist*v*v)+flap*.18*Math.sin(now/90+v*9)*v),f=x=>x.toFixed(1),Y=v=>BOOM-(BOOM-HEAD-3)*v*up;
      this.turn.setAttribute('transform','rotate('+f((s.heel||0)/DEG)+' 50 68)');
      let leech='';for(let i=0;i<=10;i++)leech+=(i?'L':'M')+f(MAST+out(i/10))+' '+f(Y(i/10));
      this.write(this.sail,up>.02?leech+'L50 '+f(Y(1))+'V'+BOOM+'Z':'');
      const end=MAST+out(0);this.write(this.boom,'M50 '+BOOM+'H'+f(end));
      const car=MAST+11*(g.traveller||0),track=this.of('traveller'),sheet=MAST+.8*(end-MAST);
      if(track){track.querySelector('rect').setAttribute('transform','translate('+f(car)+' 0)');}
      const slack=flap?6:0;this.write(this.of('release')?.querySelector('.line'),'M'+f(car)+' '+(DECK-3)+'Q'+f((car+sheet)/2+slack)+' '+f(DECK-3+slack*.5)+' '+f(sheet)+' '+BOOM);
      this.write(this.of('vang')?.querySelector('.line'),'M50 '+(DECK-.5)+'L'+f(MAST+.38*(end-MAST))+' '+BOOM);
      this.write(this.of('preventer')?.querySelector('.line'),'M'+f(end)+' '+BOOM+'L'+f(MAST+side*18)+' '+DECK);
      const back=g.heaveTo.on?-side:side,j=.75*LONG*Math.sin(Math.max(.25,Math.abs(s.sail?.jib?.angle??angle)));
      this.write(this.of('heaveTo')?.querySelector('.jib'),'M50 12Q'+f(MAST+back*j*.7)+' 34 '+f(MAST+back*j)+' '+(DECK-5)+'L50 '+(DECK-3)+'Z');
      this.write(this.of('board')?.querySelector('.under'),'M46.5 73V'+f(73+13*(g.board??1))+'H53.500V73Z');
      this.write(this.of('rudder')?.querySelector('.under'),'M48.7 '+(DECK+2)+'V'+f(DECK+2+22*(g.rudderDown??1))+'H51.3V'+(DECK+2)+'Z');
      for(const node of this.parts){const p=this.menu.now.get(node.dataset.part);if(p){node.toggleAttribute('data-up',!!p.on);node.toggleAttribute('data-chosen',this.kind.chosen===p.id);node.style.setProperty('--w',(1+1.6*(p.id==='vang'?g.vang:.4)).toFixed(2));}}
      this.arc(twist/DEG/25,up>.02?whole(twist/DEG)+'°':'–');
    }
  }
  global.TackDialMenu.add(Trim);
})(globalThis);
