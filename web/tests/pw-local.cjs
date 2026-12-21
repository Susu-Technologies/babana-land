// Préchargement facultatif : NODE_OPTIONS="--require ./tests/pw-local.cjs" BL_CHROMIUM=1
// remplace Edge par le Chromium de Playwright (machines sans Edge, intégration continue).
if(process.env.BL_CHROMIUM){
 const {chromium}=require('playwright-core'),launch=chromium.launch.bind(chromium);
 chromium.launch=(o={})=>{const {channel,...rest}=o;return launch({...rest,args:[...(rest.args||[]),'--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']})};
}
