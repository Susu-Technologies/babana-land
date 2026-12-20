// Détails de rue procéduraux. Les adresses et volumes viennent du plan.
// Les devantures et couleurs constituent un habillage artistique.
export function shopfronts(T, buildings, H, roadInfo, scene) {
  const parts=[], colors=[], signs=new Map();
  const names=['COUTURE','ALIMENTATION','BEIGNETS • HARICOTS','COIFFURE','QUINCAILLERIE','TÉLÉPHONIE'];
  const tones=[0x13696c,0xbd3922,0xe18a23,0x543461,0x315387,0x207449];
  const matrix=new T.Matrix4(), position=new T.Vector3(), size=new T.Vector3(), q=new T.Quaternion();
  const up=new T.Vector3(0,1,0);
  for(const [index,b] of buildings.entries()){
    let front;
    for(let j=0;j<b.pts.length;j++){
      const a=b.pts[j],c=b.pts[(j+1)%b.pts.length];
      const dx=c[0]-a[0],dz=c[1]-a[1],width=Math.hypot(dx,dz);
      if(width<4.6)continue;
      const x=(c[0]+a[0])/2,z=(c[1]+a[1])/2;
      const r=roadInfo(x,z,18);
      if(!r.s||r.s[3].cls>4||r.d<.8||r.d>14||r.d>=(front?.distance??99))continue;
      // Ne retenir qu'un mur tourné vers la chaussée.
      if((r.s[1]-z)*dx-(r.s[0]-x)*dz<width*2)continue;
      front={x,z,width,ux:dx/width,uz:dz/width,distance:r.d};
    }
    if(!front)continue;
    const {x,z,width,ux,uz}=front;
    const y=H(x,z);
    if(b.top-y<3)continue;
    q.setFromAxisAngle(up,Math.atan2(-uz,ux));
    function block(u,h,v,w,d,l,color,group){
      matrix.compose(position.set(x+ux*u-uz*v,y+h,z+uz*u+ux*v),q,size.set(w,d,l));
      if(group)group.push(matrix.clone());
      else {parts.push(matrix.clone());colors.push(new T.Color(color))}
    }
    const k=(index*7+Math.floor(Math.abs(x)))%tones.length,tone=tones[k];
    const length=Math.min(15,width-.36),n=Math.min(3,Math.max(1,Math.floor(length/3.7))),w=length/n;
    const shop=index%4!==1;
    block(0,1.1,.04,length,3.07,.12,shop?0xd9b583:0xc69b70);
    for(let j=0;j<n;j++){
      const u=(j-(n-1)/2)*w;
      block(u,1.17,.115,w-.42,2.38,.08,0x252429);
      if(j!==0||!shop){
        // Rideau métallique, traverses et linteau.
        block(u,1.28,.17,w-.63,2.1,.06,index%2?0x637578:0x556269);
        for(const h of [.5,1,1.5,2])block(u,h,.22,w-.64,.035,.045,0x394444);
      }else{
        block(u,.54,.21,w-.64,1.07,.19,tone);
        block(u,1.1,.25,w-.55,.08,.33,0xe2bd79);
        block(u,1.68,.17,w-.64,.076,.08,0x8a623d);
      }
      block(u-w/2+.08,1.27,.21,.2,2.65,.23,0xffe5bb);
    }
    block(0,2.6,.61,length+.12,.17,1.22,tone);
    block(0,2.55,1.17,length+.12,.24,.095,tone);
    if(shop){
      if(!signs.has(k))signs.set(k,[]);
      block(0,2.97,.14,Math.min(length,7.2),.63,.18,tone,signs.get(k));
    }
    if(b.top-y>6&&index%3){
      // Dalle en saillie et garde-corps.
      block(0,3.38,.46,length,.19,1.17,0xd5c7ad);
      for(const h of [3.72,4.25])block(0,h,1.02,length,.06,.055,0x36383a);
      const count=Math.ceil(length/.9);
      for(let j=0;j<=count;j++)block((j/count-.5)*length,3.85,1.02,.054,.85,.054,0x353136);
    }
  }
  const box=new T.BoxGeometry();
  function batch(list, material, colors){
    const mesh=new T.InstancedMesh(box,material,list.length);
    list.forEach((m,i)=>{mesh.setMatrixAt(i,m);if(colors)mesh.setColorAt(i,colors[i])});
    mesh.receiveShadow=true;
    scene.add(mesh);
  }
  batch(parts,new T.MeshLambertMaterial(),colors);
  for(const [k,list] of signs){
    const c=document.createElement('canvas');c.width=512;c.height=64;
    const ctx=c.getContext('2d');
    ctx.fillStyle='#'+tones[k].toString(16).padStart(6,'0');ctx.fillRect(0,0,512,64);
    ctx.textAlign='center';ctx.font='900 42px system-ui';ctx.fillStyle='#fff7d7';
    ctx.fillText(names[k],256,47,484);
    batch(list,new T.MeshLambertMaterial({map:new T.CanvasTexture(c)}));
  }
}
