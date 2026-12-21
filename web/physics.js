// Unités SI. Une pente positive monte vers l'avant de la moto.
export const STEP=1/120, GRAVITY=9.81, MAX_SPEED=22;
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const approach=(v,target,delta)=>v+clip(target-v,-delta,delta);
export const gradient=(rear,front,span)=>(front-rear)/span;
export const gravity=slope=>-GRAVITY*slope/Math.hypot(1,slope);
export const canMount=slope=>slope<=-.03;
export const canDismount=v=>Math.abs(v)<=.55;
// Pas de remontée automatique. Un replat franchi sur l'élan ne change pas la pose.
export function freewheel(seated,slope,v,toggle=false,dirt=false,offRoad=false){
 if(!seated)return toggle&&canMount(slope);
 if(toggle&&canDismount(v))return false;
 return v>.06||slope<-(offRoad?.029:dirt?.021:.012);
}

// Réglage du contact sur un triangle de la chaussée, par coordonnées barycentriques.
export function triangleHeight(p,a,b,c,x,z){
 const u=x-p[a],v=z-p[a+2],bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2];
 const det=bx*cz-bz*cx;
 if(Math.abs(det)<1e-9)return -Infinity;
 const s=(u*cz-v*cx)/det,t=(v*bx-u*bz)/det;
 return s<0||t<0||s+t>1?-Infinity:p[a+1]+s*(p[b+1]-p[a+1])+t*(p[c+1]-p[a+1]);
}

// Manœuvres à pied, y compris pour dégager la roue avant contre un mur.
export function pushSpeed(v,slope,riders,gas,back,dt=STEP){
 const pace=back?-.7:gas?clip(1.35-Math.max(0,slope)*6+(canMount(slope)?.42:0),.5,1.77)/(1+riders*.12):0;
 return approach(v,pace,3*dt);
}
// Garder le frein une fois arrêté fait reculer, comme dans la plupart des jeux de conduite.
// Un nouvel appui (pressed) sur une moto déjà arrêtée recule sans attendre.
export const REVERSE_DELAY=.45;
export const brakeHeld=(time,{brake,gas=false,v,pressed=false},dt=STEP)=>brake&&!gas&&v<=.05?(pressed?REVERSE_DELAY:time)+dt:0;
export const reverseSpeed=(v,dt=STEP)=>approach(v,-2.2,3*dt);
export function velocity(v,{slope=0,riders=0,dirt=false,offRoad=false,gas=false,brake=false,motor=true,air=false},dt=STEP){
 const mass=1+.28*riders,cos=1/Math.hypot(1,slope);
 const roll=GRAVITY*cos*(offRoad?.029:dirt?.021:.011);
 const drag=.0036*v*Math.abs(v)/mass;
 if(air)return v-drag*dt;
 const traction=motor&&gas&&!brake;
 const limit=(offRoad?8:dirt?12.5:16.7)*(1-.05*riders);
 const thrust=traction?(dirt?3.4:4.3)*clip(1-v/(limit*1.35),0,1.45)/mass:0;
 // Le frein s'oppose au mouvement, y compris en marche arrière. Aucun changement de signe au blocage.
 const resistance=roll+(brake?(dirt?7.6:10)/Math.sqrt(mass):motor&&!traction?.2:0);
 const next=approach(v+(gravity(slope)+thrust-drag)*dt,0,resistance*dt);
 return clip(next,-3,MAX_SPEED);
}

export function steering(steer,input,v,dirt,walking,dt=STEP){
 steer+=(input-steer)*(1-Math.exp(-(dirt?4.5:7)*dt));
 const speed=Math.abs(v);
 const yaw=walking?steer*1.25:steer*Math.sign(v)*Math.min(speed*.42,1.9)/(1+speed*.05);
 return {steer,yaw};
}

// Contact des deux pneus. Une rupture de pente doit laisser le sol descendre
// plus vite que la trajectoire balistique, sans impulsion artificielle.
export function suspension(state,{front,rear,center,v,yaw,accel,walking},dt=STEP){
 const slope=gradient(rear,front,1.68);
 const floor=Math.max(center,(front+rear)/2);
 const target=-Math.atan(slope);
 const fresh=!state||Math.abs(state.floor-floor)>Math.abs(v)*dt*.7+.1;
 if(fresh)state={height:floor,floor,vertical:0,air:false,travel:0,spring:0,pitch:target,roll:0};
 let {height,vertical,air,travel,spring,pitch,roll}=state;
 const groundSpeed=(floor-state.floor)/dt;
 const flight=height+vertical*dt-GRAVITY*dt*dt/2;
 if(!walking&&flight>floor&&(air||v>6&&vertical>.38&&vertical-groundSpeed>.11)){
  air=true;vertical-=GRAVITY*dt;height=flight;
 }else{
  if(air)spring+=clip((vertical-groundSpeed)*.42,-1.8,0);
  height=floor;vertical=clip(groundSpeed,-4,2.4);air=false;
 }
 // Ressort amorti et butées de fourche. Le cadre plonge au freinage.
 spring+=(-245*travel-23*spring)*dt;
 travel=clip(travel+spring*dt,-.055,.04);
 const dive=walking?0:clip(-accel*.006,-.028,.05);
 pitch+=air?.3*dt:(target+dive-pitch)*(1-Math.exp(-16*dt));
 const lean=walking?0:clip(-Math.atan(v*yaw/GRAVITY),-.45,.45);
 roll+=(lean-roll)*(1-Math.exp(-8*dt));
 return {height,floor,vertical,air,travel,spring,pitch,roll};
}
