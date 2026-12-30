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
hold('ArchipelagoRelief',undefined);
// A build's precomputed depth and land grids are South Funen's.
hold('TackRequireArchipelagoFields',false);
hold('TackArchipelagoFields',undefined);
});
