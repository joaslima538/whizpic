import {cp,mkdir} from 'node:fs/promises';

await mkdir('dist',{recursive:true});
await Promise.all(['index.html','style.css','app.js','reader.js','stories.js','manifest.webmanifest','sw.js','assets']
  .map(path=>cp(path,`dist/${path}`,{recursive:true})));
