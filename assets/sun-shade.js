/* What else stands between the sun and a place, on High and Ultra only.

   The near shadow map holds the player's boat. Here are the rest: a second,
   still map of the houses and trees ashore, drawn again only when the view has
   moved on or the sun has turned, and the shadows of passing clouds. A shadow
   is also sharp where the thing that throws it is near, and soft far from it.
   Nothing of this is compiled into the picture without shadows. */
(function(g){
'use strict';
const T=g.THREE;
// The sun is half a degree wide. A little more than that, so the softening shows.
const SPREAD=.012;
const REACH=210,AHEAD=90,STEP=45,HIGH=420;
const NOISE=`
  float tackHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float tackNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(tackHash(i),tackHash(i+vec2(1,0)),f.x),mix(tackHash(i+vec2(0,1)),tackHash(i+1.),f.x),f.y);}
  // x, y: how far the clouds have drifted. z: how much of the sky is clear of
  // them. w: how dark their shadow is.
  float tackCloud(vec2 p,vec4 cloud){
    if(cloud.w<=0.)return 1.;
    vec2 q=(p-cloud.xy)/230.;
    float n=.62*tackNoise(q)+.27*tackNoise(q*2.7+11.3)+.11*tackNoise(q*6.1+4.7);
    return 1.-cloud.w*smoothstep(cloud.z-.07,cloud.z+.09,n);
  }`;
// One set of numbers for every lit material. three.js hands an array of this
// kind on by reference, so writing into it reaches them all.
const cloud=new Float32Array([0,0,2,0]);
function install(){
  if(!T||T.ShaderChunk.tackSunShade)return;
  const chunks=T.ShaderChunk;chunks.tackSunShade=NOISE;
  for(const name of ['standard','physical','lambert','phong','toon'])T.ShaderLib[name].uniforms.tackCloudShade={value:cloud};
  chunks.lights_pars_begin+=`
    #ifdef USE_SHADOWMAP
      uniform vec4 tackCloudShade;
      ${NOISE}
    #endif`;
  const near='directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
  const start=chunks.lights_fragment_begin.indexOf(near),end=chunks.lights_fragment_begin.indexOf('\n',start);
  if(start<0)return;
  const line=chunks.lights_fragment_begin.slice(start,end);
  chunks.lights_fragment_begin=chunks.lights_fragment_begin.slice(0,start)+`#if UNROLLED_LOOP_INDEX == 0
		${line}
		{
			vec3 tackPlace = cameraPosition + geometryPosition * mat3( viewMatrix );
			float tackLit = tackCloud( tackPlace.xz, tackCloudShade );
			#if NUM_DIR_LIGHT_SHADOWS > 1
				vec3 far = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
				if ( all( greaterThan( far.xy, vec2( 0.002 ) ) ) && all( lessThan( far.xy, vec2( 0.998 ) ) ) && far.z <= 1.0 ) {
					far.z += directionalLightShadows[ 1 ].shadowBias;
					vec2 step = vec2( 1.2 ) / directionalLightShadows[ 1 ].shadowMapSize;
					tackLit *= 0.25 * (
						texture2DCompare( directionalShadowMap[ 1 ], far.xy + step * vec2( -0.9, -0.4 ), far.z ) +
						texture2DCompare( directionalShadowMap[ 1 ], far.xy + step * vec2( 0.4, -0.9 ), far.z ) +
						texture2DCompare( directionalShadowMap[ 1 ], far.xy + step * vec2( 0.9, 0.4 ), far.z ) +
						texture2DCompare( directionalShadowMap[ 1 ], far.xy + step * vec2( -0.4, 0.9 ), far.z ) );
				}
			#endif
			directLight.color *= tackLit;
		}
		#endif`+chunks.lights_fragment_begin.slice(end);
  // Sharp where the thing that shades is near, soft far from it. shadow.radius
  // says how far the edge spreads across the map for each unit of depth between.
  const soft='#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
  chunks.shadowmap_pars_fragment=chunks.shadowmap_pars_fragment.replace(soft,`#elif defined( SHADOWMAP_TYPE_PCF_SOFT ) && __VERSION__ >= 300
			float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
			vec2 texel = vec2( 1.0 ) / shadowMapSize;
			float search = clamp( 0.08 * shadowRadius, 2.0 * texel.x, 24.0 * texel.x ), blockers = 0.0, depth = 0.0;
			for ( int k = 0; k < 8; k ++ ) {
				float a = turn + float( k ) * 2.3999632, r = sqrt( ( float( k ) + 0.5 ) / 8.0 ) * search;
				float there = unpackRGBAToDepth( textureLod( shadowMap, shadowCoord.xy + r * vec2( cos( a ), sin( a ) ), 0.0 ) );
				if ( there < shadowCoord.z ) { depth += there; blockers += 1.0; }
			}
			float wide = blockers > 0.0 && shadowRadius < 1.0 ? clamp( ( shadowCoord.z - depth / blockers ) * shadowRadius, 1.1 * texel.x, 24.0 * texel.x ) : 1.5 * texel.x;
			shadow = 0.0;
			for ( int k = 0; k < 16; k ++ ) {
				float a = turn + float( k ) * 2.3999632, r = sqrt( ( float( k ) + 0.5 ) / 16.0 ) * wide;
				shadow += texture2DCompare( shadowMap, shadowCoord.xy + r * vec2( cos( a ), sin( a ) ), shadowCoord.z );
			}
			shadow /= 16.0;
		${soft}`);
}
install();

// three.js draws every shadow with one depth material, and works its program
// out anew each time it goes between a plain, a skinned and an instanced mesh:
// some thirty times in a picture. Give each kind its own, set as three.js would
// set its own. Cut-out leaves and the like keep the ones three.js makes them.
function ownDepth(){
  if(!T)return;
  const made={};
  for(const [Kind,name] of [[T.SkinnedMesh,()=>'skinned'],[T.InstancedMesh,mesh=>mesh.instanceColor?'tinted':'instanced']]){
    Object.defineProperty(Kind.prototype,'customDepthMaterial',{configurable:true,
      get(){
        const m=this.material;if(m.alphaTest>0&&(m.map||m.alphaMap))return undefined;
        return made[name(this)]||=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
      },
      set(value){Object.defineProperty(this,'customDepthMaterial',{value,writable:true,configurable:true,enumerable:true});}});
  }
}
ownDepth();

class SunShade{
  constructor(scene){
    this.scene=scene;this.on=false;this.drift=[0,0];this.last=null;this.centre=null;this.sun=new scene.T.Vector3();
    this.due=false;this.looked=-Infinity;this.count=-1;this.kept=[];
    this.far=new scene.T.DirectionalLight('#000000',0);this.far.name='Skygger i land';
    const shadow=this.far.shadow,camera=shadow.camera;
    // Nobody sees the picture the still map is drawn in. One plain material for
    // all of it, or each material would need a drawing program of its own.
    this.unseen=new scene.T.MeshBasicMaterial({colorWrite:false,depthWrite:false,fog:false});
    this.far.castShadow=true;shadow.autoUpdate=false;shadow.mapSize.set(2048,2048);shadow.bias=-.0006;shadow.normalBias=.3;
    camera.left=camera.bottom=-REACH;camera.right=camera.top=REACH;camera.near=1;camera.far=HIGH*2;
  }
  set(on){
    if(on===this.on)return;
    this.on=on;this.centre=null;this.count=-1;
    if(on)this.scene.scene.add(this.far,this.far.target);
    else{this.scene.scene.remove(this.far,this.far.target);this.far.shadow.map?.dispose();this.far.shadow.map=null;this.dispose();cloud[2]=2;cloud[3]=0;}
      }
  update(s,env,sunDirection){
    if(!this.on)return;
    const near=this.scene.sun.shadow,lens=near.camera;
    near.radius=SPREAD*(lens.far-lens.near)/(lens.right-lens.left);
    // The clouds sail with the wind aloft, a little faster than on the water.
    const dt=this.last===null?0:Math.max(0,Math.min(1,s.time-this.last)),from=(env.direction||0)*Math.PI/180,speed=(env.speed||0)*1.5+1;
    this.last=s.time;this.drift[0]-=Math.sin(from)*speed*dt;this.drift[1]+=Math.cos(from)*speed*dt;
    const cover=this.scene.atmosphere?.clouds??.2;
    cloud[0]=this.drift[0];cloud[1]=this.drift[1];
    cloud[2]=.82-.5*cover;
    // Under a closed sky there is no sun to take away.
    cloud[3]=.62*Math.min(1,cover*8)*(1-Math.max(0,Math.min(1,(cover-.6)/.3)));
    const camera=this.scene.camera,ahead=camera.getWorldDirection(this.sun);
    const x=camera.position.x+ahead.x*AHEAD,z=camera.position.z+ahead.z*AHEAD;
    const moved=!this.centre||Math.hypot(x-this.centre[0],z-this.centre[1])>STEP;
    const turned=!this.from||this.from.angleTo(sunDirection)>.03;
    if(moved||turned){
      this.centre=[x,z];this.from=sunDirection.clone();
      this.far.position.set(x,0,z).addScaledVector(sunDirection,HIGH);this.far.target.position.set(x,0,z);
      this.due=true;
    }
  }
  // Just before the picture is drawn: when the still map is due, only what is
  // fixed ashore may throw into it.
  before(){
    if(!this.on||!this.scene.coast)return;
    const now=performance.now();
    if(!this.due&&now-this.looked<1500)return;
    this.looked=now;
    const fixed=[];
    this.scene.coast.traverseVisible(o=>{if(o.isMesh&&!o.material.transparent&&!o.isSkinnedMesh&&!o.userData.noShade)fixed.push(o);});
    // Houses that have been built since the last drawing belong in it too.
    if(!this.due&&fixed.length===this.count)return;
    this.count=fixed.length;this.due=false;
    const throws=new Set(fixed);
    this.scene.scene.traverse(o=>{
      if(o.isMesh&&o.castShadow!==throws.has(o)){this.kept.push([o,o.castShadow]);o.castShadow=throws.has(o);}
    });
    // The leafy trees are cards. Their plain round crowns throw the shadow.
    for(const crowns of this.scene.ultra.plain)if(!crowns.count){crowns.count=crowns.userData.trees;this.kept.push([crowns,null]);}
    // The still map is drawn in a pass of its own, into a tiny picture that a
    // lens a few millimetres deep sees almost nothing of, and everything is put
    // back before the real picture. Drawn in the real picture, the boat's own
    // near map had to wait a picture, and the boat flickered once in a while
    // (the owner, 28 Dec).
    const {renderer,scene,camera}=this.scene,near=this.scene.sun.shadow,old=renderer.getRenderTarget(),wasNear=near.autoUpdate;
    this.tiny??=new T.WebGLRenderTarget(4,4);
    const blind=this.blind??=new T.PerspectiveCamera(1,1,.001,.002);
    blind.layers.mask=camera.layers.mask;blind.position.copy(camera.position);blind.quaternion.copy(camera.quaternion);blind.updateMatrixWorld();
    try{
      near.autoUpdate=false;near.needsUpdate=false;this.far.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true;
      renderer.setRenderTarget(this.tiny);scene.overrideMaterial=this.unseen;renderer.render(scene,blind);
    }finally{
      scene.overrideMaterial=null;
      renderer.setRenderTarget(old);near.autoUpdate=wasNear;
      for(const [o,was] of this.kept)if(was===null)o.count=0;else o.castShadow=was;
      this.kept.length=0;
    }
  }
  after(){}
  dispose(){this.tiny?.dispose();this.tiny=null;}
}
SunShade.shader=NOISE;SunShade.cloud=cloud;
g.SailingSunShade=SunShade;
})(globalThis);
