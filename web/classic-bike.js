// 125 de quartier. Repère de la moto en mètres, avant vers +Z.
// Les pièces fixes d'un même matériau forment un seul maillage par articulation.
export function classicBikes(T,gradientMap){
 const rubber=0x161821,leather=0x282431,steel=0x87949d,chrome=0xd3dfeb,red=0xd52116;
 const paint=0x15509a,ink=new T.MeshBasicMaterial({color:0x1e1514,side:T.BackSide});
 const enamel=color=>new T.MeshToonMaterial({gradientMap,color});
 const colors=[0xb52921,0x1b8068,0xe49811,0x5c4499].map(enamel);
 const metal=new T.MeshPhongMaterial({vertexColors:true,specular:0xffffff,shininess:24,emissive:0x171e27});
 const matte=new T.MeshToonMaterial({vertexColors:true,gradientMap});
 const lamps=new T.MeshBasicMaterial({vertexColors:true});
 const V=(...p)=>new T.Vector3(...p),pi=Math.PI;
 function build(simple){
  const root=new T.Group(),fork=new T.Group(),tail=new T.Group(),wheel=new T.Group();
  root.name='Moto classique 125';fork.name='motorcycle_steering';tail.name='Porte-bagages';
  fork.position.z=.27;root.add(fork,tail);
  const n=simple?6:20,m=simple?4:12;
  let batches=new Map();
  function piece(geometry,color,outline=false){
   const mat=color===paint?paint:color===chrome||color===steel?metal:
    [0xff3926,0xffaa18,0xfff3bf].includes(color)?lamps:matte;
   const g=geometry.index?geometry.toNonIndexed():geometry;
   const pos=g.attributes.position,normal=g.attributes.normal;
   function batch(key){
    if(!batches.has(key))batches.set(key,{p:[],n:[],c:[]});
    return batches.get(key);
   }
   const b=batch(mat),edge=outline?batch(ink):null,c=new T.Color(color);
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),u=normal.getX(i),v=normal.getY(i),w=normal.getZ(i);
    b.p.push(x,y,z);b.n.push(u,v,w);b.c.push(c.r,c.g,c.b);
    if(edge)edge.p.push(x+u*.009,y+v*.009,z+w*.009);
   }
  }
  function finish(group){
   for(const [key,b] of batches){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
    if(b.n.length)geo.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));
    if(b.c.length&&key!==paint)geo.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
    const mesh=new T.Mesh(geo,key===paint?enamel(paint):key);
    if(key===paint)mesh.name='Peinture';
    mesh.castShadow=key!==ink;group.add(mesh);
   }
   batches=new Map();
  }
  function oval(color,x,y,z,a,b,c,outline=false){
   piece(new T.SphereGeometry(1,n,m).scale(a,b,c).translate(x,y,z),color,outline);
  }
  function bar(color,r,a,b,outline=false){
   const start=V(...a),end=V(...b),dir=end.clone().sub(start);
   const center=start.lerp(end,.5),q=new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.clone().normalize());
   piece(new T.CylinderGeometry(r,r,dir.length(),simple?5:r<.02?6:12)
    .applyQuaternion(q).translate(center.x,center.y,center.z),color,outline);
  }
  function tube(color,r,points,steps=14){
   const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)));
   piece(new T.TubeGeometry(curve,simple?5:steps,r,simple?4:7,false),color);
  }
  function ring(color,r,width){
   const g=new T.TorusGeometry(r,width,simple?5:10,simple?16:36);
   g.rotateY(pi/2);
   piece(g,color);
  }
  // Les pneus et leurs rayons tournent ensemble. Les garde-boue restent fixes.
  ring(rubber,.305,.078);
  ring(chrome,.235,.022);
  bar(steel,.094,[-.106,0,0],[.106,0,0]);
  for(let i=0;i<(simple?8:24);i++){
   const a=i*2*pi/(simple?8:24);
   bar(chrome,.006,[i%2?.055:-.055,.07*Math.sin(a+.43),.07*Math.cos(a+.43)],
    [0,.23*Math.sin(a),.23*Math.cos(a)]);
  }
  finish(wheel);
  for(const [name,z] of [['front',.814],['rear',-.861]]){
   const pivot=new T.Group(),w=wheel.clone();
   pivot.position.set(0,.339,z);w.name='motorcycle_wheel_'+name;
   pivot.add(w);root.add(pivot);
   // Tôle cintrée autour de la roue.
   const g=new T.TorusGeometry(.405,.056,simple?5:10,simple?9:26,2.54);
   g.rotateZ(.29).rotateY(pi/2).scale(2.04,1,1);
   piece(g,paint,!simple);
   if(name==='front')for(const x of [-.136,.136]){
    bar(steel,.055,[x,0,0],[x,.31,-.124]);
    bar(chrome,.037,[x,.28,-.112],[x,.83,-.334]);
   }
   finish(pivot);
  }
  for(const side of [-1,1]){
   const x=side*.136;
   bar(steel,.04,[x,.34,-.86],[x,.46,.04]);
   bar(chrome,.042,[x,.34,-.86],[x,.86,-.66]);
   bar(steel,.065,[x,.68,-.736],[x,.88,-.66]);
   if(!simple){
    const coil=[];
    for(let j=0;j<=84;j++){
     const t=j/84;
     coil.push([x+.064*Math.cos(t*14*pi),.395+.31*t,-.84+.119*t+.064*Math.sin(t*14*pi)]);
    }
    tube(chrome,.014,coil,90);
   }
   bar(rubber,.035,[x,.86,-1.04],[x,.45,.05]);
   bar(rubber,.039,[x,.44,.05],[x,1.06,.43]);
   bar(steel,.035,[x,1.12,.499],[x,1.06,.405]);
   bar(rubber,.04,[x,.77,-.42],[x,1.06,.4]);
   if(!simple){
    tube(chrome,.029,[[x,.86,.31],[side*.4,.73,.27],[side*.42,.39,.23],[x,.31,.18]]);
    bar(chrome,.026,[x,.4,-.21],[x,.22,-.51]);
    bar(steel,.03,[x,.22,-.51],[side*.21,.22,-.51]);
   }
   bar(rubber,.035,[x,.61,-.106],[side*.345,.61,-.106]);
   bar(rubber,.027,[x,.69,-.62],[side*.32,.69,-.62]);
   if(!simple)tube(chrome,.024,[[x,.89,-.63],[side*.228,.98,-.55],[side*.228,.98,-.29],[x,.88,-.2]]);
  }
  // Carter, cylindre et ailettes bien détachées.
  oval(steel,0,.51,-.015,.205,.193,.255,true);
  bar(chrome,.131,[-.219,.5,-.06],[.219,.5,-.06]);
  bar(steel,.15,[0,.54,.13],[0,.84,.22]);
  if(!simple)for(let j=0;j<7;j++)oval(chrome,0,.62+j*.037,.155+j*.01,.195,.014,.168);
  oval(paint,0,.778,-.355,.188,.155,.302,true);
  tube(steel,.046,[[0,.76,.29],[.14,.6,.4],[.235,.32,.22],[.244,.302,-.48]]);
  bar(chrome,.084,[.244,.302,-.44],[.244,.408,-1.24],true);
  bar(rubber,.061,[.244,.408,-1.245],[.244,.414,-1.276]);
  // Réservoir en goutte, étroit côté selle, bombé contre la colonne.
  const tank=new T.SphereGeometry(1,n,m);
  const p=tank.attributes.position;
  for(let i=0;i<p.count;i++){
   const t=p.getZ(i);
   p.setXYZ(i,p.getX(i)*(.213+.077*t),1.045+.044*t+p.getY(i)*(.202+.048*t),.179+.353*t);
  }
  tank.computeVertexNormals();piece(tank,paint,true);
  oval(chrome,0,1.25,.272,.084,.021,.072);
  if(!simple)for(const side of [-1,1])for(const [j,c] of [0x0c994f,red,0xffce23].entries()){
   const points=[];
   for(let k=0;k<=12;k++){
    const t=-.81+k*.13,f=.22-j*.155;
    points.push([side*(.216+.077*t)*Math.sqrt(1-t*t-f*f),1.045+.044*t+f*(.202+.048*t),.179+.353*t]);
   }
   tube(c,.012,points);
  }
  finish(root);
  // Le guidon et les instruments pivotent ensemble autour du té.
  for(const side of [-1,1]){
   tube(chrome,.024,[[0,1.14,.19],[side*.15,1.19,.165],[side*.222,1.385,-.22],[side*.34,1.438,-.371]]);
   bar(rubber,.034,[side*.205,1.416,-.338],[side*.394,1.449,-.388]);
   bar(chrome,.019,[side*.213,1.416,-.338],[side*.391,1.42,-.302]);
   bar(chrome,.014,[side*.229,1.403,-.302],[side*.475,1.641,-.11]);
   oval(chrome,side*.486,1.674,-.11,.106,.103,.031,true);
   if(!simple)oval(0x91c9de,side*.486,1.674,-.128,.091,.09,.02);
   if(!simple){
    const x=side*.092;
    bar(chrome,.078,[x,1.22,.18],[x,1.32,.12]);
    bar(rubber,.065,[x,1.321,.119],[x,1.326,.116]);
    bar(0xff3926,.007,[x,1.33,.113],[x+.039,1.343,.104]);
   }
   bar(steel,.019,[side*.11,1,.29],[side*.268,1,.29]);
   oval(0xffaa18,side*.264,1,.29,.061,.054,.056,true);
  }
  oval(chrome,0,1.076,.32,.192,.192,.172,true);
  oval(0xfff3bf,0,1.076,.431,.162,.162,.073);
  finish(fork);
  // Selle plate à bourrelets arrondis. Une assise supplémentaire se
  // déploie sous la poignée quand la moto transporte plusieurs clients.
  function cushion(z,length){
   const g=new T.SphereGeometry(1,n,m),p=g.attributes.position;
   const round=t=>Math.sign(t)*Math.pow(Math.abs(t),.48);
   for(let i=0;i<p.count;i++)p.setXYZ(i,.191*round(p.getX(i)),.922+.08*round(p.getY(i)),z+length*.5*round(p.getZ(i)));
   g.computeVertexNormals();piece(g,leather,true);
  }
  cushion(-.645,1.11);finish(root);
  const extension=new T.Group();extension.name='Rallonge';root.add(extension);
  cushion(0,.54);
  for(const side of [-1,1]){
   bar(steel,.032,[side*.13,.81,.27],[side*.13,.81,-.27]);
   bar(steel,.024,[side*.13,.81,.12],[side*.23,.69,.26]);
   bar(rubber,.028,[side*.21,.69,.26],[side*.32,.69,.26]);
  }
  finish(extension);
  if(!simple){
   const second=extension.clone();second.name='Rallonge arrière';root.add(second);
  }
  tube(chrome,.026,[[-.177,.884,-.95],[-.22,1.064,-1.175],[0,1.085,-1.233],[.22,1.064,-1.175],[.177,.884,-.95]]);
  for(const side of [-1,1]){
   const x=side*.165;
   tube(chrome,.021,[[x,.85,-.96],[x,.944,-1.21],[x,.94,-1.49],[0,.94,-1.51]]);
   bar(chrome,.019,[0,.79,-1.24],[side*.304,.79,-1.24]);
   oval(0xffaa18,side*.29,.79,-1.265,.067,.06,.063,true);
  }
  for(let i=0;i<3;i++)bar(steel,.016,[-.168,.94,-1.26-i*.08],[.168,.94,-1.26-i*.08]);
  oval(paint,0,.821,-1.16,.195,.112,.167,true);
  oval(chrome,0,.804,-1.324,.137,.137,.062);
  oval(0xff3926,0,.804,-1.363,.111,.111,.065,true);
  oval(0xffdb72,0,.587,-1.308,.194,.102,.023,true);
  if(!simple)for(const side of [-1,1])oval(steel,side*.13,.603,-1.328,.011,.011,.008);
  finish(tail);
  return root;
 }
 const traffic=build(true);
 return (index=-1)=>{
  const moto=index<0?build(false):traffic.clone();
  if(index>=0)moto.traverse(o=>{if(o.name==='Peinture')o.material=colors[index%colors.length]});
  const tail=moto.getObjectByName('Porte-bagages'),pads=['Rallonge','Rallonge arrière'].map(n=>moto.getObjectByName(n));
  function seats(count){
   tail.position.z=-.51*Math.max(0,count-1);
   pads.forEach((p,i)=>{if(p){p.position.z=-1.425-i*.51;p.visible=count>i+1}});
  }
  seats(0);
  return {moto,seats,fork:moto.getObjectByName('motorcycle_steering'),
   wheels:['front','rear'].map(n=>moto.getObjectByName('motorcycle_wheel_'+n))};
 };
}

// Ajustement des quatre appuis sans déplacer le bassin ni incliner le buste.
// Le coude ou le genou est le sommet du triangle formé par les deux os.
export function fitToBike(T,person,frame,fork,seatZ){
 const bone=(name,s)=>person.getObjectByName(name+'_'+s);
 const A=new T.Vector3(),B=A.clone(),C=A.clone(),direction=A.clone(),goal=A.clone(),bend=A.clone();
 const rotation=new T.Quaternion(),parent=rotation.clone();
 function align(bone,from,to){
  rotation.setFromUnitVectors(from.normalize(),to.normalize());
  bone.parent.getWorldQuaternion(parent);
  rotation.multiply(parent).premultiply(parent.invert());
  bone.quaternion.premultiply(rotation);
 }
 function reach([upper,lower,end],pole){
  upper.getWorldPosition(A);lower.getWorldPosition(B);end.getWorldPosition(C);
  const a=A.distanceTo(B),b=B.distanceTo(C);
  direction.subVectors(goal,A);
  const d=Math.max(.001,Math.min(a+b,direction.length()));
  direction.normalize();
  const mid=(a*a+d*d-b*b)/(2*d);
  pole.addScaledVector(direction,-pole.dot(direction)).setLength(Math.sqrt(Math.max(0,a*a-mid*mid)));
  pole.addScaledVector(direction,mid);
  align(upper,B.sub(A),pole);
  lower.getWorldPosition(B);end.getWorldPosition(C);
  align(lower,C.sub(B),goal.sub(B));
 }
 const sides=['l','r'].map((s,i)=>({
  sign:i?-1:1,arm:['upperarm','lowerarm','hand'].map(n=>bone(n,s)),
  knuckle:bone('middle_01',s),leg:['thigh','calf','foot','ball'].map(n=>bone(n,s))
 }));
 return ()=>{
  frame.updateWorldMatrix(true,false);
  for(const {arm,leg,knuckle,sign} of sides){
   if(fork){
    // L'os est au poignet : le placer derrière la poignée, puis tourner la main avec le guidon.
    fork.localToWorld(goal.set(.278*sign,1.466,-.456));
    reach(arm,bend.set(.55*sign,-1,-.3).transformDirection(frame.matrixWorld));
    if(knuckle){
     arm[2].getWorldPosition(A);knuckle.getWorldPosition(B);
     align(arm[2],B.sub(A),bend.set(.15*sign,-.1,1).transformDirection(fork.matrixWorld));
    }
   }
   const z=fork?-.25:seatZ+.11;
   goal.set(sign*.248,fork ? .787 : .844,z).applyMatrix4(frame.matrixWorld);
   reach(leg,bend.set(.47*sign,0,1).transformDirection(frame.matrixWorld));
   leg[2].getWorldPosition(A);leg[3].getWorldPosition(B);
   align(leg[2],B.sub(A),bend.set(.04*sign,-.49,1).transformDirection(frame.matrixWorld));
  }
 };
}
