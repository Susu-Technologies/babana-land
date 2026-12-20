// Expressions et gestes superposés à la pose de chaque clip GLB.
export function makePose(T, market) {
  const leather = new T.MeshLambertMaterial({vertexColors:true});
  const geometry = market.getObjectByName('Sac').geometry;
  const axis = new T.Vector3(), origin = new T.Vector3(), target = new T.Vector3();
  const parent = new T.Quaternion(), delta = new T.Quaternion();
  // Aligner un membre vers une direction exprimée dans le repère du personnage.
  function point(bone, child, root, x, y, z, weight) {
    bone.getWorldPosition(origin);
    child.getWorldPosition(axis).sub(origin).normalize();
    target.set(x,y,z).transformDirection(root.matrixWorld);
    delta.setFromUnitVectors(axis,target);
    bone.parent.getWorldQuaternion(parent);
    delta.multiply(parent).premultiply(parent.invert()).multiply(bone.quaternion);
    bone.quaternion.slerp(delta,weight);
  }
  return (model,index,serial,clip) => {
    const bone = n => model.getObjectByName(n);
    const head = bone('Head'), shoulder = bone('upperarm_r'), elbow = bone('lowerarm_r');
    const hand = bone('hand_r'), left = bone('hand_l');
    const expression = new T.Vector2(1,0);
    const customize = m => m.withExpression ? m.withExpression(expression) : m;
    model.traverse(o=>{
      if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(customize):customize(o.material);
    });
    let bag;
    if(left && (clip==='Walk_Loop'&&serial%3===0 || clip==='Idle_Talking_Loop'&&[0,2].includes(index))){
      bag=new T.Mesh(geometry,leather);bag.name='Sac';bag.castShadow=true;
      model.add(bag);
    }
    let time=serial*1.317, wave=0, yaw=0;
    const cycle=3.2+serial%9*.21;
    return (dt,angle,greet,speak,bank,reaction,lineTime)=>{
      time+=dt;
      const ease=1-Math.exp(-9*dt);
      const blink=Math.abs(time%cycle-.12);
      expression.set(.07+.93*Math.min(1,blink/.105),speak ? .68+.32*Math.sin(time*16):0);
      const a=Math.atan2(Math.sin(angle),Math.cos(angle));
      yaw+=((Math.abs(a)<1.6?T.MathUtils.clamp(a,-.55,.55):0)-yaw)*ease;
      // Le mélangeur rétablit la rotation du clip avant chaque ajout.
      if(head){
        const emphasis=Math.min(1,lineTime*2);
        head.rotateY(yaw+(reaction==='no'?Math.sin(time*10)*.24*emphasis:0));
        if(reaction==='yes')head.rotateX(Math.sin(time*9)*.145*emphasis);
        head.rotateZ(-bank*.62);
        head.rotateX(speak ? .045*Math.sin(time*7):.013*Math.sin(time*2));
      }
      wave+=((greet&&time%3.8<2.45?1:0)-wave)*ease;
      if(wave>.01&&shoulder&&elbow&&hand){
        point(shoulder,elbow,model,-.97,.22,.19,wave);
        point(elbow,hand,model,-.28+.35*Math.sin(8*time),1,.3,wave);
      }
      if(speak&&reaction&&wave<.05&&hand&&elbow&&shoulder){
        const lift=Math.min(1,lineTime*2)*(.48+.24*Math.sin(time*4.5));
        point(shoulder,elbow,model,-.46,-.85,.41,lift);
        point(elbow,hand,model,reaction==='no'?-.68:.35,.4+.32*Math.cos(time*4.5),.82,lift);
      }
      if(bag){
        // Suspendu à la main, le sac reste vertical pendant le balancement du bras.
        model.worldToLocal(left.getWorldPosition(bag.position));
        bag.position.x+=.072;bag.position.y-=.222;
        bag.rotation.set(.12*Math.sin(time*5),1.12,.02);
      }
    };
  };
}
