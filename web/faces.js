import {retry} from './retry.js';
// Formes du crâne et du bas du visage, en coordonnées normalisées.
const profiles={
  f1:{jaw:.132,cheek:.070,nose:.205},
  f2:{jaw:.096,cheek:.085,nose:.188},
  f3:{jaw:.151,cheek:.056,nose:.222},
  m1:{jaw:.105,cheek:.046,nose:.228},
  m2:{jaw:.055,cheek:.031,nose:.253},
};

export function sculpt(T,id){
 const profile=profiles[id];
 const geo=new T.SphereGeometry(1,64,44);
 const vertices=geo.attributes.position,rest=vertices.clone(),v=new T.Vector3();
 const sq=x=>x*x;
 for(let i=0;i<vertices.count;i++){
  v.fromBufferAttribute(vertices,i);
  const {x,y,z}=v,front=Math.max(0,z);
  const bulge=(u,h,w,d)=>Math.exp(-sq((Math.abs(x)-u)/w)-sq((y-h)/d));
  // Base du menton, pommettes, arcades, paupières, ailes et arête du nez.
  const lower=Math.max(0,-y);
  v.x*=.947-profile.jaw*lower*lower+.05*bulge(.65,-.31,.55,.4);
  v.y+=.045*lower**4;
  if(id==='m2'){
   const beard=lower*lower;
   v.x*=1+.10*beard;
   v.y-=.07*beard;
  }
  v.z+=front*(
      .13*bulge(0,-.79,.37,.26)
     +.086*bulge(0,-.47,.43,.25)
     +profile.cheek*bulge(.44,-.15,.26,.18)
     -.083*bulge(.36,.014,.21,.14)
     +.046*bulge(.37,.18,.28,.105)
     +.091*bulge(0,-.066,.105,.27)
     +profile.nose*.55*bulge(0,-.285,.14,.099)
     +.097*bulge(.135,-.317,.085,.063)
     -.035*bulge(0,-.38,.116,.049)
     +.045*bulge(.072,-.48,.17,.058)
     +.06*bulge(0,-.61,.21,.055));
  vertices.setXYZ(i,v.x,v.y,v.z);
  rest.setXYZ(i,x,y,z);
 }
 geo.computeVertexNormals();geo.setAttribute('rest0',rest);
 return geo;
}

// Coordonnées du milieu des yeux, rayons et inclinaison de la ligne du regard
// dans le dessin de référence. Les UV sont fixes lorsque le personnage parle.
const anchors={
 f1:[289,210,122,144,-.115],m1:[773,177,123,162,.108],
 f2:[1293,225,119,139,.113],m2:[276,669,128,155,.088],
 f3:[770,723,126,146,.115],driver:[1300,669,121,154,.162],
};
let atlas;
export function loadPortraits(T,src=window.pack?.portraits||'sprites/portraits.png'){
 // Une seule texture, même après plusieurs essais : les visages déjà préparés la partagent.
 atlas=new T.Texture();atlas.anisotropy=4;
 return retry(()=>new T.ImageLoader().loadAsync(src)).then(image=>{atlas.image=image;atlas.needsUpdate=true});
}

export function fitFace(T,mat,id,expression=new T.Vector2(1,0)){
 const [x,y,w,h,a]=anchors[id];
 mat.expression=expression;
 mat.withExpression=value=>{
  const m=mat.clone();fitFace(T,m,id,value);return m;
 };
 const uniforms={
  braided:{value:id==='f1'?1:0},bearded:{value:id==='m2'?1:0},
  baseTone:{value:new T.Color({f1:0xbd5726,f2:0xc55d2b,f3:0xc65b25,m1:0xa44c24,m2:0xb25a2c,driver:0xb65b2d}[id])},
  portraitMap:{value:atlas},anchor:{value:new T.Vector4(x,y,w,h)},
  tilt:{value:new T.Vector2(Math.cos(a),Math.sin(a))},expression:{value:expression},
 };
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,uniforms);
  sh.vertexShader='attribute vec3 rest0; varying vec3 headPoint; uniform vec2 expression;\n'+sh.vertexShader.replace(
   '#include <begin_vertex>',`#include <begin_vertex>
    headPoint=rest0;
    // La mâchoire avance et descend sous la lèvre supérieure.
    float jaw=smoothstep(.46,.73,-rest0.y)*smoothstep(.1,.7,rest0.z);
    transformed.y-=jaw*.048*expression.y;
    transformed.z+=jaw*.025*expression.y;`);
  sh.fragmentShader='uniform float braided,bearded;uniform vec3 baseTone; uniform sampler2D portraitMap;uniform vec4 anchor;uniform vec2 tilt;uniform vec2 expression;varying vec3 headPoint;\n'+sh.fragmentShader.replace(
   '#include <color_fragment>',`#include <color_fragment>
    vec2 p=vec2(headPoint.x,-headPoint.y);
    vec2 local=p*anchor.zw;
    vec2 tc=anchor.xy+mat2(tilt.x,tilt.y,-tilt.y,tilt.x)*local;
    vec3 paint=texture2D(portraitMap,vec2(tc.x/1536.,1.-tc.y/1024.)).rgb;
    // Même pigment et même éclairage que le cou. Le portrait apporte ses
    // nuances autour des traits, puis se fond progressivement dans la peau.
    float side=abs(p.x)+.47*max(p.y-.20,0.);
    float mask=smoothstep(.27,.61,headPoint.z)*(1.-smoothstep(.45,.765,side));
    mask*=1.-smoothstep(.57,.70,abs(p.x))*smoothstep(.07,.26,p.y);
    mask*=1.-braided*(1.-smoothstep(-.63,-.38,p.x))*smoothstep(.025,.19,-p.y);
    mask*=1.-braided*smoothstep(.54,.68,p.x)*smoothstep(.01,.28,p.y);
    mask*=smoothstep(-.67,-.34,p.y)*(1.-smoothstep(.66,.86,p.y));
    // Garder l'encre, les blancs et les lèvres sans éclaircir une bande
    // de peau autour des yeux. La correction dépend du pigment échantillonné.
    vec3 tint=paint/baseTone;
    float contrast=max(1.-smoothstep(.21,.56,paint.r),smoothstep(.32,.70,paint.g));
    float mouth=(1.-smoothstep(.25,.50,abs(p.x)))*smoothstep(.40,.56,p.y);
    vec3 pigment=diffuseColor.rgb*mix(vec3(1.),tint,.68);
    paint=mix(pigment,paint*.88,max(contrast,mouth));
    // La paupière recouvre l'iris sans le déformer.
    float eye=(abs(p.x)-.415)/.293;
    float lash=.107-.077*eye*eye;
    float lid=mix(lash,-.185,expression.x);
    if(abs(eye)<1. && p.y<.14 && p.y>-.165 && expression.x<.99){
     float cover=smoothstep(-.16,-.11,p.y)*(1.-smoothstep(lid,lid+.025,p.y));
     paint=mix(paint,diffuseColor.rgb*1.11,cover);
     paint=mix(paint,vec3(.085,.033,.021),1.-smoothstep(.012,.023,abs(p.y-lid)));
    }
    vec3 skin=mix(diffuseColor.rgb,paint,mask);
    // Barbe taillée sur la courbe du menton, jusqu'aux favoris.
    float line=.748-.54*smoothstep(.32,.98,abs(p.x))+.03*cos(11.*p.x)+.63*(1.-smoothstep(.05,.5,headPoint.z));
    float beard=bearded*smoothstep(line-.025,line+.022,p.y)*smoothstep(-.16,.17,headPoint.z);
    diffuseColor.rgb=mix(skin,vec3(.091,.048,.032),beard);
    totalEmissiveRadiance=.45*diffuseColor.rgb;`);
 };
 mat.customProgramCacheKey=()=>'portrait-3d';
}

// Les nattes, perles et bordures suivent la tête. Une géométrie partagée par coiffure.
export function headwear(T,id,head){
 const female=id[0]==='f';
 // Calotte continue : les tempes remontent vers le front, la nuque est arrondie.
 if(!female||id==='f3'){
  const afro=id==='f3',cap=new T.SphereGeometry(1,64,24,0,Math.PI*2,0,3.1);
  const p=cap.attributes.position;
  for(let i=0;i<p.count;i++){
   const a=2*Math.PI*(i%65)/64,t=Math.floor(i/65)/24;
   const front=Math.sin(a),x=-Math.cos(a);
   const line=(afro?.48:.6)+.046*Math.sin(4*a+.5)-1.28*(1-T.MathUtils.smoothstep(front,-.65,.76));
   const angle=t*Math.acos(line);
   const edge=T.MathUtils.smoothstep(t,.69,1);
   const volume=afro?1.43+.037*Math.cos(12*a)*Math.sin(angle)**2-.45*edge:1.015;
   const rim=t===1?.96:1;
   p.setXYZ(i,x*Math.sin(angle)*volume*rim,
    Math.cos(angle)*(afro?1.24:1.055)*rim+(afro?.22*(1-edge):.035),
    front*Math.sin(angle)*(afro?volume:1.058)*rim-(afro?.23*(1-edge):.031));
  }
  cap.computeVertexNormals();
  if(afro){
   const puff=new T.Mesh(new T.SphereGeometry(1,44,30),new T.MeshLambertMaterial({color:0x301a11}));
   puff.scale.set(1.39,1.21,1.1);puff.position.set(0,.31,-.43);head.add(puff);
  }
  const hair=new T.Mesh(cap,new T.MeshLambertMaterial({color:afro?0x301a11:0x201210,side:T.DoubleSide}));
  hair.name='Cheveux';head.add(hair);
 }
 const pos=[],colors=[],indices=[],color=new T.Color();
 function add(geo,tint){
  const p=geo.attributes.position,off=pos.length/3;
  color.setHex(tint);
  for(let i=0;i<p.count;i++){
   pos.push(p.getX(i),p.getY(i),p.getZ(i));colors.push(color.r,color.g,color.b);
  }
  for(const i of geo.index.array)indices.push(off+i);
  geo.dispose();
 }
 const pearl=(p,r,c)=>add(new T.SphereGeometry(r,7,5).translate(p.x,p.y,p.z),c);
 const gold=0xffb52c,cream=0xffedac;
 for(const side of [-1,1]){
  const x=side*.92;
  add(new T.SphereGeometry(1,12,10).scale(.133,.212,.124).rotateZ(-side*.23).translate(x,-.175,.013),female?0xbb6533:0x924726);
  add(new T.SphereGeometry(1,10,8).scale(.072,.122,.045).translate(x+side*.027,-.17,.102),0x74351f);
  if(female){
   pearl(new T.Vector3(x,-.334,.104),.057,gold);
   const ring=new T.TorusGeometry(.148,.025,6,20);
   add(ring.scale(.78,1.17,1).rotateY(-side*.36).translate(x,-.529,.095),gold);
   if(id==='f3')pearl(new T.Vector3(x,-.62,.105),.092,gold);
  }
 }
 if(id==='f1'){
  add(new T.SphereGeometry(1,22,14).scale(1.015,1.08,.95).translate(0,.1,-.21),0x20131a);
  for(let k=0;k<19;k++){
   const t=k/18,a=1.03+4.51*t,s=Math.sin(a),c=Math.cos(a);
   const point=(r,y,offset=0)=>new T.Vector3(r*s+offset,y,r*c);
   const braid=new T.CatmullRomCurve3([
    new T.Vector3(.14,.85,.445),point(.69,.87,.045),point(1.02,.49),
    point(1.09,-.09),point(1.09,-.75,-.05),point(1.04,-1.38-.23*Math.sin(k*7),-.2)
   ]);
   const strand=new T.TubeGeometry(braid,24,.104,7,false);
   const v=strand.attributes.position,pt=new T.Vector3();
   for(let j=0;j<=24;j++){
    const center=braid.getPointAt(j/24);
    for(let u=0;u<=7;u++){
     const i=j*8+u;
     pt.fromBufferAttribute(v,i).sub(center).multiplyScalar((1+.105*Math.sin(1.795*u+2.8*j))*(1-.075*Math.max(j-20,0))).add(center);
     v.setXYZ(i,pt.x,pt.y,pt.z);
    }
   }
   add(strand,[0x29171b,0x1a1014,0x39201c][k%3]);
   pearl(braid.getPointAt(1),.074,0x281617);
   if(k%3!==1){
    const t=.55+(k*7%11)*.04;
    pearl(braid.getPointAt(t),.115,gold);
    pearl(braid.getPointAt(t+.038),.107,k%2?cream:0x14a79c);
   }
  }
 }else if(female){
  // Tissu croisé, deux pans et un fin galon de part et d'autre du front.
  const base=id==='f2'?0x087060:0xa11620;
  if(id==='f3'){
   add(new T.SphereGeometry(1,20,12).scale(.175,.091,.12).translate(0,.706,.80),base);
   pearl(new T.Vector3(0,.71,.91),.053,gold);
  }
  for(const side of [-1,1]){
   const curve=new T.CatmullRomCurve3([
    new T.Vector3(.09*side,.72,.72),new T.Vector3(-.56*side,.565,.705),
    new T.Vector3(-.91*side,.265,.405),new T.Vector3(-.974*side,.02,.04),
    new T.Vector3(-.88*side,-.10,-.45),new T.Vector3(0,.03,-.98)
   ]);
   add(new T.TubeGeometry(curve,20,.116,7,false),base);
   curve.points.forEach(p=>{p.y-=.063;p.z+=.067;p.x*=1.07});curve.updateArcLengths();
   add(new T.TubeGeometry(curve,20,.026,6,false),gold);
   for(let k=0;k<8;k++)pearl(curve.getPointAt(.04+k*.064),.043,k%2?gold:cream);
  }
 }
 const geo=new T.BufferGeometry();geo.setIndex(indices);
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
 const trim=new T.Mesh(geo,new T.MeshPhongMaterial({vertexColors:true,specular:0x3e2515,shininess:17}));
 trim.name='Coiffure';head.add(trim);
}
