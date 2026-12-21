// Format de sauvegarde. « career » survit à la fin de partie, « run » est la partie en cours.
import {GRADES,newCareer,newStats} from './progress.js';
export const SCHEMA=2;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);

function readCareer(c){
 if(!object(c)||!Number.isInteger(c.grade)||!GRADES[c.grade])return null;
 const base=newCareer(),stats=newStats();
 for(const k in stats)if(Number.isFinite(c.stats?.[k]))stats[k]=c.stats[k];
 const out={grade:c.grade,stats,regulars:object(c.regulars)?c.regulars:{},districts:Array.isArray(c.districts)?c.districts:base.districts};
 // Drapeaux facultatifs : première course guidée terminée, bulles « première fois » déjà vues.
 if(c.tutorial===true)out.tutorial=true;
 if(object(c.seen))out.seen=Object.fromEntries(Object.entries(c.seen).filter(([,v])=>v===1));
 return out;
}
const validRun=r=>object(r)&&object(r.player)&&Number.isFinite(r.player.x)&&Number.isFinite(r.player.z)&&Array.isArray(r.trips);

export function decode(text,destIds){
 if(text==null)return {save:null,bad:false};
 const bad={save:null,bad:true};
 let data;try{data=JSON.parse(text)}catch{return bad}
 if(!object(data))return bad;
 if(data.schema===undefined){
  const run={district:'mvog-mbi',mapVersion:1,player:data.P,trips:data.trips};
  if(!validRun(run))return bad;
  const {pendingPolice,nextEvent,lastEvent,...player}=data.P,career=newCareer();
  career.stats.rides=player.rides||0;career.stats.bestRep=player.rides?player.rep||0:0;
  run.player=player;run.trips=data.trips.map(t=>({...t,dest:destIds[t.dest]??null}));
  return {save:{schema:SCHEMA,saveId:null,revision:0,baseRevision:0,updatedAt:0,career,run},bad:false};
 }
 const career=data.schema===SCHEMA&&readCareer(data.career);
 if(!career||data.run!=null&&!validRun(data.run))return bad;
 return {save:{schema:SCHEMA,saveId:data.saveId??null,revision:data.revision||0,baseRevision:data.baseRevision||0,updatedAt:data.updatedAt||0,career,run:data.run??null},bad:false};
}

// baseRevision : dernière version connue du serveur, utile à partir de l'étape des comptes.
export function encode(previous,{career,run},now,newId){
 return {schema:SCHEMA,saveId:previous?.saveId||newId(),revision:(previous?.revision||0)+1,baseRevision:previous?.baseRevision||0,updatedAt:now,career,run};
}
