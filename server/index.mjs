import {createBackup} from "./backup.mjs";
import {legal} from "./legal.mjs";
import {createAccounts} from "./admin-access.mjs";
import {createReadiness} from './readiness.mjs';
import {createVault} from './vault.mjs';
import {createQueue} from './book-queue.mjs';
import {createFamily} from './family.mjs';
import {createProofs} from './proofs.mjs';
import {createServer} from 'node:http';
import {timingSafeEqual,randomUUID,createHmac} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createEngine,PilotError,validatePreview} from './engine.mjs';
import {createSales} from './sales.mjs';
import {author} from './editions.mjs';
import {createCatalog} from './catalog.mjs';
import {createOperations} from './operations.mjs';

const types = {
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json',
  '.svg':'image/svg+xml','.woff':'font/woff','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.pdf':'application/pdf',
  '.txt':'text/plain; charset=utf-8','.mp4':'video/mp4'
};
const lifetime = 20 * 60 * 1000;

function json(res, status, value) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}

async function readBody(req,limit=8*1024*1024) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new PilotError('Envie dados em JSON.',415);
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

export function createPilotServer({accessCode, engine, root = resolve('dist'), hourlyLimit = 36, adminCode=accessCode, dataDirectory=resolve('data'), studioSessions=false, persistentData=false,adminAccounts,databaseURL,dataKey,backupDirectory,retryDelay,commerce} = {}) {
  if([dataDirectory,backupDirectory].filter(Boolean).some(dir=>resolve(dir)===resolve(root)||resolve(dir).startsWith(resolve(root)+sep)))throw Error("Dados privados fora da pasta pública.");
  const db=createVault({directory:dataDirectory,key:dataKey,url:databaseURL});
  const verifyAccount=createAccounts(adminAccounts,accessCode,adminCode);
  const admins=new Map();
  const readiness=createReadiness(dataDirectory);
  const catalog=createCatalog(dataDirectory,root);
  const operations=createOperations(dataDirectory);
  const log=(group,event)=>operations.record(group,event).catch(error=>console.error('Falha no registro administrativo:',error.code||error.name));
  const jobs = new Map();
  const secret = Buffer.from(accessCode || '');
  let running = 0;
  let starts = [];
  function reserve(units){
    expire();
    if(running>=2||starts.length+units>hourlyLimit)return null;
    running++;
    starts.push(...Array(units).fill(Date.now()));
    return ()=>{running--;};
  }
  const queue=createQueue({db,engine,catalog,log,reserve,retryDelay,onPreview:id=>sales.schedule(id)});
  const sales=createSales({db,queue,commerce,readBody,json});
  const backup=createBackup(db,dataDirectory,backupDirectory);
  const family=createFamily({onErase:sales.onErase,backup,db,queue,session,startSession,readBody,json,persistentData});
  const maintenance=setInterval(()=>family.clean().catch(()=>console.error("Falha na retenção.")),3600000).unref();
  const proofs=createProofs(dataDirectory,engine,()=>{
    if (!engine) throw new PilotError('Configure o motor de geração antes de iniciar a prova.',503);
    expire();
    if (running>=2 || starts.length>=hourlyLimit) throw new PilotError('Limite de geração atingido. Retome a prova mais tarde.',429);
    starts.push(Date.now());
    running++;
    return ()=>{running--;};
  },{key:Buffer.from(db.derive("proof-files"),"hex"),onDelete:backup.tombstone});

  function authorized(header) {
    const candidate = Buffer.from(header?.startsWith('Bearer ') ? header.slice(7) : '');
    return candidate.length === secret.length && timingSafeEqual(candidate,secret);
  }

  const adminSecret=Buffer.from(adminCode || '');
  const sessionSecret=Buffer.from(randomUUID());
  const cookie=(req,name)=>req.headers.cookie?.split(/;\s*/).find(part=>part.startsWith(name+'='))?.slice(name.length+1);
  function signature(value) { if(value.startsWith('guest.'))return db.derive('session:'+value);return createHmac('sha256',sessionSecret).update(value).digest('hex'); }
  function session(req,role) {
    const value=cookie(req,'whiz_'+role)||'';
    const parts=value.split('.');
    const [id,expiry,tag]=parts;
    if (parts.length!==3 || !/^[a-f0-9]{64}$/.test(tag) || Number(expiry)<=Date.now()) return '';
    return timingSafeEqual(Buffer.from(tag),Buffer.from(signature(role+'.'+id+'.'+expiry)))?id:'';
  }
  function startSession(req,res,role) {
    const id=randomUUID();
    const seconds=role==='guest'?30*86400:28800;
    const value=id+'.'+(Date.now()+seconds*1000);
    const secure=req.socket.encrypted || req.headers['x-forwarded-proto']==='https';
    res.setHeader('Set-Cookie',`whiz_${role}=${value}.${signature(role+'.'+value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure?'; Secure':''}`);
    return id;
  }
  let adminAttempts=[];
  async function catalogAPI(req,res,path) {
    const admin=session(req,'admin');
    if (path==='/api/admin/session' && req.method==='GET')return json(res,200,{twoFactor:Boolean(verifyAccount)});
    if (path==='/api/admin/session' && req.method==='POST') {
      if (!verifyAccount && adminSecret.length<12) throw new PilotError('Configure WHIZPIC_ADMIN_CODE com pelo menos 12 caracteres.',503);
      adminAttempts=adminAttempts.filter(time=>Date.now()-time<60000);
      if (adminAttempts.length>=12) throw new PilotError('Aguarde um minuto para tentar novamente.',429);
      adminAttempts.push(Date.now());
      const login=await readBody(req,2048);
      const {user,role}=verifyAccount ? verifyAccount(login||{}) : {user:'admin',role:'admin'};
      if(!verifyAccount){
        const code=login?.code;
        const candidate=Buffer.from(typeof code==='string'?code:'');
        if (candidate.length!==adminSecret.length || !timingSafeEqual(candidate,adminSecret)) throw new PilotError('Código administrativo inválido.',401);
      }
      await db.audit(user,'entrada');
      admins.set(startSession(req,res,'admin'),{user,role,expires:Date.now()+8*3600000});
      return json(res,200,{authorized:true});
    }
    if (path.startsWith('/api/admin/') && !admins.has(admin)) throw new PilotError('Entre como administrador.',401);
    const account=admins.get(admin);
    if (account && path.startsWith('/api/admin/')){
      if (account.role!=='admin' && !['/api/admin/dashboard','/api/admin/session','/api/admin/queue'].includes(path)){
        await db.audit(account.user,'acesso negado');
        throw new PilotError('Seu perfil não tem acesso a esta área.',403);
      }
      if(['/api/admin/queue','/api/admin/retention','/api/admin/preview-limit'].includes(path))return family.admin(req,res,account,path);
      if(req.method!=='GET'||path.startsWith('/api/admin/proofs/'))await db.audit(account.user,req.method+' '+path.split('/').slice(0,4).join('/'));
      if(account.role!=='admin'&&path==='/api/admin/dashboard')return json(res,200,{role:account.role,days:7,users:[],jobs:[],books:[],series:[],running,hourlyLimit});
    }
    if(path==='/api/admin/shop')return sales.admin(req,res,account.user);
    if(path==='/api/admin/editions'&&req.method==='POST'){
      const input=await readBody(req,20000000);
      if(input?.action==='load'){
        const item=await catalog.get(input.id,true);
        return json(res,200,(await catalog.edition(item))||{id:item.id,title:item.title,intro:item.intro,art:[item.cover]});
      }
      if(input?.action==='publish')return json(res,201,await catalog.publish(input));
      if(!engine)throw new PilotError('Configure o serviço de criação.',503);
      const release=reserve(1);
      if(!release)throw new PilotError('Serviço ocupado. Tente em instantes.',429);
      try{return json(res,200,await author(input,engine))}finally{release()}
    }
    const proof=/^\/api\/admin\/proofs(?:\/([a-f0-9-]{36})(?:\/(status|report|-1|[0-9]|1[01]))?)?$/.exec(path);
    if (proof || path==='/api/admin/readiness') {
      if (!verifyAccount && adminCode===accessCode) throw new PilotError('Configure WHIZPIC_ADMIN_CODE separado da chave do piloto para proteger as fotos das provas.',503);
      if (resolve(dataDirectory)===resolve(root)||resolve(dataDirectory).startsWith(resolve(root)+sep)) {
        throw new PilotError('Escolha um diretório de dados fora da pasta pública.',503);
      }
      if (!proof) {
        if(!['GET','POST'].includes(req.method))throw new PilotError('Método inválido.',405);
        const data=await readiness(req.method==='POST'?await readBody(req,8192):undefined);
        const catalogList=(await catalog.list(true)).map(({id,title,active})=>({id,title,active}));
        return json(res,200,{...data,twoFactor:Boolean(verifyAccount),engineReady:Boolean(engine),persistentData,catalog:catalogList,hourlyLimit});
      }
      const body=req.method==='GET'?null:await readBody(req,proof[1]?16384:12500000);
      const result=await proofs.handle(req.method,proof[1],proof[2],body);
      return json(res,result.started?202:200,result);
    }
    if (path==='/api/admin/session' && req.method==='DELETE') {
      admins.delete(admin);
      res.setHeader('Set-Cookie','whiz_admin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');
      return json(res,200,{authorized:false});
    }
    if (path==='/api/admin/dashboard' && req.method==='GET') {
      const days=new URL(req.url,'http://localhost').searchParams.get('days')==='30'?30:7;
      const [report,books]=await Promise.all([operations.report(days),catalog.list(true)]);
      return json(res,200,{...report,books,days,role:account.role,database:db.mode,engineReady:Boolean(engine),hourlyLimit,running,storage:persistentData?'Diretório dedicado configurado':'Diretório padrão do serviço'});
    }
    if (path==='/api/admin/collections' && req.method==='GET') return json(res,200,await catalog.list(true));
    if (path==='/api/admin/collections' && req.method==='POST') return json(res,201,await catalog.add(await readBody(req)));
    const toggle=/^\/api\/admin\/collections\/([a-z0-9-]+)$/.exec(path);
    if (toggle && req.method==='PATCH') return json(res,200,await catalog.toggle(toggle[1],(await readBody(req)).active));
    if (path==='/api/collections' && req.method==='GET') return json(res,200,await catalog.list());
    const match=/^\/api\/collections\/([a-z0-9-]+)\/(pdf|edition)$/.exec(path);
    if (match && req.method==='GET') {
      const file=await catalog.pdf(await catalog.get(match[1],account?.role==='admin'),match[2]==='edition');
      res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':file.length,'Cache-Control':'no-store',
        'Content-Security-Policy':"sandbox",'X-Content-Type-Options':'nosniff'});
      return res.end(file);
    }
    return json(res,404,{error:'Etapa não encontrada.'});
  }

  function expire() {
    const now = Date.now();
    for(const [id,record] of admins)if(record.expires<=now)admins.delete(id);
    for (const [id,job] of jobs) {
      if (job.state !== 'running' && job.expires < now) jobs.delete(id);
    }
    starts = starts.filter(start => start > now - 3600000);
  }

  const purge=()=>proofs.list().catch(()=>console.error('Falha ao conferir a validade das provas.'));
  void purge();
  const proofCleanup=setInterval(purge,3600000).unref();
  const cleanup = setInterval(expire,60000).unref();

  // One upload, one session-scoped job. Reserve the cost of all requested
  // images up front, but never exceed the shared upstream concurrency limit.
  function startPreview(res,owner,{photo,styles}) {
    if (starts.length + styles.length > hourlyLimit) throw new PilotError('O limite de imagens desta hora foi atingido. Tente mais tarde.',429);
    if ([...jobs.values()].some(job=>job.owner===owner && job.preview && job.state==='running')) {
      throw new PilotError('Você já tem uma prévia em andamento.',429);
    }
    const id=randomUUID();
    const controller=new AbortController();
    const job={owner,state:'running',preview:{},controller};
    jobs.set(id,job);
    starts.push(...styles.map(()=>Date.now()));
    const slots=Math.min(styles.length,2-running);
    running+=slots;
    json(res,202,{id});

    async function worker(){
      try {
        while(styles.length && !controller.signal.aborted){
          const style=styles.shift();
          try {
            const image=await engine.preview(photo,style,controller.signal);
            job.preview[style]={image};
          } catch(error) {
            job.preview[style]={error:error instanceof PilotError?error.message:'Não conseguimos criar esta imagem.'};
          }
          await log('jobs',{operation:'preview',status:job.preview[style].image?'completed':'failed'});
        }
      } finally {
        running--;
      }
    }
    Promise.all(Array.from({length:slots},worker)).finally(()=>{
      job.state='done';
      job.expires=Date.now()+5*60_000;
    });
  }

  async function api(req,res,path){
    const guest=session(req,'guest');
    const approval=/^\/api\/pilot\/jobs\/([a-f0-9-]{36})\/(pages|cover|portrait|confirm)$/.exec(path);
    const match=/^\/api\/pilot\/jobs\/([a-f0-9-]{36})$/.exec(path);
    if(guest&&match&&!jobs.has(match[1])&&['GET','DELETE'].includes(req.method)){
      const owner=await family.owner(guest);
      if(!owner)throw new PilotError('Sessão expirada.',401);
      if(req.method==='DELETE')return json(res,200,await family.erase(match[1],owner));
      return json(res,200,await queue.status(owner,match[1],new URL(req.url,'http://localhost').searchParams));
    }
    const ready = Boolean(engine && (studioSessions || secret.length >= 12));
    if (!ready) return json(res,503,{ready:false,error:'O serviço de criação está indisponível. Tente novamente mais tarde.'});
    const bearer=secret.length>=12 && authorized(req.headers.authorization);
    if(studioSessions && path==='/api/pilot/status' && req.method==='GET' && !bearer && !session(req,'guest')){
      startSession(req,res,'guest');
      return json(res,200,{ready:true,authorized:true});
    }
    const admin=session(req,'admin');
    const owner=bearer?'legacy':session(req,'guest') || (admins.has(admin)?admin:'');
    if (!owner) return json(res,401,{ready:true,error:'Informe a chave de acesso do piloto.'});
    if (path === '/api/pilot/status' && req.method === 'GET') return json(res,200,{ready:true,authorized:true});
    if(req.method==='POST'&&(path==='/api/pilot/book'||approval)){
      if(!guest)throw new PilotError('Atualize a página para iniciar a criação.',401);
      const user=await family.owner(guest);
      if(!user)throw new PilotError('Sessão expirada.',401);
      const body=await readBody(req,approval?512:12500000);
      if(approval)return json(res,202,await queue.advance(user,approval[1],approval[2],body));
      expire();
      const count=await db.query("SELECT owner FROM wp_private WHERE kind='book' AND due>0 LIMIT 32");
      if(starts.length>=hourlyLimit||count.length>=32||count.some(r=>r.owner===user))
        throw new PilotError('Aguarde o fim da criação em andamento ou a renovação da cota.',429);
      if(!body?.id&&(await family.books(user)).length>=30)throw new PilotError('Sua estante está cheia. Remova uma prévia para continuar.',429);
      return json(res,202,await queue.submit(user,body));
    }
    if (match && ['GET','DELETE'].includes(req.method)) {
      expire();
      const job = jobs.get(match[1]);
      if (!job || job.owner!==owner) return json(res,404,{error:'Esta tarefa expirou. Você pode iniciar a etapa novamente.'});
      if (req.method === 'DELETE') {
        if (job.controller) job.controller.abort();
        else if (job.state === 'running') return json(res,409,{error:'A geração ainda está em andamento.'});
        jobs.delete(match[1]);
        return json(res,200,{deleted:true});
      }
      if (job.preview) {
        const seen=new URL(req.url,'http://localhost').searchParams.getAll('seen');
        const preview=Object.fromEntries(Object.entries(job.preview).filter(([key])=>!seen.includes(key)));
        return json(res,200,{state:job.state,preview});
      }
      return json(res,200,{state:job.state,stage:job.stage,result:job.result,error:job.error});
    }
    const operation = /^\/api\/pilot\/(preview|plan|illustration|audio|interview|realtime|speech)$/.exec(path)?.[1];
    if (!operation || req.method !== 'POST') return json(res,404,{error:'Etapa não encontrada.'});
    expire();
    if (running >= 2 || jobs.size >= 32) throw new PilotError('O piloto está ocupado. Aguarde um momento e tente novamente.',429);
    if (starts.length >= hourlyLimit) throw new PilotError('O limite de gerações desta hora foi atingido.',429);
    const input = await readBody(req,operation==='preview'?1600000:undefined);
    let source;
    if (operation==='plan' && input?.collectionId) {
      const item=await catalog.get(input.collectionId);
      source={title:item.title,pdf:await catalog.pdf(item)};
    }
    // Recheck after consuming the request body so slow uploads cannot bypass the limits.
    expire();
    if (running >= 2 || jobs.size >= 32 || starts.length >= hourlyLimit) throw new PilotError('O limite de gerações foi atingido. Tente novamente mais tarde.',429);
    if (operation === 'preview') return startPreview(res,owner,validatePreview(input));
    if (operation === 'realtime' || operation === 'speech') {
      running++;
      starts.push(Date.now());
      try {
        const result=await engine[operation](input);
        await log('jobs',{operation,status:'completed'});
        return json(res,200,result);
      } catch(error) {
        await log('jobs',{operation,status:'failed'});
        throw error;
      } finally {
        running--;
      }
    }
    const id = randomUUID();
    const job = {owner,state:'running',stage:'Recebendo o pedido'};
    jobs.set(id,job);
    starts.push(Date.now());
    running++;
    json(res,202,{id});
    Promise.resolve().then(()=>engine[operation](input,stage=>{job.stage=stage;},source)).then(result=>{
      job.state='done';
      job.result=result;
    },error=>{
      job.state='failed';
      job.error=error instanceof PilotError ? error.message : 'Ocorreu um erro ao gerar. Tente novamente.';
    }).finally(()=>{
      running--;
      job.expires=Date.now()+lifetime;
      return log('jobs',{operation,status:job.state==='done'?'completed':'failed'});
    });
  }

  const server = createServer(async (req,res)=>{
    try {
      const pathname = new URL(req.url,'http://localhost').pathname;
      if(req.method==="GET"&&legal(pathname,res))return;
      if(pathname.startsWith('/api/')||pathname==='/healthz')await db.ready;
      if(pathname==='/api/asaas/events'&&req.method==='POST')return await sales.webhook(req,res);
      if(pathname.startsWith('/api/shop/')){
        const guest=session(req,'guest')||(pathname==='/api/shop/demo'&&req.method==='POST'?startSession(req,res,'guest'):'');
        return await sales.checkout(req,res,pathname,await family.owner(guest));
      }
      if(pathname.startsWith('/api/family/'))return await family.handle(req,res,pathname);
      if (pathname === '/healthz' && req.method === 'GET') return json(res,200,{ok:true});
      if (pathname==='/api/studio/access' && req.method==='POST' && studioSessions) {
        const input=await readBody(req,1024);
        const id=session(req,'guest') || startSession(req,res,'guest');
        const name=typeof input?.name==='string'?input.name.trim().slice(0,60):'';
        await log('access',{id,name:name||'Visitante'});
        return json(res,200,{ok:true});
      }
      if (pathname.startsWith('/api/admin/') || pathname.startsWith('/api/collections')) return await catalogAPI(req,res,pathname);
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
      // Mobile video players use byte ranges to start and seek in the walkthrough.
      const headers = {};
      let range;
      if (type === 'video/mp4') {
        headers['Accept-Ranges'] = 'bytes';
        const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
        if (match && req.method === 'GET') {
          const start = Number(match[1]);
          const end = match[2] ? Math.min(Number(match[2]), content.size-1) : content.size-1;
          if (start > end) {
            res.writeHead(416,{'Content-Range':'bytes */'+content.size});
            return res.end();
          }
          range = {start,end};
          headers['Content-Range'] = 'bytes '+start+'-'+end+'/'+content.size;
        }
      }
      res.writeHead(range ? 206 : 200,{...headers,'Content-Type':type,'Content-Length':range ? range.end-range.start+1 : content.size,
        'Cache-Control':extname(file) === '.html' || file.endsWith('/sw.js') ? 'no-cache' : 'public, max-age=600',
        'X-Content-Type-Options':'nosniff'});
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file,range);
      stream.on('error',()=>res.destroy());
      res.on('close',()=>stream.destroy());
      stream.pipe(res);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      json(res,error instanceof PilotError ? error.status : 500,
        {error:error instanceof PilotError ? error.message : 'Falha ao atender a solicitação.'});
    }
  });
  server.storageReady=db.ready.then(async()=>{await family.clean();await proofs.restore();backup.start();void queue.wake()});
  server.storageReady.catch(()=>console.error('Falha ao preparar o armazenamento privado.'));
  server.on('close',()=>{sales.stop();queue.stop();proofs.stop();backup.stop();clearInterval(maintenance);void db.close();clearInterval(cleanup);clearInterval(proofCleanup);});
  server.runShopTasks=sales.tick;
  server.flushOperations=operations.flush;
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const apiKey=process.env.OPENAI_API_KEY;
  const limit=Number(process.env.PILOT_HOURLY_LIMIT || 36);
  const server=createPilotServer({
    commerce:{key:process.env.ASAAS_SANDBOX_KEY,secret:process.env.ASAAS_WEBHOOK_TOKEN,origin:process.env.WHIZPIC_PUBLIC_ORIGIN,
      relay:process.env.WHIZPIC_TEST_NOTIFY_URL,relayToken:process.env.WHIZPIC_TEST_NOTIFY_TOKEN},
    databaseURL:process.env.DATABASE_URL,dataKey:process.env.WHIZPIC_DATA_KEY,backupDirectory:process.env.WHIZPIC_BACKUP_DIR,
    adminAccounts:process.env.WHIZPIC_ADMIN_ACCOUNTS,
    accessCode:process.env.WHIZPIC_PILOT_CODE,adminCode:process.env.WHIZPIC_ADMIN_CODE || process.env.WHIZPIC_PILOT_CODE,
    studioSessions:true,persistentData:Boolean(process.env.WHIZPIC_DATA_DIR),dataDirectory:resolve(process.env.WHIZPIC_DATA_DIR || 'data'),engine:apiKey ? createEngine(apiKey) : null,
    hourlyLimit:Number.isSafeInteger(limit) && limit>0 ? limit : 36
  });
  await server.storageReady;
  server.listen(Number(process.env.PORT || 4260),'0.0.0.0',()=>console.log('WhizPic Studio pronto.'));
}
