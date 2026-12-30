/* Puts the chosen map's sea chart, depths, land cover and villages in place of
 * South Funen's. The scripts that set those later are held off, so that none of
 * them needs to know that there is more than one map. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const data=g.TackRegion?.data;
if(!data)return;
g.SeaChart=data.chart;
g.SeaDepthData=data.depth;
const hold=(name,value)=>Object.defineProperty(g,name,{configurable:true,get:()=>value,set(){}});
hold('IslandTowns',data.towns);
hold('TackLandCoverData',data.cover);
hold('OuterMapData',undefined);
// The map's own land heights, in half metres on a grid.
const R=data.relief,cells=atob(R.data);
hold('ArchipelagoRelief',{sample(x,y){
 const u=Math.max(0,Math.min(R.width-1.001,(x-R.minX)/R.step)),v=Math.max(0,Math.min(R.height-1.001,(y-R.minY)/R.step)),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*R.width+i;
 const low=cells.charCodeAt(k)*(1-a)+cells.charCodeAt(k+1)*a,high=cells.charCodeAt(k+R.width)*(1-a)+cells.charCodeAt(k+R.width+1)*a;
 return (low*(1-b)+high*b)*R.unit;
}});
// A build's precomputed depth and land grids are South Funen's.
hold('TackRequireArchipelagoFields',false);
hold('TackArchipelagoFields',undefined);
});
