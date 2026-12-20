import {Box3,Frustum,Matrix4,Sphere,Vector3} from 'three';

// Le décor est fixe. Garder un seul appel de dessin par matériau, mais ne
// soumettre au GPU que les îlots visibles et ceux qui projettent une ombre proche.
export function prepareScenery(scene){
 const frustum=new Frustum(),projection=new Matrix4(),batches=[];
 const center=new Vector3(),matrix=new Matrix4(),bounds=new Box3();
 scene.updateMatrixWorld(true);
 scene.traverse(mesh=>{
  if(!mesh.isInstancedMesh||mesh.count<100)return;
  const cells=new Map(),matrices=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor?.array.slice();
  mesh.geometry.computeBoundingBox();
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);
   matrix.premultiply(mesh.matrixWorld);
   bounds.copy(mesh.geometry.boundingBox).applyMatrix4(matrix).getCenter(center);
   const key=Math.floor(center.x/64)+','+Math.floor(center.z/64);
   if(!cells.has(key))cells.set(key,{box:new Box3(),ids:[]});
   const cell=cells.get(key);
   cell.box.union(bounds);cell.ids.push(i);
  }
  for(const cell of cells.values())cell.sphere=cell.box.getBoundingSphere(new Sphere());
  batches.push({mesh,matrices,colors,cells});
 });
 return (cam,player,far)=>{
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  for(const {mesh,matrices,colors,cells} of batches){
   let changed=false;
   for(const cell of cells.values()){
    const {sphere}=cell;
    const show=mesh.castShadow&&sphere.distanceToPoint(player)<150 ||
     sphere.distanceToPoint(cam.position)<far&&frustum.intersectsSphere(sphere);
    if(show!==cell.show){cell.show=show;changed=true}
   }
   if(!changed)continue;
   let count=0;
   for(const cell of cells.values())if(cell.show)for(const i of cell.ids){
    mesh.instanceMatrix.array.set(matrices.subarray(16*i,16*i+16),16*count);
    if(colors)mesh.instanceColor.array.set(colors.subarray(3*i,3*i+3),3*count);
    count++;
   }
   mesh.count=count;
   mesh.instanceMatrix.needsUpdate=true;
   if(colors)mesh.instanceColor.needsUpdate=true;
  }
 };
}
