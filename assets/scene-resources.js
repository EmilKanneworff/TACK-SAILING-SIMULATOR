/* Shared geometry and textures. The embedded sources also load from file://. */
(function (global) {
  'use strict';

  let resources;
  let crew;
  const sailWeaves=new Map();
  const share = asset => { asset.userData.sharedGraphics = true; return asset; };

  function textures(T){
    if(resources)return resources;
    const maps={},loaded={},pending=[];
    const sources={...global.FRI_VIND_SURFACES,daylight:global.FRI_VIND_SKY_PHOTO};
    const colors={sand:'#ad976b',grass:'#69794d',earth:'#8c794d',stone:'#77766c',teak:'#a48a63',
      fabricNormal:'#8080ff',daylight:'#a6cddd',overcast:'#b7c3cb'};
    const loader=new T.ImageLoader();
    for(const [name,color] of Object.entries(colors)){
      const map=maps[name]=share(new T.Texture());
      map.colorSpace=name==='fabricNormal'?T.NoColorSpace:T.SRGBColorSpace;
      map.wrapS=T.RepeatWrapping;
      if(name==='daylight'||name==='overcast')map.mapping=T.EquirectangularReflectionMapping;
      else{map.wrapT=T.RepeatWrapping;map.anisotropy=4;}
      // Upload either the decoded image or its fallback, with one size per WebGL texture.
      const setImage=image=>{
        map.image=image;map.needsUpdate=true;
        if(name==='fabricNormal')for(const weave of sailWeaves.values())weave.needsUpdate=true;
      };
      const useFallback=()=>{
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
        const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
        setImage(canvas);
      };
      if(!sources[name]){useFallback();continue;}
      pending.push(new Promise(resolve=>loader.load(sources[name],image=>{
        setImage(image);loaded[name]=true;
        resolve();
      },undefined,()=>{
        useFallback();
        console.warn(`TACK bruger reservegrafik til ${name}.`);
        resolve();
      })));
    }
    resources={maps,reach:{value:260},ready:Promise.all(pending).then(()=>loaded)};
    return resources;
  }

  function geometryFromGlb(T){
    // The local GLB contains only tightly packed float positions and u16
    // indices. Its deliberate subset needs no remote loader or decoder.
    const bytes=Uint8Array.from(global.atob(global.FRI_VIND_HUMAN_GLB),letter=>letter.charCodeAt(0));
    const header=new DataView(bytes.buffer),jsonLength=header.getUint32(12,true),binaryOffset=28+jsonLength;
    if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||header.getUint32(8,true)!==bytes.length)throw Error('Besætningens GLB er ugyldig.');
    const gltf=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+jsonLength)));
    const get=(id,type,component,count)=>{
      const accessor=gltf.accessors[id],view=gltf.bufferViews[accessor.bufferView];
      if(accessor.componentType!==component)throw Error('Uventet attributtype i besætningens GLB.');
      return new type(bytes.buffer,binaryOffset+(view.byteOffset||0)+(accessor.byteOffset||0),accessor.count*count);
    };
    return Object.fromEntries(gltf.meshes.map(mesh=>{
      const [primitive]=mesh.primitives;
      const geometry=new T.BufferGeometry();
      const position=get(primitive.attributes.POSITION,Float32Array,5126,3);
      geometry.setAttribute('position',new T.BufferAttribute(position,3));
      geometry.setIndex(new T.BufferAttribute(get(primitive.indices,Uint16Array,5123,1),1));
      if(mesh.name.startsWith('head')){
        const colors=[];
        for(let i=0;i<position.length;i+=3){
          const [x,y,z]=[position[i],position[i+1],position[i+2]];
          const front=z>.066;
          const lip=front?Math.exp(-((y+.036)**2/.000045+x*x/.0011))*.21:0;
          const brow=front?Math.exp(-((y-.025)**2/.00010+(Math.abs(x)-.033)**2/.00024))*.20:0;
          const chin=Math.max(0,-y-.07)*1.8;
          // Short hair behind and above the ears, a few millimetres proud.
          const rise=Math.max(0,Math.min(1,(y+.050+Math.max(0,z)*1.5)/.02)),ear=Math.abs(x)>.079&&y>-.05&&y<.035;
          const hair=ear?0:rise*Math.max(0,Math.min(1,(.052+.4*Math.max(0,y)-z)/.02)),grow=1+.045*hair;
          position[i]*=grow;position[i+2]=.02+(z-.02)*grow;
          const mix=(value,dark)=>value+(dark-value)*hair;
          colors.push(mix(1-brow-chin,.20),mix(1-lip-brow-chin,.17),mix(1-lip*.96-brow-chin,.15));
        }
        geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      }
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      return [mesh.name,share(geometry)];
    }));
  }

  function profile(T,rings,point){
    const vertices=[],colors=[],indices=[],uv=[],sides=20;
    for(let row=0;row<rings.length;row++)for(let side=0;side<=sides;side++){
      const angle=side/sides*Math.PI*2;
      const {position,shade}=point(rings[row],angle);
      vertices.push(...position);colors.push(...shade);uv.push(side/sides,row/(rings.length-1));
      if(row&&side){const a=(row-1)*(sides+1)+side-1,b=a+sides+1;indices.push(a,b,a+1,a+1,b,b+1);}
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return share(geometry);
  }

  function crewGeometry(T){
    if(crew)return crew;
    crew=geometryFromGlb(T);
    crew.vest=profile(T,[[-.49,.08,.058],[-.43,.145,.087],[-.26,.167,.103],[-.12,.168,.111],[.07,.184,.129],
      [.22,.198,.12],[.34,.180,.108],[.44,.128,.090],[.51,.070,.060]],([y,width,depth],a)=>{
      const x=width*Math.cos(a),z=depth*Math.sin(a),front=Math.max(0,Math.sin(a));
      const pad=front*Math.min(1,Math.abs(x)*24)*.030*Math.max(0,1-Math.abs(y-.06)*1.8);
      const hem=y<-.30?.34:1,fold=1-.09*Math.pow(Math.sin(y*30+x*11),4);
      const shade=hem*fold*(.83+.17*front);
      return {position:[x,y,z+pad],shade:[shade,shade,shade]};
    });
    crew.boot=profile(T,[[-.097,.002,.019],[-.082,.036,.043],[-.035,.047,.054],[.026,.041,.060],[.087,.032,.053],[.113,.020,.032],[.125,.001,.003]],
      ([x,rise,width],a)=>{
        const y=.006+rise*Math.cos(a),z=-width*Math.sin(a),s=y<-.019?.35:.76+.15*Math.cos(a);
        return {position:[x,Math.max(-.038,y),z],shade:[s,s,s]};
      });
    return crew;
  }

  function photographGround(T,maps,shader){
    shader.uniforms.siteReach=textures(T).reach;
    for(const key of ['sand','grass','earth','stone'])shader.uniforms['site_'+key]={value:maps[key]};
    shader.vertexShader='varying vec3 sitePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n sitePosition=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=`varying vec3 sitePosition;
      uniform float siteReach;
      uniform sampler2D site_sand,site_grass,site_earth,site_stone;
      ${shader.fragmentShader}`.replace('#include <color_fragment>',`
      #include <color_fragment>
      float siteDistance=distance(cameraPosition,sitePosition);
      if(siteDistance<siteReach){
        vec2 site=sitePosition.xz;
        float macro=sin(site.x*.088+sin(site.y*.071))*cos(site.y*.064-site.x*.027);
        float coast=smoothstep(.17,2.55,sitePosition.y+macro*.61);
        vec3 rockNormal=normalize(cross(dFdx(sitePosition),dFdy(sitePosition)));
        float rocks=smoothstep(.16,.61,1.-abs(rockNormal.y))*smoothstep(.25,1.6,sitePosition.y);
        float wet=1.-smoothstep(.07,.52,sitePosition.y);
        vec3 sand=texture2D(site_sand,site/5.5).rgb*mix(1.,.63,wet);
        vec3 grass=texture2D(site_grass,site/9.3).rgb;
        vec3 soil=texture2D(site_earth,site/7.6).rgb;
        vec3 stone=texture2D(site_stone,site/5.2).rgb;
        vec3 photographic=mix(sand,mix(grass,soil,smoothstep(.18,.83,macro)*.48),coast);
        photographic=mix(photographic,stone,.78*rocks);
        float grain=1.-smoothstep(24.,min(siteReach,900.),siteDistance);
        #ifdef USE_COLOR_ALPHA
          // The photographs lend the crops their grain and leave them their colour.
          photographic=mix(photographic,crops*(.58+2.1*dot(mix(grass,soil,.3),vec3(.333))),grown*(1.-rocks*.8));
          if(siteReach>1000.)grain=max(grain,grown*(1.-.55*smoothstep(500.,siteReach,siteDistance)));
        #endif
        // Blend after vertex colours, so the two albedos don't multiply
        // and darken the near coast. Fade back to the distant palette.
        diffuseColor.rgb=mix(diffuseColor.rgb,photographic*1.12,mix(.66,.92,step(1000.,siteReach))*grain);
      }
    `);
  }

  function groundMaterial(T,maps,detailed=true,landscape){
    const options={vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetUnits:-1};
    const material=detailed
      ?new T.MeshStandardMaterial({...options,envMapIntensity:.20,roughness:.96})
      :new T.MeshLambertMaterial(options);
    material.onBeforeCompile=shader=>{
      // The islands are compressed horizontally. Give successive ridges
      // a little aerial perspective even before the weather fog takes over.
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        #if defined(USE_FOG) && defined(FOG_EXP2)
          float airLight=min(.30, vFogDepth*min(.00024,1.35*fogDensity));
          outgoingLight=mix(outgoingLight,fogColor*.58,airLight);
        #endif
        #include <opaque_fragment>
      `);
      if(detailed)photographGround(T,maps,shader);
      // The painted map: which field, meadow or wood lies here.
      if(landscape){
        shader.uniforms.landPaint=landscape.paint;shader.uniforms.landFrame=landscape.frame;
        shader.vertexShader='varying vec2 landAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n landAt=(modelMatrix*vec4(position,1.)).xz;');
        shader.fragmentShader='varying vec2 landAt;uniform sampler2D landPaint;uniform vec4 landFrame;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          #ifdef USE_COLOR_ALPHA
            float grown=vColor.a;
            vec3 crops=texture2D(landPaint,vec2(landAt.x-landFrame.x,-landAt.y-landFrame.y)*landFrame.zw).rgb;
            diffuseColor.rgb=mix(diffuseColor.rgb,crops,grown);
          #endif`);
      }
    };
    return material;
  }

  function sailWeave(T,width,height){
    const across=Math.max(1,Math.round(width*2.7)),along=Math.max(1,Math.round(height*2.7));
    const key=across+'x'+along;
    if(!sailWeaves.has(key)){
      const weave=share(textures(T).maps.fabricNormal.clone());
      weave.repeat.set(across,along);
      sailWeaves.set(key,weave);
    }
    return sailWeaves.get(key);
  }

  function timberBox(T,length,height,width){
    const geometry=new T.BoxGeometry(length,height,width),{position,normal,uv}=geometry.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const end=Math.abs(normal.getX(i))>.5,top=Math.abs(normal.getY(i))>.5;
      uv.setXY(i,(end?z:x)/2.4,(top?z:y)/.85);
    }
    return geometry;
  }

  // Lumps of light and shade the size of a tuft of leaves, for the shaders of trees and woods.
  const leafNoise=`
    float leafHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
    float leafNoise(vec3 p){vec3 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
      return mix(mix(mix(leafHash(i),leafHash(i+vec3(1.,0.,0.)),f.x),mix(leafHash(i+vec3(0.,1.,0.)),leafHash(i+vec3(1.,1.,0.)),f.x),f.y),
        mix(mix(leafHash(i+vec3(0.,0.,1.)),leafHash(i+vec3(1.,0.,1.)),f.x),mix(leafHash(i+vec3(0.,1.,1.)),leafHash(i+1.),f.x),f.y),f.z);}
  `;
  // The crown of a broad-leaved tree: a dozen round boughs grown together, flat
  // underneath, with the light at the top and dusk between and below the boughs.
  function treeCrown(T,detail,seed=5){
    const chance=n=>{const v=Math.sin((n+seed)*127.1)*43758.5453;return v-Math.floor(v);};
    const boughs=[[0,.0,0,.60],[.05,.50,-.04,.46]];
    for(const [count,high,out,round] of [[5,.16,.54,.42],[5,-.30,.60,.38]])for(let i=0;i<count;i++){
      const a=(i+high+.7*chance(i*3+high*9))/count*Math.PI*2;
      boughs.push([out*Math.cos(a),high+.22*chance(i*7+high*5)-.1,out*Math.sin(a),round*(.82+.36*chance(i*5+out*11))]);
    }
    const reach=d=>{let far=.5;
      for(const [x,y,z,r] of boughs){const b=d.x*x+d.y*y+d.z*z,inside=r*r-x*x-y*y-z*z+b*b;if(inside>0)far=Math.max(far,b+Math.sqrt(inside));}
      return far;};
    const surface=d=>{const r=reach(d);return new T.Vector3(d.x*r*1.06,Math.max(-.64,d.y*r),d.z*r*1.06);};
    const crown=new T.IcosahedronGeometry(1,detail),at=crown.attributes.position,shade=new Float32Array(at.count*3),normal=new Float32Array(at.count*3);
    const d=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3();
    for(let i=0;i<at.count;i++){
      d.fromBufferAttribute(at,i).normalize();
      const p=surface(d),r=reach(d);at.setXYZ(i,p.x,p.y,p.z);
      // The slope of the boughs themselves, so the few faces do not show.
      side.set(-d.z,0,d.x);if(side.lengthSq()<1e-6)side.set(1,0,0);side.normalize();up.crossVectors(d,side);
      const a=surface(side.clone().multiplyScalar(.12).add(d).normalize()).sub(p),b=surface(up.clone().multiplyScalar(.12).add(d).normalize()).sub(p);
      const n=a.cross(b);if(n.dot(d)<0)n.negate();n.normalize().addScaledVector(d,.5).normalize().toArray(normal,i*3);
      const light=(.42+.62*Math.min(1,Math.max(0,(p.y+.75)/1.5)))*(.70+.42*Math.min(1,Math.max(0,(r-.62)/.34)));
      shade.fill(Math.min(1.15,light),i*3,i*3+3);
    }
    crown.setAttribute('color',new T.BufferAttribute(shade,3));crown.setAttribute('normal',new T.BufferAttribute(normal,3));
    return crown;
  }

  // What computeVertexNormals of three.js gives, bit for bit, without a vector
  // object for each corner read. Sails, flaps and foil arms ask in every frame.
  function smoothNormals(geometry){
    const position=geometry.attributes.position,index=geometry.index;let normal=geometry.attributes.normal;
    if(!position||position.isInterleavedBufferAttribute||position.normalized||normal&&(normal.isInterleavedBufferAttribute||normal.normalized)){geometry.computeVertexNormals();return;}
    if(!normal){normal=new position.constructor(new Float32Array(position.count*3),3);geometry.setAttribute('normal',normal);}
    const p=position.array,n=normal.array,order=index?.array,corners=order?index.count:position.count;n.fill(0);
    for(let i=0;i<corners;i+=3){
      const a=(order?order[i]:i)*3,b=(order?order[i+1]:i+1)*3,c=(order?order[i+2]:i+2)*3;
      const x=p[b],y=p[b+1],z=p[b+2],ux=p[c]-x,uy=p[c+1]-y,uz=p[c+2]-z,vx=p[a]-x,vy=p[a+1]-y,vz=p[a+2]-z;
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
      n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
    }
    for(let i=0;i<n.length;i+=3){
      const x=n[i],y=n[i+1],z=n[i+2],k=1/(Math.sqrt(x*x+y*y+z*z)||1);n[i]=x*k;n[i+1]=y*k;n[i+2]=z*k;
    }
    normal.needsUpdate=true;
  }

  global.SailingGraphics={textures,crewGeometry,groundMaterial,sailWeave,timberBox,treeCrown,leafNoise,smoothNormals};
})(globalThis);
