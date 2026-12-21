import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
const lire=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

// Sans mipmaps, les façades et le sol scintillent dès qu'on s'en éloigne.
test('les textures du décor ont des mipmaps',()=>{
 for(const f of ['facades.png','aerial_asphalt_01.jpg','red_dirt_mud_01.jpg','yaounde.jpeg'])
  assert.match(lire(f+'.import'),/mipmaps\/generate=true/,f);
});
// Les couleurs sont écrites en sRGB : sans cette option les murs deviennent blancs.
test('les couleurs par sommet sont lues en sRGB',()=>{
 for(const f of ['terrain.gd','rue.gd'])assert.match(lire(f),/vertex_color_is_srgb\s*=\s*true/,f);
});
test('un immeuble garde la même façade à tous ses étages',()=>{
 assert.doesNotMatch(lire('terrain.gd'),/\(id\+k\)%2/);
});
