/* The streets of Faaborg for the pickup: how high the ground lies, what it is
 * made of, where the land ends, and everything a car can drive into. The town
 * itself, its houses, streets and squares, is mapped in sea-chart.js. SI units.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const CELL=20,STEP=2,REACH=300;
/* What stands in the open, in the harbour's own measure from its middle. Poles,
 * trunks and people as x, y and radius. Things as x, y, bearing, half length and
 * half width: parked cars, benches, containers and boats laid up on the quay.
 * Recorded from the drawing by scripts/record-town.cjs. */
const STANDING={
 poles:[
 [-140.7,166.4,0.28],[-90,221,0.28],[-7.1,166,0.28],[2.2,205,0.28],[25.9,126,0.28],[49,140,0.28],[56,137,0.28],[60,131,0.28],[-104,196,0.28],[-103.22,213.58,0.28],[-205.66,202.93,0.28],[30.53,152.14,0.28],
 [109.79,278.92,0.28],[-237.18,178.99,0.28],[237.5,-61.52,0.28],[-145.67,202,0.28],[20.37,254.18,0.28],[71.04,123.63,0.28],[-148.71,227.7,0.28],[-97.4,241.24,0.28],[-166.45,222.02,0.28],[34.62,155.57,0.28],
 [66.67,122.09,0.28],[174.71,60,0.28],[275.64,-46.93,0.28],[165.64,66.09,0.28],[-231.83,180.03,0.28],[-196.92,112.58,0.28],[-150.65,227.42,0.28],[-213.88,119.36,0.28],[147.23,258.1,0.28],[70.48,128.02,0.28],
 [-103.98,226.13,0.28],[-162.39,235.83,0.28],[240.36,-30.5,0.28],[233.77,-47.49,0.28],[-158.87,225.75,0.28],[-203.62,26.59,0.28],[-185.99,222.63,0.28],[-119.05,188.48,0.28],[278.57,-4.89,0.28],[278.09,-4.36,0.28],
 [-134.19,174.14,0.28],[-139.49,165.76,0.28],[-233.16,178.27,0.28],[228.41,-55.95,0.28],[-163.84,193.05,0.28],[109.49,85.06,0.28],[131.21,261.57,0.28],[-118.47,189.79,0.28],[260.61,-49.51,0.28],[-228.47,192.93,0.28],
 [149.78,55.76,0.28],[66.79,129.44,0.28],[-137.71,238.43,0.28],[243.25,171,0.28],[97.5,43.33,0.28],[-228.14,189.5,0.28],[50.61,97.57,0.28],[-216.09,198.09,0.28],[-162.08,175.21,0.28],[-208.36,204.86,0.28],
 [144.42,74.54,0.28],[245.45,-56.53,0.28],[175.43,68.92,0.28],[67.77,123.3,0.28],[-146.45,152.86,0.28],[150.37,53.81,0.28],[179.66,47.86,0.28],[104.9,278.25,0.28],[-161.82,-28.88,0.12],[-137.31,-49.46,0.12],
 [-112.8,-70.03,0.12],[-104.98,-70.76,0.12],[-129.1,-49.72,0.12],[-153.22,-28.69,0.12],[-161.95,1.86,0.12],[-157.76,34.16,0.12],[-148.69,64.85,0.12],[-139.62,95.54,0.12],[-107.15,150.12,0.12],[-54.76,187.53,0.12],
 [-34.19,163.02,0.12],[-13.62,138.5,0.12],[6.94,113.98,0.12],[27.51,89.47,0.12],[29.73,61.74,0.12],[39.27,39.62,0.12],[87.88,2.37,0.12],[117.88,-5.28,0.12],[128.72,-16.71,0.12],[97.46,-9.86,0.12],[66.85,-0.75,0.12],
 [25.85,39.42,0.12],[6.19,41.23,0.12],[-25.42,49.05,0.12],[-43.57,16.2,0.12],[-12.66,7.94,0.12],[18.25,-0.33,0.12],[49.17,-8.6,0.12],[34.85,-33.18,0.12],[10.42,-53.85,0.12],[-14.01,-74.52,0.12],[-38.44,-95.19,0.12],
 [-69.82,-91.32,0.12],[-50.95,-99.46,0.12],[-44.99,-128.56,0.12],[-46.01,-154.08,0.12],[-23.4,-137.97,0.12],[0.91,-117.16,0.12],[25.22,-96.35,0.12],[49.53,-75.54,0.12],[73.84,-54.73,0.12],[102.44,-40.53,0.12],
 [111.23,-72.23,0.12],[122.9,-100.89,0.12],[120.83,-128.01,0.12],[96.49,-148.79,0.12],[85.57,-162.89,0.12],[94.55,-148.24,0.12],[111.33,-133.94,0.12],[137.7,-122.79,0.12],[174.2,-14.3,0.12],[192.78,-37.73,0.12],
 [203.82,-67.76,0.12],[1.7,101.3,0.28],[4.7,115.9,0.28],[5.3,115.1,0.28],[8.86,112.78,0.28],[-16.3,137.6,0.28],[-22.2,147.6,0.28],[-9.1,44.3,0.28],[-13.4,45.1,0.28],[-12.7,44.9,0.28],[12.6,47.5,0.28],[26.3,-5.2,0.28],
 [43.4,-24.4,0.28],[-7.06,30.86,0.28],[-39.5,22,0.12],[-17.5,18.5,0.12],[-86,206,0.12]
 ],
 things:[
 [-26,-97.5,1.22,4.25,1.36],[-21,-106,-0.7,5.5,1.76],[-16,-109.5,-0.66,5,1.6],[0,-73,0.7,3.75,1.2],[9,-65,0.73,4.25,1.36],[-202,26,0.17,4,1.28],[-203,32,0.14,3.8,1.22],[-202,38,0.21,4.5,1.44],[-4.9,42.3,-0.46,0.4,0.23],
 [-3.9,41.8,-0.4,0.4,0.23],[29.6,-5.4,-0.26,0.4,0.23],[30.6,-5.6,-0.3,0.4,0.23],[44.6,-22.9,0.72,0.4,0.23],[19.2,99.6,0.86,0.86,0.25],[-6.6,130.8,2.27,0.86,0.25],[-16.2,46.1,-0.46,0.86,0.25],
 [263.41,-22.59,4.53,2.14,0.9],[255.89,-21.2,4.53,2.14,0.9],[245.86,-19.35,4.53,2.14,0.9],[240.84,-18.42,4.53,2.14,0.9],[235.83,-17.49,4.53,2.14,0.9],[230.81,-16.57,7.67,2.14,0.9],[218.27,-14.25,4.53,2.14,0.9],
 [215.77,-13.79,4.53,2.14,0.9],[213.26,-13.32,7.67,2.14,0.9],[205.74,-11.93,4.53,2.14,0.9],[200.72,-11.01,7.67,2.14,0.9],[195.71,-10.08,4.53,2.14,0.9],[193.2,-9.62,7.67,2.14,0.9],[185.68,-8.23,7.67,2.14,0.9],
 [183.17,-7.76,4.53,2.14,0.9],[180.66,-7.3,7.67,2.14,0.9],[178.15,-6.84,4.53,2.14,0.9],[265.21,-12.86,7.67,2.14,0.9],[262.7,-12.39,4.53,2.14,0.9],[247.66,-9.61,4.53,2.14,0.9],[232.61,-6.83,4.53,2.14,0.9],
 [227.6,-5.91,7.67,2.14,0.9],[217.57,-4.05,4.53,2.14,0.9],[212.55,-3.13,4.53,2.14,0.9],[202.52,-1.27,4.53,2.14,0.9],[197.5,-0.35,4.53,2.14,0.9],[192.49,0.58,4.53,2.14,0.9],[187.47,1.51,4.53,2.14,0.9],
 [182.46,2.43,7.67,2.14,0.9],[266.14,-7.84,4.53,2.14,0.9],[261.12,-6.91,4.53,2.14,0.9],[251.09,-5.06,4.53,2.14,0.9],[246.07,-4.13,4.53,2.14,0.9],[241.06,-3.21,7.67,2.14,0.9],[236.04,-2.28,4.53,2.14,0.9],
 [221,0.5,4.53,2.14,0.9],[205.95,3.28,7.67,2.14,0.9],[198.43,4.67,4.53,2.14,0.9],[195.92,5.13,7.67,2.14,0.9],[193.42,5.6,4.53,2.14,0.9],[190.91,6.06,4.53,2.14,0.9],[188.4,6.52,4.53,2.14,0.9],[185.89,6.99,4.53,2.14,0.9],
 [270.44,1.43,4.53,2.14,0.9],[265.43,2.36,7.67,2.14,0.9],[255.4,4.21,4.53,2.14,0.9],[237.84,7.45,4.53,2.14,0.9],[235.34,7.92,7.67,2.14,0.9],[230.32,8.84,4.53,2.14,0.9],[225.31,9.77,4.53,2.14,0.9],
 [215.28,11.63,4.53,2.14,0.9],[210.26,12.55,7.67,2.14,0.9],[205.25,13.48,4.53,2.14,0.9],[202.74,13.94,4.53,2.14,0.9],[185.19,17.19,4.53,2.14,0.9],[268.86,6.91,4.53,2.14,0.9],[263.85,7.84,4.53,2.14,0.9],
 [253.82,9.69,4.53,2.14,0.9],[246.29,11.08,4.53,2.14,0.9],[238.77,12.47,4.53,2.14,0.9],[236.26,12.93,4.53,2.14,0.9],[228.74,14.32,4.53,2.14,0.9],[226.23,14.79,7.67,2.14,0.9],[223.72,15.25,4.53,2.14,0.9],
 [218.71,16.18,7.67,2.14,0.9],[211.19,17.57,4.53,2.14,0.9],[208.68,18.03,4.53,2.14,0.9],[206.17,18.49,4.53,2.14,0.9],[201.16,19.42,7.67,2.14,0.9],[198.65,19.88,4.53,2.14,0.9],[196.14,20.35,4.53,2.14,0.9],
 [113.5,13.62,6.05,2.14,0.9],[114.68,18.59,2.91,2.14,0.9],[115.86,23.55,2.91,2.14,0.9],[119.38,38.44,2.91,2.14,0.9],[103.28,13.42,2.91,2.14,0.9],[106.22,25.83,2.91,2.14,0.9],[106.81,28.31,2.91,2.14,0.9],
 [109.16,38.24,2.91,2.14,0.9],[97.73,12.12,2.91,2.14,0.9],[98.32,14.6,2.91,2.14,0.9],[99.5,19.56,6.05,2.14,0.9],[100.67,24.52,6.05,2.14,0.9],[102.43,31.97,6.05,2.14,0.9],[103.02,34.45,2.91,2.14,0.9],
 [103.61,36.93,2.91,2.14,0.9],[104.2,39.41,6.05,2.14,0.9],[-35.51,177.4,3.84,2.14,0.9],[-32.22,173.5,0.7,2.14,0.9],[-30.58,171.55,0.7,2.14,0.9],[-25.64,165.71,3.84,2.14,0.9],[-22.35,161.81,0.7,2.14,0.9],
 [-20.71,159.86,0.7,2.14,0.9],[-19.06,157.91,0.7,2.14,0.9],[-15.77,154.02,0.7,2.14,0.9],[-9.19,146.23,0.7,2.14,0.9],[-5.9,142.33,0.7,2.14,0.9],[0.68,134.54,0.7,2.14,0.9],[8.91,124.79,0.7,2.14,0.9],
 [10.55,122.85,3.84,2.14,0.9],[12.2,120.9,0.7,2.14,0.9],[18.78,113.1,3.84,2.14,0.9],[-202.25,197.37,0.94,2.14,0.9],[-198.13,194.36,0.94,2.14,0.9],[-194.01,191.35,0.94,2.14,0.9],[-181.67,182.31,0.94,2.14,0.9],
 [-171.38,174.78,4.08,2.14,0.9],[-210.15,190.89,0.94,2.14,0.9],[-208.09,189.38,4.08,2.14,0.9],[-206.03,187.88,0.94,2.14,0.9],[-197.8,181.85,4.08,2.14,0.9],[-193.69,178.84,0.94,2.14,0.9],[-191.63,177.33,0.94,2.14,0.9],
 [-189.57,175.83,4.08,2.14,0.9],[-185.45,172.82,0.94,2.14,0.9],[-183.4,171.31,0.94,2.14,0.9],[-173.11,163.78,0.94,2.14,0.9],[-213.16,186.77,4.08,2.14,0.9],[-211.1,185.26,0.94,2.14,0.9],[-202.87,179.24,0.94,2.14,0.9],
 [-194.64,173.22,4.08,2.14,0.9],[-190.52,170.21,0.94,2.14,0.9],[-186.41,167.2,0.94,2.14,0.9],[-182.29,164.18,4.08,2.14,0.9],[-178.18,161.17,4.08,2.14,0.9],[-214.89,175.77,0.94,2.14,0.9],[-206.66,169.75,0.94,2.14,0.9],
 [-202.54,166.73,4.08,2.14,0.9],[-198.43,163.72,0.94,2.14,0.9],[-194.31,160.71,0.94,2.14,0.9],[-190.2,157.7,4.08,2.14,0.9],[-186.08,154.69,4.08,2.14,0.9],[-184.02,153.18,4.08,2.14,0.9],[-222.02,174.67,4.08,2.14,0.9],
 [-205.56,162.62,0.94,2.14,0.9],[-203.5,161.11,0.94,2.14,0.9],[-130.27,253.87,0.95,2.14,0.9],[-128.19,252.39,0.95,2.14,0.9],[-121.97,247.94,0.95,2.14,0.9],[-117.82,244.98,0.95,2.14,0.9],[-113.67,242.02,0.95,2.14,0.9],
 [25.24,273.94,2.61,2.14,0.9],[11.54,270.16,2.61,2.14,0.9],[14.12,274.56,2.61,2.14,0.9],[8.43,274.95,5.75,2.14,0.9],[9.73,277.15,5.75,2.14,0.9],[12.31,281.54,5.75,2.14,0.9],[-0.1,279.97,2.61,2.14,0.9],
 [8.02,260.09,7.2,2.14,0.9],[3.98,263.21,4.05,2.14,0.9],[-0.05,266.33,7.2,2.14,0.9],[-4.08,269.45,4.05,2.14,0.9],[-8.11,272.58,7.2,2.14,0.9],[10.02,246.02,4.05,2.14,0.9],[8.01,247.58,4.05,2.14,0.9],
 [3.97,250.7,4.05,2.14,0.9],[1.96,252.26,7.2,2.14,0.9],[-8.13,260.07,7.2,2.14,0.9],[-12.16,263.19,7.2,2.14,0.9],[-14.17,264.75,7.2,2.14,0.9],[-16.19,266.31,4.05,2.14,0.9],[-18.21,267.87,4.05,2.14,0.9],
 [8.99,227.85,-0.24,2.14,0.9],[7.76,222.9,2.9,2.14,0.9],[6.52,217.95,-0.24,2.14,0.9],[19.5,43.9,-0.88,2.14,0.9],[13.62,39,-0.88,2.14,0.9],[110.63,-40.55,2.36,2.14,0.9],[137.62,-121,-0.88,2.14,0.9],
 [-90.64,228.17,-0.59,2.14,0.9],[-15.36,36.81,-0.45,2.14,0.9],[-17.75,32.19,-0.45,2.14,0.9],[-18.94,29.88,-0.45,2.14,0.9],[-20.13,27.57,-0.45,2.14,0.9],[-22.52,22.95,-0.45,2.14,0.9],[4.15,129.44,0.73,2.14,0.9],
 [5.84,127.46,0.73,2.14,0.9],[7.52,125.48,0.73,2.14,0.9],[9.21,123.5,0.73,2.14,0.9],[10.89,121.52,0.73,2.14,0.9],[12.58,119.54,0.73,2.14,0.9],[15.95,115.59,0.73,2.14,0.9],[17.64,113.61,0.73,2.14,0.9],
 [32.5,29.7,-0.8,2.14,0.9],[25.4,23.6,-0.8,2.14,0.9],[22.3,20,-0.8,2.14,0.9],[17.7,42.1,-0.84,2.14,0.9],[15.6,40.4,-0.84,2.14,0.9],[11.9,37.1,-0.84,2.14,0.9],[10,35.3,-0.84,2.14,0.9],[-7.2,31,0.4,0.85,0.35],
 [-11,25,0.4,0.85,0.35],[-2.6,17,0.4,0.85,0.35],[20,98,-0.8,0.85,0.35],[9,113,-0.8,0.85,0.35],[-9,132,-0.8,0.85,0.35],[-124,166,0.7,0.85,0.35],[-118,158,0.7,0.85,0.35],[35.3,93.4,0.5,1.7,0.75],[42.6,87,0.5,1.7,0.75],
 [25,-73.1,0.7,3,1.2],[30.8,-77.5,0.7,3,1.2],[16,-80,0.7,3,1.2],[-177,20,0.1,3,1.2],[-177,16.5,0.1,3,1.2],[27,100,0.4,0.35,0.38],[-2,121,0.4,0.35,0.38],[-20,40,0.4,0.35,0.38],[-136,104,0.4,0.35,0.38],
 [-131,172,0,1.7,1.1],[-120,160,0,1.7,1.1],[-15,44,-0.45,2,0.85]
 ]
};
// Kanalvej 17 stands closer to its real outline than the four boxes of the map.
const KANALVEJ=376425858,S=Math.SQRT1_2,WORKSHOP=[[12.8,25.35,-8.42,-4.45],[16.1,32.05,-4.45,3.2],[23.45,35.15,3,12.85],[23.45,33.55,12.8,14.45],[20.5,23.5,3.5,7.7]]
 .map(([a,b,c,d])=>{const u=(a+b)/2,v=(c+d)/2;return [64.7+(u+v)*S,-10.96+(v-u)*S,-Math.PI/4,(b-a)/2,(d-c)/2];});
// Kanalvej 12-16: the two timber houses with their stairs, the deck wall with
// the letter boxes, the hedge and what stands by the front door. u and v as in
// assets/kanalvej16.js, measured from the canal end of number 16.
const TIMBER=[376425860,376425861],WALK=[[0,16.7,-5.1,7.25,9.8],[0,16.15,-7.1,-5.1,4],[0,16.7,7.25,8.25,6],[4.65,5.75,8.25,11.4,3],[12.75,13.85,8.25,11.4,3],[1.5,3.8,9.4,14,2.4],[12.3,16.4,19.4,23.3,1],[0,10.6,16.4,28.8,9.8],[0,10.6,14.8,16.4,6],
 [15.05,15.45,8.3,16.8],[19.85,21.15,-6.9,11.1],[9.55,11.75,-8.35,-7.3]].map(([a,b,c,d,roof])=>{const u=(a+b)/2-8.35,v=(c+d)/2;return [[35.9-.722*u+.690*v,19.4-.692*u-.724*v,Math.atan2(-.692,-.722),(b-a)/2,(d-c)/2],roof||0];});
/* The way down to the water with a boat behind the car: from the upper town,
 * through the old streets, down the hill to the harbour and along Kanalvej to
 * the slipway. The corners are taken wide, as one does with a trailer. */
const WAY=[[134,254.6],[112,260.4],[103,263],[97.5,264.2],[94.4,262],[93,256.5],[91.4,249],[87.2,230],[80,200],[77.4,190],[78,183.5],[81.5,180.2],[87,179],[100,177],[109.2,174.7],[111.9,173.1],[113.5,170.4],[113.6,166.8],[111.5,159],[106,140],[93.5,92],[85,71],[81.6,63],[81.5,58.5],[84,55.6],[92,54.2],[101,53],[146,44.5],[152,43],[156,40],[156.9,30],[150.6,2],[149,-6],[146,-14],[140,-19],[126,-21.2],[113,-20.6],[104,-28],[84,-45]];
let town=null;
function survey(){
 const P=g.SeaChart?.ports.find(p=>p.id==='faaborg-havn');if(!P)return town={P:null};
 const W=g.SailingWorld,island=W.ISLANDS.find(i=>i.id==='fyn'),lands=W.ISLANDS.filter(i=>i.id==='fyn'||i.id==='faaborg-havnekvarter'),cells=new Map(),streets=new Map(),nodes=new Map();
 const file=(map,x,y,r,item)=>{for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((y-r)/CELL);j<=Math.floor((y+r)/CELL);j++){const k=i*4096+j;let list=map.get(k);if(!list)map.set(k,list=[]);list.push(item);}};
 // Boxes and poles are filed by the squares they touch, with room for the car.
 const box=([x,y,a,l,w],roof=0,house=false)=>file(cells,x,y,Math.hypot(l,w)+9,{x,y,c:Math.cos(a),s:Math.sin(a),l,w,r:Math.hypot(l,w),roof,house});
 // Houses know how high their ridge is, so that a camera can keep clear of them.
 // The eaves are in decimetres: added as metres they put an unseen roof up to
 // 140 m over the town.
 for(const [id,,,eaves,angle,...parts] of [...P.buildings,...P.town])if(id!==KANALVEJ&&!TIMBER.includes(id))for(let k=0;k<parts.length;k+=4)box([parts[k],parts[k+1],angle,parts[k+2]/2,parts[k+3]/2],eaves/10+.42*Math.min(parts[k+2],parts[k+3]),true);
 for(const q of WORKSHOP)box(q,5.4);for(const [q,high] of WALK)box(q,high);for(const q of STANDING.things)box(q);
 for(const [x,y,r] of STANDING.poles)file(cells,x,y,r+9,{x,y,r,pole:true});
 for(const [width,...p] of P.roads)for(let k=2;k<p.length;k+=2){
  const [a,b,u,v]=[p[k-2],p[k-1],p[k],p[k+1]],len=Math.hypot(u-a,v-b),n=Math.max(1,Math.ceil(len/12));
  for(let i=0;i<n;i++){const x=a+(u-a)*i/n,y=b+(v-b)*i/n,q=a+(u-a)*(i+1)/n,w=b+(v-b)*(i+1)/n;file(streets,(x+q)/2,(y+w)/2,Math.hypot(q-x,w-y)/2+width/2,{x,y,dx:q-x,dy:w-y,width});}
 }
 // Edges of the quays, where the ground is level to the last stone.
 // The harbour quarter is land of its own since the canal runs through.
 const quays=[];for(const land of W.ISLANDS.filter(i=>i.id==='fyn'||i.id==='faaborg-havnekvarter'))for(const [a,b] of land.quays||[])for(let i=a+1;i<=b;i++){const p=land.points[i-1],q=land.points[i],x=p.x-P.cx,y=p.y-P.cy;if(Math.hypot(x,y)<REACH+60)quays.push([x,y,q.x-p.x,q.y-p.y]);}
 let along=0;const way=WAY.map(([x,y],i)=>{if(i)along+=Math.hypot(x-WAY[i-1][0],y-WAY[i-1][1]);return {x:P.cx+x,y:P.cy+y,at:along};});
 return town={P,W,island,lands,cells,streets,nodes,quays,way,length:along};
}
const map=()=>town||survey();
const segment=(x,y,a,b,dx,dy)=>{const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(x-a-t*dx,y-b-t*dy);};
const at=(list,x,y)=>list.get(Math.floor(x/CELL)*4096+Math.floor(y/CELL));
const inside=(x,y)=>{const {P}=map();return !!P&&(x-P.cx)**2+(y-P.cy)**2<REACH*REACH;};
// The surveyed ground, measured every other metre and evened out between.
function node(i,j){
 const t=town,k=i*65536+j;let h=t.nodes.get(k);if(h!==undefined)return h;
 const x=i*STEP,y=j*STEP;h=t.W.shownHeight(x+t.P.cx,y+t.P.cy);
 if(h<t.P.deck&&t.quays.some(q=>segment(x,y,...q)<3))h=t.P.deck;
 // Kanalvej's bridge over the canal carries the road.
 const bridge=g.TackCanal?.road?.(x,y,t.P.deck);if(bridge!=null)h=Math.max(h,bridge);
 t.nodes.set(k,h);return h;
}
function height(x,y){
 const {P}=map();if(!P||!inside(x,y))return g.SailingSlipway.top;
 const u=(x-P.cx)/STEP,v=(y-P.cy)/STEP,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 return (node(i,j)*(1-a)+node(i+1,j)*a)*(1-b)+(node(i,j+1)*(1-a)+node(i+1,j+1)*a)*b;
}
// Asphalt, paving, gravel and yards, or grass.
function surface(x,y){
 const {P,streets,quays}=map();if(!P||!inside(x,y))return 'asphalt';
 const u=x-P.cx,v=y-P.cy;let path=false;
 for(const q of at(streets,u,v)||[])if(segment(u,v,q.x,q.y,q.dx,q.dy)<q.width/2){if(q.width>=4)return 'asphalt';path=true;}
 if(P.parking.some(p=>within(p,0,u,v)))return 'asphalt';
 const area=P.areas.find(p=>within(p,1,u,v));if(area&&area[0]===0)return path?'gravel':'grass';
 if(area)return 'paving';if(quays.some(q=>segment(u,v,...q)<26))return 'paving';
 return 'gravel';
}
function within(p,from,x,y){let is=false;for(let i=from,j=p.length-2;i<p.length;j=i,i+=2)if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])is=!is;return is;}
// How uneven it is under the wheels, and how well they hold. Asked for at every
// step, so the answer is kept for the square metre.
const ROUGH={asphalt:1,paving:1.5,gravel:2.4,grass:4.2},HOLD={asphalt:1,paving:1,gravel:.78,grass:.62};
const under=new Map();
function kind(x,y){const k=Math.floor(x)*65536+Math.floor(y);let s=under.get(k);if(!s){if(under.size>4000)under.clear();under.set(k,s=surface(Math.floor(x)+.5,Math.floor(y)+.5));}return s;}
const rough=(x,y)=>ROUGH[kind(x,y)],hold=(x,y)=>HOLD[kind(x,y)];
// Metres a point is out over the water, or out of the town: less than nothing on land.
function shore(x,y){
 const {P,W,lands}=map();if(!P)return 1;
 // On either side of the canal, or on Kanalvej's bridge over it.
 let off=Math.min(...lands.map(l=>W.islandSample(l,x,y).distance+.1));
 const R=g.TackCanal?.ROAD;if(R){const p=[x-P.cx,y-P.cy];if(Math.abs(R.along(p))<R.half)off=Math.min(off,Math.abs(R.across(p))-R.width);}
 return Math.max(off,Math.hypot(x-P.cx,y-P.cy)-REACH);
}
// How deep a box on the ground has gone into a wall, a car or a pole. Below zero
// it is the way left, which counts only up to a metre.
function hit(box,half=box.half){
 const {P,cells}=map();if(!P)return -1;
 const c=Math.cos(box.p.theta),s=Math.sin(box.p.theta),mid=(box.from+box.to)/2,l=(box.to-box.from)/2,x=box.p.x+mid*c-P.cx,y=box.p.y+mid*s-P.cy;let worst=-1;
 for(const q of at(cells,x,y)||[]){
  const dx=q.x-x,dy=q.y-y,u=dx*c+dy*s,v=dy*c-dx*s;
  if(q.pole){const ox=Math.abs(u)-l,oy=Math.abs(v)-half;worst=Math.max(worst,q.r-(ox>0&&oy>0?Math.hypot(ox,oy):Math.max(ox,oy)));continue;}
  if(u*u+v*v>(q.r+l+half+1)**2)continue;
  // Two boxes: the way that parts them soonest.
  const C=Math.abs(c*q.c+s*q.s),D=Math.abs(c*q.s-s*q.c),e=Math.abs(dx*q.c+dy*q.s),f=Math.abs(dy*q.c-dx*q.s);
  worst=Math.max(worst,Math.min(l+q.l*C+q.w*D-Math.abs(u),half+q.l*D+q.w*C-Math.abs(v),q.l+l*C+half*D-e,q.w+l*D+half*C-f));
 }
 return worst;
}
// The top of the house over a point, or nothing where there is none. With
// `yard` only what stands about the houses: flying reads the houses themselves
// as they are drawn (house-tops.js).
function roof(x,y,yard=false){
 const {P,cells}=map();if(!P)return -Infinity;const u=x-P.cx,v=y-P.cy;
 for(const q of at(cells,u,v)||[])if(q.roof&&!(yard&&q.house)&&Math.abs((u-q.x)*q.c+(v-q.y)*q.s)<q.l+.4&&Math.abs((v-q.y)*q.c-(u-q.x)*q.s)<q.w+.4)return height(q.x+P.cx,q.y+P.cy)+q.roof;
 return -Infinity;
}
// Where on the way down a point is: metres left, how far aside, and the next
// corner with its hand and its distance.
function guide(x,y){
 const {P,way,length}=map();if(!P)return null;let best=Infinity,done=0,leg=1;
 for(let i=1;i<way.length;i++){const a=way[i-1],b=way[i],dx=b.x-a.x,dy=b.y-a.y,t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy),0,1),d=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);if(d<best-1e-6){best=d;done=a.at+t*(b.at-a.at);leg=i;}}
 const bearing=i=>Math.atan2(way[i].y-way[i-1].y,way[i].x-way[i-1].x),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));let turn=null;
 for(let i=leg;i<way.length-1&&!turn;i++){
  // A corner may be drawn with several short pieces.
  if(way[i].at<done-1)continue;let sum=0,j=i;while(j<way.length-1&&way[j].at-way[i].at<18){sum+=wrap(bearing(j+1)-bearing(j));j++;}
  if(Math.abs(sum)>.6)turn={hand:sum>0?'left':'right',in:Math.max(0,way[i].at-done)};
 }
 // The way ends on the yard. From there it is a stone's throw to the ramp.
 const slip=g.SailingSlipway,end=way.at(-1);
 return {left:length-done,toRamp:length-done+Math.hypot(end.x-slip.x,end.y-slip.y),aside:best,done,turn};
}
// A point some metres further along the way.
function ahead(done){const {way}=map();let i=1;while(i<way.length-1&&way[i].at<done)i++;const a=way[i-1],b=way[i],t=clamp((done-a.at)/(b.at-a.at),0,1);return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,theta:Math.atan2(b.y-a.y,b.x-a.x)};}
g.SailingTown={STANDING,WAY,REACH,get port(){return map().P;},get length(){return map().length;},inside,height,surface,rough,hold,shore,hit,roof,guide,ahead,start(run=0){return ahead(run);}};
});
