import {createServer} from 'node:http';
import {timingSafeEqual,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createEngine,PilotError} from './engine.mjs';

const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.pdf':'application/pdf',
  '.txt':'text/plain; charset=utf-8'
};
const lifetime = 20 * 60 * 1000;

function json(res, status, value) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new PilotError('Envie dados em JSON.',415);
  const limit = 8 * 1024 * 1024;
  if (Number(req.headers['content-length']) > limit) {
    req.resume();
    throw new PilotError('As referências ocupam espaço demais. Escolha imagens menores.',413);
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new PilotError('As referências ocupam espaço demais. Escolha imagens menores.',413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw new PilotError('Os dados enviados não puderam ser lidos.'); }
}

export function createPilotServer({accessCode, engine, root = resolve('dist'), hourlyLimit = 36} = {}) {
  const jobs = new Map();
  const secret = Buffer.from(accessCode || '');
  let running = 0;
  let starts = [];

  function authorized(header) {
    const candidate = Buffer.from(header?.startsWith('Bearer ') ? header.slice(7) : '');
    return candidate.length === secret.length && timingSafeEqual(candidate,secret);
  }

  function expire() {
    const now = Date.now();
    for (const [id,job] of jobs) {
      if (job.state !== 'running' && job.expires < now) jobs.delete(id);
    }
    starts = starts.filter(start => start > now - 3600000);
  }

  const cleanup = setInterval(expire,60000).unref();

  async function api(req, res, path) {
    const ready = Boolean(engine && secret.length >= 12);
    if (!ready) return json(res,503,{ready:false,error:'Conecte o provedor de IA e configure uma chave de acesso ao piloto.'});
    if (!authorized(req.headers.authorization)) return json(res,401,{ready:true,error:'Informe a chave de acesso do piloto.'});
    if (path === '/api/pilot/status' && req.method === 'GET') return json(res,200,{ready:true,authorized:true});
    const match = /^\/api\/pilot\/jobs\/([a-f0-9-]{36})$/.exec(path);
    if (match && ['GET','DELETE'].includes(req.method)) {
      const job = jobs.get(match[1]);
      if (!job) return json(res,404,{error:'Esta tarefa expirou. Você pode iniciar a etapa novamente.'});
      if (req.method === 'DELETE') {
        if (job.state === 'running') return json(res,409,{error:'A geração ainda está em andamento.'});
        jobs.delete(match[1]);
        return json(res,200,{deleted:true});
      }
      return json(res,200,{state:job.state,stage:job.stage,result:job.result,error:job.error});
    }
    const operation = /^\/api\/pilot\/(plan|illustration|audio|interview|realtime|speech)$/.exec(path)?.[1];
    if (!operation || req.method !== 'POST') return json(res,404,{error:'Etapa não encontrada.'});
    expire();
    if (running >= 2 || jobs.size >= 32) throw new PilotError('O piloto está ocupado. Aguarde um momento e tente novamente.',429);
    if (starts.length >= hourlyLimit) throw new PilotError('O limite de gerações desta hora foi atingido.',429);
    const input = await readBody(req);
    // Recheck after consuming the request body so slow uploads cannot bypass the limits.
    expire();
    if (running >= 2 || jobs.size >= 32 || starts.length >= hourlyLimit) throw new PilotError('O limite de gerações foi atingido. Tente novamente mais tarde.',429);
    if (operation === 'realtime' || operation === 'speech') {
      running++;
      starts.push(Date.now());
      try {
        return json(res,200,await engine[operation](input));
      } finally {
        running--;
      }
    }
    const id = randomUUID();
    const job = {state:'running',stage:'Recebendo o pedido'};
    jobs.set(id,job);
    starts.push(Date.now());
    running++;
    json(res,202,{id});
    Promise.resolve().then(()=>engine[operation](input,stage=>{job.stage=stage;})).then(result=>{
      job.state='done';
      job.result=result;
    },error=>{
      job.state='failed';
      job.error=error instanceof PilotError ? error.message : 'Ocorreu um erro ao gerar. Tente novamente.';
    }).finally(()=>{
      running--;
      job.expires=Date.now()+lifetime;
    });
  }

  const server = createServer(async (req,res)=>{
    try {
      const pathname = new URL(req.url,'http://localhost').pathname;
      if (pathname === '/healthz' && req.method === 'GET') return json(res,200,{ok:true});
      if (pathname.startsWith('/api/pilot/')) return await api(req,res,pathname);
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res,405,{error:'Método inválido.'});
      const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
      let file = resolve(root,relative);
      if (file !== root && !file.startsWith(root+sep)) return json(res,404,{error:'Página não encontrada.'});
      const info = await stat(file).catch(()=>null);
      if (info?.isDirectory()) file = resolve(file,'index.html');
      const content = await stat(file).catch(()=>null);
      const type = types[extname(file)];
      if (!content?.isFile() || !type) return json(res,404,{error:'Arquivo não encontrado.'});
      res.writeHead(200,{'Content-Type':type,'Content-Length':content.size,
        'Cache-Control':extname(file) === '.html' || file.endsWith('/sw.js') ? 'no-cache' : 'public, max-age=600',
        'X-Content-Type-Options':'nosniff'});
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file);
      stream.on('error',()=>res.destroy());
      res.on('close',()=>stream.destroy());
      stream.pipe(res);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      json(res,error instanceof PilotError ? error.status : 500,
        {error:error instanceof PilotError ? error.message : 'Falha ao atender a solicitação.'});
    }
  });
  server.on('close',()=>clearInterval(cleanup));
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const apiKey=process.env.OPENAI_API_KEY;
  const limit=Number(process.env.PILOT_HOURLY_LIMIT || 36);
  const server=createPilotServer({
    accessCode:process.env.WHIZPIC_PILOT_CODE,engine:apiKey ? createEngine(apiKey) : null,
    hourlyLimit:Number.isSafeInteger(limit) && limit>0 ? limit : 36
  });
  server.listen(Number(process.env.PORT || 4260),'0.0.0.0',()=>console.log('WhizPic Studio pronto.'));
}
