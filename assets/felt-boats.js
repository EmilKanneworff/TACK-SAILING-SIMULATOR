/* The boats from the side, bow to the right, for trial 2 of the dock's right
   side. A group with data-part is one thing that can be pressed, and data-at is
   where its line ends. The water lies at y 108. */
(function(global){
  'use strict';
  const crew=(x,y,at)=>`<g data-part="crew" data-at="${at||x+' '+(y-9)}"><rect class="touch" x="${x-14}" y="${y-22}" width="28" height="24"/><circle class="ink" cx="${x}" cy="${y-13}" r="3.6"/><path class="body" d="M${x} ${y-9}v8"/></g>`;
  const anchor=(x,y,at)=>`<g data-part="harbour" data-at="${at||x+' '+(y+7)}"><rect class="touch" x="${x-10}" y="${y-8}" width="24" height="60"/><path class="chain" d="M${x} ${y}V${y+44}"/><g class="drop"><path class="hook" d="M${x} ${y}v12M${x-3} ${y+3}h6M${x-6} ${y+8}c1 6 11 6 12 0"/></g></g>`;
  const prop=(x,y)=>`<g data-part="engine" data-at="${x} ${y}"><rect class="touch" x="${x-12}" y="${y-10}" width="24" height="20"/><path class="shaft" d="M${x+3} ${y}l14-6"/><path class="ink" d="M${x} ${y}c-5-3-4-9 0-9s5 6 0 9c5 3 4 9 0 9s-5-6 0-9z"/></g>`;
  const boom=(d,at)=>`<g data-part="trim" data-at="${at}"><path class="wide" d="${d}"/><path class="line" d="${d}"/></g>`;
  const sail=(full,x,y,at,more='')=>`<path class="full" d="${full}"/><g data-part="reef" data-at="${at}"><path class="sail" style="transform-origin:${x}px ${y}px" d="${full}"/>${more}</g>`;
  global.TackFeltBoats={
    sea:'<path class="sea" d="M0 108h176v42H0z"/><path class="wave" d="M0 108h176"/>',
    laser:{left:['trim','crew','foils'],right:['reef','harbour','details'],draw:
      '<path class="mast" d="M116 97V8"/>'+sail('M114 10V82L40 86C66 64 94 36 114 10Z',114,84,'104 48')+
      '<path class="hull" d="M30 98 146 93C140 104 130 110 114 111H44C36 110 32 105 30 98Z"/>'+
      boom('M115 85 40 89M106 96 94 87M48 98V89','78 87')+crew(62,97)+
      '<g data-part="foils" data-at="92 126"><rect class="touch" x="78" y="108" width="28" height="36"/><path class="ink move" d="M84 111h14l-3 30h-9z"/></g><path class="hull" d="M23 99h7l2 31h-6z"/>'+anchor(149,94)},
    dinghy:{left:['trim','crew','engine'],right:['reef','harbour','details'],draw:
      '<path class="mast" d="M100 92V5"/><path class="mast" d="M150 89h18"/>'+sail('M98 7V80L32 83C58 60 82 34 98 7Z',98,82,'86 48')+'<path class="jib" d="M103 14 150 87 106 82Z"/>'+
      '<path class="hull" d="M22 95 154 88C146 101 136 109 120 110H40C30 109 25 103 22 95Z"/><path class="hull" d="M84 110h13l-2 26h7c3 0 3 6 0 6H80c-4 0-4-6 0-6h6z"/><path class="hull" d="M30 107h9l-1 22h-6z"/>'+
      boom('M99 83H32M88 93 76 84M42 94V84','66 84')+crew(56,94)+prop(56,116)+anchor(153,90)},
    yacht:{left:['trim','crew','engine'],right:['reef','harbour','details'],draw:
      '<path class="mast" d="M94 88V4"/>'+sail('M92 6V74L34 77C58 56 78 32 92 6Z',92,76,'80 46')+'<path class="jib" d="M97 10 150 84 100 77Z"/>'+
      '<path class="hull" d="M62 91l7-9h34l9 7"/><path class="hull" d="M20 94 158 87C150 101 138 110 122 111H38C28 110 23 103 20 94Z"/><path class="hull" d="M82 111h16l-3 24h9c3 0 3 6 0 6H78c-4 0-4-6 0-6h7z"/><path class="hull" d="M30 109h10l-1 24h-7z"/>'+
      boom('M93 77H33M82 82 74 78M44 93V78','64 77')+crew(50,93)+prop(58,118)+anchor(157,89)},
    ac75:{left:['trim','crew'],right:['reef','harbour','details'],draw:
      '<path class="mast" d="M92 78V4"/>'+sail('M90 6V72L36 74C60 54 78 30 90 6Z',90,74,'78 46')+'<path class="jib" d="M95 10 150 80 98 74Z"/>'+
      '<path class="hull" d="M16 82 164 78C154 88 140 94 122 94H30C22 92 18 88 16 82Z"/><path class="hull" d="M88 92 76 122h-14c-3 0-3 5 0 5h34c3 0 3-5 0-5H82l13-30z"/><path class="hull" d="M26 92h8l-1 30h9v5H20v-5h7z"/>'+
      boom('M91 75H36M80 82 70 75M44 82V75','62 75')+crew(56,82)+anchor(160,80)},
    ac72:{left:['trim','crew'],right:['reef','harbour','details'],draw:
      '<path class="mast" d="M92 82V4"/>'+sail('M96 6C102 28 102 54 98 76L48 78C52 50 70 24 96 6Z',92,78,'78 46')+'<path class="jib" d="M106 18 152 82 107 76Z"/>'+
      '<path class="hull" d="M14 88C54 83 120 83 166 84 152 96 128 99 100 99H34C24 97 18 93 14 88Z"/><path class="hull" d="M92 98l-3 26H74v5h22l5-31z"/><path class="hull" d="M24 97h7l-1 27h8v5H18v-5h6z"/>'+
      boom('M94 79H48M52 86V79','62 79')+crew(60,87)+anchor(161,85)},
    ferry:{left:['horn','ramp','moor','stand','details'],right:['lights','searchlight','harbour','bowE','bowQ'],draw:
      '<path class="mast" d="M106 40V14"/><path class="hull" d="M44 78V60h42v18M86 78V40h34l8 17v21z"/><path class="hull" d="M92 46h23l5 11H92z"/><path class="hull" d="M24 78H154L166 72C163 92 154 106 138 112H34C27 102 24 92 24 78Z"/><path class="hull" d="M30 112h7v14h-7z"/>'+
      '<g data-part="ramp" data-at="14 90"><rect class="touch" x="0" y="76" width="24" height="26"/><path class="line lift" style="transform-origin:25px 82px" d="M25 82 5 97"/></g>'+
      '<g data-part="moor" data-at="20 101"><rect class="touch" x="4" y="100" width="24" height="12"/><path class="line" d="M29 94C20 104 12 104 3 100"/></g>'+
      '<g data-part="stand" data-at="48 121"><rect class="touch" x="38" y="112" width="24" height="20"/><path class="ink" d="M48 121c-5-3-4-9 0-9s5 6 0 9c5 3 4 9 0 9s-5-6 0-9z"/></g>'+
      '<g data-part="horn" data-at="93 35"><rect class="touch" x="82" y="26" width="20" height="14"/><path class="ink" d="M88 33h5l6-4v12l-6-4h-5z"/></g>'+
      '<g data-part="lights" data-at="106 13"><rect class="touch" x="96" y="4" width="20" height="20"/><circle class="ink" cx="106" cy="12" r="4.5"/></g>'+
      '<g data-part="searchlight" data-at="121 35"><rect class="touch" x="112" y="26" width="40" height="14"/><path class="beam" d="M124 34 160 22V46Z"/><path class="ink" d="M115 31h8v7h-8z"/></g>'+
      '<g data-part="bowE" data-at="141 97"><rect class="touch" x="135" y="86" width="16" height="22"/><path class="ink" d="M136 91v12a6 6 0 0 0 0-12z"/></g>'+
      '<g data-part="bowQ" data-at="129 97"><rect class="touch" x="119" y="86" width="16" height="22"/><path class="ink" d="M134 91v12a6 6 0 0 1 0-12z"/></g>'+anchor(162,78)}
  };
})(globalThis);
