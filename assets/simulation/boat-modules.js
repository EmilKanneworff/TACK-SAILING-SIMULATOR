/* The simulation files the boats bring with them, loaded before boats.js.
 * node.js and live-worker.js both read this list; index.html still has a
 * script tag for each, and tests/boat-register.test.js checks that it does. */
(function(names){
 if(typeof module!=='undefined'&&module.exports)module.exports=names;
 else globalThis.TackBoatModules=names;
})(['boat-cards','wakes','rotor-wash','powerboat-lines','minijet','speedboat','sportsfisker','racerkat','wakeboard','optimist','skiff','longship','folkboat','hobie16','tolvmeter']);
