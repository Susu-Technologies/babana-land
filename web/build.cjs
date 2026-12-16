const fs=require('node:fs');
const hash=require('node:crypto').createHash('sha256');
const files=['index.html','classic.html','town.css','town.js','mvog-data.js','credits.txt','game.js','ui.css','manifest.webmanifest','icon.png','icon192.png',...['models','sprites'].flatMap(dir=>fs.readdirSync(dir,{recursive:true}).map(f=>dir+'/'+f.replaceAll('\\','/')).filter(f=>fs.statSync(f).isFile()))];
fs.mkdirSync('dist',{recursive:true});
for(const f of files)fs.cpSync(f,'dist/'+f);
fs.copyFileSync('node_modules/three/LICENSE','dist/LICENSE-three.txt');
require('esbuild').buildSync({entryPoints:['boot.js'],bundle:true,format:'esm',minify:true,outfile:'dist/bundle.js'});
files.push('bundle.js');
for(const f of files)hash.update(fs.readFileSync('dist/'+f));
const worker=fs.readFileSync('worker.js','utf8');
const version=hash.update(worker).digest('hex').slice(0,12);
fs.writeFileSync('dist/sw.js','const version="'+version+'", files='+JSON.stringify(files)+';\n'+worker);
// Édition autonome utilisable directement depuis le disque.
const read=f=>fs.readFileSync(f,'utf8');
const pack={};
for(const f of files){
 const key=require('node:path').parse(f).name;
 if(f.endsWith('.glb'))pack[key]=fs.readFileSync(f).toString('base64');
 if(f.endsWith('.png'))pack[key]='data:image/png;base64,'+fs.readFileSync(f).toString('base64');
}
const safe=s=>s.replace(/<\/script/gi,'<\\/script');
const standalone=read('index.html')
 .replace('<script src="mvog-data.js"></script>',()=>'<script>'+safe(read('mvog-data.js'))+'</script>')
 .replace('sprites/benskin.png',()=>pack.benskin)
 .replace('<span class="classic"> · <a href="classic.html">Ancien parcours</a></span>','')
 .replace(/<link rel="manifest".*?<\/head>/,()=>'<style>'+read('town.css')+'</style></head>')
 .replace(/<script type="module".*?<\/script>/,()=>'<script>window.pack='+JSON.stringify(pack)+';window.townSource='+safe(JSON.stringify(read('town.js').replace('<a href="classic.html">Ancien parcours</a>','')))+';</script><script type="module">'+safe(read('dist/bundle.js'))+'</script>');
fs.writeFileSync('Banana-Land.html',standalone);
