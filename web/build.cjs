const fs=require('node:fs');
const hash=require('node:crypto').createHash('sha256');
const files=['index.html','classic.html','town.css','town.js','mvog-data.js','credits.txt','game.js','ui.css','manifest.webmanifest','icon.png','icon192.png',...['models','sprites'].flatMap(dir=>fs.readdirSync(dir,{recursive:true}).map(f=>dir+'/'+f.replaceAll('\\','/')).filter(f=>fs.statSync(f).isFile()))];
files.push('yaounde.jpeg');
fs.mkdirSync('dist',{recursive:true});
for(const f of files)fs.cpSync(f,'dist/'+f);
// Navigateurs visés : Safari 13.1, Chrome 80, Firefox 78 et Edge 80. Le code et les styles récents sont convertis.
const {buildSync,transformSync}=require('esbuild'),target=['es2019','safari13.1','chrome80','firefox78','edge80'],supported={destructuring:true};
const script=f=>transformSync(fs.readFileSync(f,'utf8'),{target,supported,charset:'utf8'}).code;
const style=css=>transformSync(css,{loader:'css',target,charset:'utf8'}).code;
const page=fs.readFileSync('index.html','utf8').replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>'<style>'+style(css)+'</style>');
const town=script('town.js'),townCss=style(fs.readFileSync('town.css','utf8'));
for(const [f,text] of [['index.html',page],['town.js',town],['town.css',townCss],['game.js',script('game.js')]])fs.writeFileSync('dist/'+f,text);
fs.copyFileSync('node_modules/three/LICENSE','dist/LICENSE-three.txt');
buildSync({target,supported,entryPoints:['boot.js'],bundle:true,format:'esm',minify:true,outfile:'dist/bundle.js'});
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
 if(f.endsWith('.jpeg'))pack[key]='data:image/jpeg;base64,'+fs.readFileSync(f).toString('base64');
 if(f.endsWith('.glb'))pack[key]=fs.readFileSync(f).toString('base64');
 if(f.endsWith('.png'))pack[key]='data:image/png;base64,'+fs.readFileSync(f).toString('base64');
}
const safe=s=>s.replace(/<\/script/gi,'<\\/script');
const standalone=page
 .replace('<script src="mvog-data.js"></script>',()=>'<script>'+safe(read('mvog-data.js'))+'</script>')
 .replace('sprites/benskin.png',()=>pack.benskin)
 .replace('<span class="classic"> · <a href="classic.html">Ancien parcours</a></span>','')
 .replace(/<link rel="manifest".*?<\/head>/,()=>'<style>'+townCss+'</style></head>')
 .replace(/<script type="module".*?<\/script>/,()=>'<script>window.pack='+JSON.stringify(pack)+';window.townSource='+safe(JSON.stringify(town.replace('<a href="classic.html">Ancien parcours</a>','')))+';</script><script type="module">'+safe(read('dist/bundle.js'))+'</script>');
fs.writeFileSync('Babana-Land.html',standalone);
