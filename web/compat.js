// Fonctions récentes absentes des navigateurs plus anciens. Importé en premier par boot.js.
const at=function(i){i=Math.trunc(i)||0;return this[i<0?this.length+i:i]};
for(const C of [Array,String,Float32Array])if(!C.prototype.at)Object.defineProperty(C.prototype,'at',{value:at,configurable:true,writable:true});
if(!window.AudioContext&&window.webkitAudioContext)window.AudioContext=window.webkitAudioContext;
if(window.CanvasRenderingContext2D&&!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h,r=0){
 r=Math.min(+(Array.isArray(r)?r[0]:r)||0,w/2,h/2);
 this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath();
};
