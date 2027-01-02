/* Lobby transport and presentation. The room identity is issued by whoever keeps
 * the room: the host's own window (direct-link.js) or the live service. */
(() => {
  'use strict';
  const $ = id=>document.getElementById(id);
  const assets=new URL('.',document.currentScript.src);
  const protocol=globalThis.TackLiveProtocol, reconnectMs=30000, sessionKey='tack.live.session', nameKey='tack.lobby.name', figureKey='tack.lobby.figure';
  let figure={who:'mand',tint:0};
  const phases={lobby:'Venter på start',free:'Fri sejlads',countdown:'Nedtælling',race:'Kapsejlads',results:'Resultater'};
  let ws,room,adapter,fleet,pending,retryTimer,openTimer,reconnectDeadline=0,attempt=0;
  let worker,workerRun,settingsDraft;
  const direct=()=>globalThis.TackDirect?.ready;

  const message=(text,bad=false)=>{const line=$('lobbyMessage');line.textContent=text;line.classList.toggle('bad',bad);};
  const noRoom=code=>'Ingen lobby har koden '+code+'. Tjek tallene og prøv igen.';
  const send=data=>{
    if(ws?.readyState===WebSocket.OPEN&&ws.bufferedAmount<65536) {
      const whole=room?{...data,session:room.session}:data;
      ws.send(ws.local?whole:JSON.stringify(whole));
      return true;
    }
    return false;
  };
  const settingsFromForm=()=>{
    const [courseType,courseVariant]=$('lobbyCourse').value.split(':');
    return {mode:$('lobbyMode').value,courseType,courseVariant};
  };
  const url=()=>globalThis.FRI_VIND_REALTIME_URL||(location.protocol==='https:'?'':`ws://${location.hostname||'localhost'}:3001`);
  const inviteUrl=()=>{
    const link=new URL(location.pathname,location.origin);
    link.searchParams.set('lobby',room.code);
    return link.href;
  };
  function setPending(type){
    pending=type;
    $('lobbyCreate').disabled=$('lobbyJoin').disabled=Boolean(type);
    $('lobbyCreate').textContent=type==='create'?'Opretter…':'Opret lobby';
    $('lobbyJoin').textContent=type==='join'?'Tilslutter…':'Tilmeld';
  }
  function view(){
    $('lobbyConnect').hidden=Boolean(room);
    $('lobbyRoom').hidden=!room;
    $('lobbyTitle').textContent=room&&room.phase==='lobby'?'Venterum':'Sejl sammen';
    if(!room)return;
    $('lobbySetup').hidden=!(room.host&&room.phase==='lobby');
    $('lobbyCourse').hidden=$('lobbyCourseLabel').hidden=(settingsDraft??room.settings).mode!=='course';
    $('lobbyReady').hidden=room.phase!=='lobby';
    $('lobbySail').hidden=!(room.host&&room.phase==='lobby');
    $('lobbyReturn').hidden=!room.host||room.phase==='lobby';
    $('lobbyInvite').hidden=location.protocol==='file:';
  }
  // Open a room or join one: two tabs, one way at a time.
  let joining=false;
  function tab(join){
    joining=join;
    const [create,form]=document.querySelector('.lobby-ways').children;
    create.hidden=join;form.hidden=!join;
    $('lobbyTabCreate').setAttribute('aria-pressed',String(!join));
    $('lobbyTabJoin').setAttribute('aria-pressed',String(join));
    if($('lobbyMessage').classList.contains('bad'))message('');
  }
  function tabs(){
    const bar=document.createElement('div');bar.className='lobby-tabs';
    for(const [id,text,join] of [['lobbyTabCreate','Opret lobby',false],['lobbyTabJoin','Tilmeld med kode',true]]){
      const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;
      b.onclick=()=>{tab(join);if(join)$('lobbyCodeInput').focus();};
      bar.append(b);
    }
    document.querySelector('.lobby-ways').before(bar);
    tab(false);
    $('lobbyName').onkeydown=event=>{
      if(event.key!=='Enter')return;
      event.preventDefault();connect(joining?'join':'create');
    };
  }
  // The waiting room in two halves. A tall screen reads them as one column; a
  // phone on its side puts them next to each other.
  function sides(){
    const side=parts=>{const box=document.createElement('div');box.className='room-side';box.append(...parts);return box;};
    const room=$('lobbyRoom');
    room.append(side([room.querySelector('.lobby-code'),$('lobbyInviteLink'),$('lobbyWaiting'),$('lobbySail').parentElement]),
      side(['lobbyPlayers','lobbyCount','lobbySetup','lobbySettingsSummary','lobbyAuthority'].map($)));
  }
  // The figure and the colour are chosen before the game and sent with the hello.
  function figures(){
    const View=globalThis.TackCharacterView,LOOKS=globalThis.TackGuestsView.LOOKS;
    try{const kept=JSON.parse(localStorage.getItem(figureKey));if(View.look(kept))figure={who:kept.who,tint:kept.tint};}catch{}
    const button=(label,pick,on)=>{
      const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.onclick=()=>{
        Object.assign(figure,pick);
        try{localStorage.setItem(figureKey,JSON.stringify(figure));}catch{}
        draw();
      };
      b.setAttribute('aria-pressed',String(on));return b;
    };
    const names={mand:'Mand',dame:'Dame',pige:'Pige',dreng:'Dreng'};
    function draw(){
      const focus=document.activeElement?.getAttribute('aria-label');
      $('lobbyPeople').replaceChildren(...View.PEOPLE.filter(who=>LOOKS[who]).map(who=>{
        const b=button(names[who],{who},figure.who===who);
        b.innerHTML=View.icon(who,figure.tint)+'<span>'+names[who]+'</span>';return b;
      }));
      $('lobbyColours').replaceChildren(...View.COLOURS.map(({name,hex},tint)=>{
        const b=button(name,{tint},figure.tint===tint);b.style.setProperty('--tint',hex);return b;
      }));
      if(focus)$('lobbyConnect').querySelector('[aria-label="'+focus+'"]')?.focus();
    }
    draw();
  }
  function roster(info){
    room.phase=info.phase;
    // Boats taken over in the harbours, by anyone, lie the same in every window.
    globalThis.TackWalk?.follow(info.harbour,room.id);
    room.host=info.hostId===room.id;
    room.settings=info.settings;
    $('lobbyCode').textContent=room.code;
    const self=info.players.find(p=>p.id===room.id);
    const ready=$('lobbyReady');
    ready.textContent=self?.ready?'Meld ikke klar':'Meld klar';
    ready.setAttribute('aria-pressed',String(Boolean(self?.ready)));
    const free=room.capacity-info.players.length;
    $('lobbyCount').textContent=`${info.players.length} / ${room.capacity} spillere`;
    $('lobbyCount').dataset.free=info.phase!=='lobby'?'':free?` · ${free} ${free===1?'ledig plads':'ledige pladser'}`:' · fuld';
    $('lobbyAuthority').hidden=room.authority!=='browser';
    const el=(tag,name,text)=>{const e=document.createElement(tag);e.className=name;e.textContent=text;return e;};
    // The list is redrawn often; keep the place she has scrolled to.
    const scrolled=$('lobbyPlayers').scrollTop;
    $('lobbyPlayers').replaceChildren(...info.players.map(p=>{
      const li=document.createElement('li');
      li.classList.toggle('ready',Boolean(p.connected&&p.ready));
      const status=p.connected?(p.ready?'Klar':'Ikke klar'):'Afbrudt';
      const View=globalThis.TackCharacterView;
      let dot;
      if(View.look(p)){dot=document.createElement('span');dot.innerHTML=View.icon(p.who,p.tint);}
      else{dot=document.createElement('i');dot.style.background=p.color;}
      // The hidden dots let the line still read as one sentence.
      const who=el('span','who',''),top=el('b','',p.name);
      if(p.host)top.append(el('span','tag','Vært'));
      who.append(top,el('span','sep',' · '),el('small','',SailingBoats.get(p.boat).name));
      li.append(dot,who,el('span','sep',' · '),el('span','badge',status));
      return li;
    }));
    // A free place shows that the room still takes people.
    const open=info.phase==='lobby'&&info.players.length<room.capacity;
    if(open){
      $('lobbyPlayers').append(el('li','lobby-seat','Plads til '+free+' mere'));
    }
    $('lobbyPlayers').scrollTop=scrolled;
    $('lobbyWaiting').textContent=info.phase!=='lobby'?'':!room.host?'Du er med. Vent på, at værten starter.':
      info.players.length<2?'Venter på, at nogen skriver koden …':'';
    const courses={gates:'Op/ned',triangle:'Trekant'};
    const detail=info.settings.mode==='course'?'Kapsejlads · '+courses[info.settings.courseType]+
      (info.settings.courseVariant==='long'?' · Lang':info.settings.courseVariant==='short'?' · Kort':' · Egen bane'):'Fri sejlads';
    $('lobbySettingsSummary').textContent=detail+' · '+Number(info.env.speed).toLocaleString('da-DK')+' m/s · '+info.env.direction+'° · '+Number(info.env.waveHeight).toLocaleString('da-DK')+' m bølger · '+phases[info.phase];
    if(!room.host||info.phase!=='lobby'||settingsDraft&&Object.keys(settingsDraft).every(key=>settingsDraft[key]===info.settings[key]))
      settingsDraft=undefined;
    if(!settingsDraft){
      $('lobbyMode').value=info.settings.mode;
      if(info.settings.courseVariant!=='custom')$('lobbyCourse').value=info.settings.courseType+':'+info.settings.courseVariant;
    }
    if(!room.host||!fleet.inWorld)adapter.weather(info.env);
    fleet.roster(info.players,info.phase);
    if(info.phase==='lobby'||!room.host)stopWorker();
    view();
  }
  function saveSession(value){
    try{
      if(value)sessionStorage.setItem(sessionKey,JSON.stringify({code:value.code,session:value.session,token:value.token,relay:value.relay,keeper:value.keeper}));
      else sessionStorage.removeItem(sessionKey);
    }catch{}
  }
  function stopWorker(){
    worker?.terminate();
    worker=undefined;
    workerRun=undefined;
  }
  function onAuthority(data){
    if(!room.host||room.authority!=='browser')return;
    if(data.action==='start'){
      stopWorker();
      workerRun=data.run;
      try{
        const url=new URL('live-worker.js',assets);
        if(globalThis.TackRequireArchipelagoFields)url.searchParams.set('fields','precomputed');
        const simulation=new Worker(url);
        simulation.onmessage=event=>{
          if(worker===simulation)send(event.data);
        };
        simulation.onerror=()=>{
          if(worker===simulation)send({type:'authority-failed',run:workerRun,message:'Værtens browser kunne ikke starte sejladsen. Prøv igen.'});
        };
        worker=simulation;
      }catch{
        send({type:'authority-failed',run:workerRun,message:'Værtens browser kunne ikke starte sejladsen. Prøv igen.'});
      }
    }
    if(data.run===workerRun&&worker)worker.postMessage(data);
    else if(data.action==='resume')
      send({type:'authority-failed',run:data.run,message:'Værtens fane blev lukket eller genindlæst. Start igen fra lobbyen.'});
  }
  function stop(text,open=false,bad=false){
    clearTimeout(retryTimer);clearTimeout(openTimer);
    reconnectDeadline=attempt=0;
    const socket=ws;ws=null;
    if(socket?.readyState<2)socket.close();
    const active=fleet.inWorld;
    stopWorker();fleet.clear();room=null;settingsDraft=undefined;saveSession(null);setPending(null);view();
    adapter.wait(false);
    if(active&&open)adapter.openPanel('lobbyPanel',null,false);
    message(text,bad);
  }
  function retry(credentials){
    if(!reconnectDeadline)reconnectDeadline=Date.now()+reconnectMs;
    worker?.postMessage({action:'pause',run:workerRun});
    if(fleet.inWorld){fleet.synced=false;adapter.wait(true);}
    const remaining=reconnectDeadline-Date.now();
    if(remaining<=0){stop('Sessionen er afsluttet. Prøv at tilslutte dig igen.',true);return;}
    message('Forbindelsen er afbrudt. Prøver igen…');
    retryTimer=setTimeout(()=>openSocket(credentials),Math.min(remaining,500*2**Math.min(4,attempt++)));
  }
  function openSocket(first){
    let socket;
    // A room that lies at the live service is only found there.
    const relayed=first.relay||!direct();
    try{socket=relayed?new WebSocket(url()):globalThis.TackDirect.open(first);}
    catch{stop('Live-tjenesten er midlertidigt utilgængelig.',true);return;}
    ws=socket;
    const recovering=first.type==='resume';
    const deadline=recovering?Math.max(50,Math.min(7000,reconnectDeadline-Date.now())):80000;
    openTimer=setTimeout(()=>{if(ws===socket)socket.close();},deadline);
    // No host's browser had the code, and the live service may not answer either.
    const {missing,...asked}=first;
    socket.addEventListener('open',()=>{
      const hello={...asked,protocol,world:ArchipelagoData.version};
      if(ws===socket)socket.send(socket.local?hello:JSON.stringify(hello));
    });
    socket.addEventListener('message',event=>{
      if(ws!==socket)return;
      let m;
      try{m=typeof event.data==='string'?JSON.parse(event.data):event.data;}catch{return;}
      if(m.type==='joined'){
        if(m.protocol!==protocol||m.world!==ArchipelagoData.version){
          stop('Spilversionen passer ikke til live-tjenesten. Genindlæs siden.',true);
          return;
        }
        clearTimeout(openTimer);clearTimeout(retryTimer);reconnectDeadline=attempt=0;setPending(null);
        room={code:m.code,session:m.session,id:m.id,token:m.token,host:m.host,phase:m.phase,settings:m.settings,nextSeq:m.nextSeq,authority:m.authority,capacity:m.capacity,relay:relayed,keeper:!!socket.local};
        settingsDraft=undefined;
        saveSession(room);
        adapter.weather(m.env);
        fleet.joined(room,m.players);
        roster(m);
        message(recovering?'Forbindelsen er gendannet.':'Forbundet.');
      }else if(m.type==='roster'&&m.session===room?.session){
        roster(m);
      }else if(m.type==='authority'&&m.session===room?.session){
        onAuthority(m);
      }else if(m.type==='authority-status'&&m.session===room?.session){
        adapter.wait(m.waiting,'Værtens sejlads venter · hold fanen åben');
        if(m.message)message(m.message);
      }else if(m.type==='closed'&&m.session===room?.session){
        stop(m.message,true);
      }else if(m.type==='error'){
        // Not with a host's browser: perhaps the room lies at the live service.
        if(!relayed&&url()&&!room&&(m.code==='no-meeting'||m.code==='not-found'&&first.type==='join')){
          ws=null;clearTimeout(openTimer);socket.close();openSocket({...first,relay:true,missing:m.code==='not-found'});
          return;
        }
        // A service that is behind the game is not mended by reloading the page.
        const words=m.code==='version'&&!/værten/.test(m.message)?'Spillet og live-tjenesten har ikke samme version. Genindlæs siden. Hjælper det ikke, skal live-tjenesten opdateres.':m.message;
        const wrong=m.code==='not-found'&&first.type==='join';
        if(!room||recovering&&reconnectDeadline)stop(wrong?noRoom(first.code):words,true,true);
        // One who asked for a boat in a harbour hears the answer where he stands.
        else if(!globalThis.TackWalk?.refused(m.message))message(m.message,true);
      }else fleet.onMessage(m);
    });
    socket.addEventListener('close',()=>{
      if(ws!==socket)return;
      clearTimeout(openTimer);ws=null;
      if(room||recovering){
        const {code,session,token,relay}=room||first;
        retry({type:'resume',code,session,token,relay});
      }else stop(missing?noRoom(first.code):'Kunne ikke forbinde til live-tjenesten. Prøv igen.',false,true);
    });
  }
  function connect(type){
    if(pending||ws||room)return;
    if(!url()&&!direct())return message('Live-tjenesten er midlertidigt utilgængelig.');
    if(!direct()&&location.protocol==='https:'&&!url().startsWith('wss://'))return message('Live-tjenesten kræver en sikker forbindelse.');
    const typed=$('lobbyName').value.trim(),code=$('lobbyCodeInput').value.trim();
    // A code is all it takes: without a name she is simply "Sejler".
    const name=typed||'Sejler';
    try{localStorage.setItem(nameKey,typed);}catch{}
    if(type==='join'&&!/^\d{6}$/.test(code)){message('Koden skal have seks cifre.',true);$('lobbyCodeInput').focus();return;}
    setPending(type);message(type==='create'?'Opretter spil…':'Tilslutter…');
    openSocket({type,name,code,boat:adapter.getBoat(),...figure,...(type==='create'?{env:adapter.sharedWeather()}: {})});
  }
  async function copy(text,confirmation){
    try{await navigator.clipboard.writeText(text);message(confirmation);}
    catch{
      const field=$('lobbyInviteLink');
      field.hidden=false;field.value=text;field.select();
      message('Markér og kopiér teksten.');
    }
  }
  function init(options){
    adapter=options;fleet=new globalThis.FriVindFleet(adapter,send);
    figures();tabs();sides();
    for(const id of ['lobbyButton','introLobby'])$(id).onclick=event=>adapter.openPanel('lobbyPanel',event.currentTarget);
    $('lobbyClose').onclick=()=>adapter.closePanel('lobbyPanel');
    $('lobbyCreate').onclick=()=>connect('create');
    $('lobbyJoinForm').onsubmit=event=>{event.preventDefault();connect('join');};
    $('lobbyCodeInput').oninput=event=>{event.target.value=event.target.value.replace(/\D/g,'').slice(0,6);};
    $('lobbyCodeInput').onpaste=event=>{
      const code=event.clipboardData.getData('text').replace(/\D/g,'');
      if(code.length!==6)return;
      event.preventDefault();event.currentTarget.value=code;
    };
    $('lobbySail').onclick=()=>send({type:'start',settings:settingsDraft??settingsFromForm()});
    $('lobbyReturn').onclick=()=>send({type:'lobby'});
    $('lobbyReady').onclick=()=>send({type:'ready',ready:$('lobbyReady').getAttribute('aria-pressed')!=='true'});
    $('lobbyLeave').onclick=()=>{send({type:'leave'});stop('Du har forladt lobbyen.');};
    for(const id of ['lobbyMode','lobbyCourse'])$(id).onchange=()=>{
      // An earlier relay reply can arrive between selecting a course and clicking Start.
      settingsDraft=settingsFromForm();
      view();
      send({type:'settings',settings:settingsDraft});
    };
    $('lobbyCopy').onclick=()=>copy(room.code,'Koden er kopieret.');
    $('lobbyInvite').onclick=()=>copy(inviteUrl(),'Invitationslinket er kopieret.');
    try{$('lobbyName').value=localStorage.getItem(nameKey)??'';}catch{}
    const code=new URLSearchParams(location.search).get('lobby');
    if(/^\d{6}$/.test(code??'')){
      $('lobbyCodeInput').value=code;tab(true);
      adapter.openPanel('lobbyPanel',null,false);
      $('lobbyJoin').focus();
    }
    let credentials;
    try{credentials=JSON.parse(sessionStorage.getItem(sessionKey));}catch{}
    if(credentials?.keeper){
      // The room lay in this window, and went with it.
      saveSession(null);message('Siden blev genindlæst, og dit spil er lukket. Opret et nyt.');
    }else if(credentials?.code&&(!code||code===credentials.code)&&(url()||direct())){
      setPending('join');retry({type:'resume',...credentials});
    }
  }
  function boatChanged(boat){
    if(room&&!['free','lobby'].includes(room.phase)){message('Bådvalg er låst under løbet.');return false;}
    if(room)send({type:'boat',boat});
    return true;
  }
  // Ask the host for a boat asleep in a harbour (walk.js). `n` is how many times
  // her place was taken before, as this window saw it.
  function take(boat,n){
    if(!room||room.phase!=='free')return false;
    send({type:'boat',boat:boat.id,at:{port:boat.port.id,i:boat.port.boats.indexOf(boat.row),n,x:boat.x,y:boat.y,theta:boat.theta}});
    return true;
  }
  globalThis.FriVindLobby={init,boatChanged,take,startFree:()=>fleet?.startFree(),startRace:(...args)=>fleet?.startRace(...args),
    step:(...args)=>fleet?.step(...args),release:()=>fleet?.release(),render:(...args)=>fleet?.render(...args),
    back:()=>send({type:'lobby'}),get online(){return !!room;},get fleet(){return fleet;}};
})();
