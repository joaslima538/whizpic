import {test} from 'node:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createEngine,validateBrief,validatePreview} from './engine.mjs';
import {createPilotServer} from './index.mjs';

const image = 'data:image/jpeg;base64,/9j/2Q==';
const brief = {
  title:'A Biblioteca do Vento',theme:'Fantasia',audience:'6–10',tone:'Infantil',
  style:'realista',count:4,premise:'Lia desenha um mapa da biblioteca e Davi encontra um livro que devolve as vozes da vila.',
  object:'mapa de papel',habit:'conta até três',message:'confiar em amigos',
  characters:[{name:'Lia',description:'Cachos pretos e capa ocre',trait:'Desenha mapas',photos:[image]},
    {name:'Davi',description:'Franja e suéter azul',trait:'Reconhece música',photos:[image]}],consent:true
};
const scene={
  heading:'A porta da biblioteca',body:'Lia contou até três e abriu a porta. Davi ouviu uma nota perto do mapa.',
  setting:'Biblioteca da vila',time:'Antes da chuva',action:'Lia abre a porta',emotion:'Atenção no olhar',
  wardrobe:'Capa ocre e suéter azul',continuity:'Mapa ainda dobrado',framing:'Plano frontal',characters:['P1','P2']
};
const plan={
  title:brief.title,synopsis:brief.premise,styleGuide:'Realismo editorial',cover:'Lia e Davi perto da biblioteca',
  cast:[{id:'P1',name:'Lia',appearance:'Cachos pretos',signature:'Capa ocre',role:'Desenha mapas'},
    {id:'P2',name:'Davi',appearance:'Franja',signature:'Suéter azul',role:'Ouve o chamado'}],
  pages:Array.from({length:4},()=>({...scene}))
};
const structured=data=>Response.json({output:[{content:[{type:'output_text',text:JSON.stringify(data)}]}]});

test('fotos exigem consentimento e ficam separadas por personagem',()=>{
  assert.throws(()=>validateBrief({...brief,consent:false}),/autorização/);
  assert.throws(()=>validateBrief({...brief,characters:[brief.characters[0],brief.characters[0]]}),/nomes diferentes/);
  assert.deepEqual(validateBrief(brief).cast.map(member=>member.id),['P1','P2']);
});

test('o roteiro usa o briefing e corrige o texto a partir da revisão',async()=>{
  const calls=[];
  const fixed={...plan,pages:[{...scene,body:'Com o mapa, Lia encontrou a chave.'},...plan.pages.slice(1)]};
  const engine=createEngine('test-key',async (url,options)=>{
    assert.match(url,/\/responses$/);
    const body=JSON.parse(options.body);
    assert.equal(body.store,false);
    calls.push(body);
    switch(body.text.format.name){
      case 'whizpic_book': return structured(plan);
      case 'whizpic_review': {
        const {plan:candidate}=JSON.parse(body.input[0].content[0].text);
        return candidate.pages[0].body===fixed.pages[0].body
          ? structured({accepted:true,issues:[]})
          : structured({accepted:false,issues:[{page:1,issue:'Use o mapa na ação.'}]});
      }
      case 'whizpic_revision': return structured(fixed);
    }
  });
  const result=await engine.plan(brief,()=>{});
  assert.equal(result.plan.pages[0].body,fixed.pages[0].body);
  assert.equal(calls[0].input[0].content.filter(item=>item.type==='input_image').length,2);
  assert.match(calls[2].input[0].content.at(-1).text,/Use o mapa na ação/);
  assert.equal(calls.length,4);
  assert.deepEqual(result.editorNotes,[]);
});

test('ilustração separa as fotos da capa, da página anterior e do elenco',async()=>{
  const result=await createEngine('test-key',async(url,options)=>{
    if (url.endsWith('/images/edits')) {
      assert.equal(options.body.getAll('image[]').length,4);
      const prompt=options.body.get('prompt');
      assert.match(prompt,/versão anterior desta mesma página/);
      assert.match(prompt,/foto de referência exclusivamente de P1 \(Lia\)/);
      assert.match(prompt,/foto de referência exclusivamente de P2 \(Davi\)/);
      assert.match(prompt,/manter o mapa dobrado/);
      assert.ok(prompt.includes(scene.body));
      assert.match(prompt,/Nunca mantenha o sorriso da foto se a cena pedir outra reação/);
      assert.match(prompt,/rosto infantil com acabamento fotográfico natural/);
      return Response.json({data:[{b64_json:'/9j/2Q=='}]});
    }
    assert.match(url,/\/responses$/);
    return structured({issues:['O mapa parece aberto.']});
  }).illustration({brief,plan,index:0,anchor:image,previousImage:image,feedback:'manter o mapa dobrado'},()=>{});
  assert.equal(result.image,image);
  assert.deepEqual(result.visualReview,['O mapa parece aberto.']);
});

test('a API protege o motor, permite recuperar uma tarefa e apagar o resultado',async()=>{
  const code='access-for-tests';
  const engine={plan:async(data,update)=>{update('Revisando');return {title:data.title};}};
  const server=createPilotServer({accessCode:code,engine});
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const url=`http://127.0.0.1:${server.address().port}/api/pilot/`;
    const headers={Authorization:`Bearer ${code}`};
    assert.equal((await fetch(url+'status')).status,401);
    assert.equal((await fetch(url+'status',{headers})).status,200);
    const submitted=await fetch(url+'plan',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(brief)});
    assert.equal(submitted.status,202);
    const {id}=await submitted.json();
    const job=url+'jobs/'+id;
    const result=await (await fetch(job,{headers})).json();
    assert.equal(result.state,'done');
    assert.equal(result.result.title,brief.title);
    assert.equal((await fetch(job,{headers,method:'DELETE'})).status,200);
    assert.equal((await fetch(job,{headers})).status,404);
  } finally {
    await new Promise(resolve=>server.close(resolve));
  }
});

test('a capa segue a própria cena e a revisão corrige figurino e pose copiados',async()=>{
  const {heading,body,...cover}=scene;
  const directedCover={...cover,wardrobe:'Túnica de linho e colete de couro originais',action:'Estende a mão para o dragão'};
  const authored={...plan,cover:directedCover};
  const renders=[];
  let reviews=0;
  const engine=createEngine('test-key',async(url,options)=>{
    if (url.endsWith('/images/edits')) {
      renders.push(options.body.get('prompt'));
      return Response.json({data:[{b64_json:renders.length===1?'/9j/2Q==':'/9j//9k='}]});
    }
    const body=JSON.parse(options.body);
    assert.equal(body.input[0].content.filter(part=>part.type==='input_image').length,3);
    assert.match(body.instructions,/copiou por engano a pose/);
    return structured(reviews++===0?{issues:['Trocar a camiseta por túnica e mudar o gesto da mão.'],critical:true}:{issues:[],critical:false});
  });
  const result=await engine.illustration({brief,plan:authored,index:-1},()=>{});
  assert.equal(renders.length,2);
  assert.match(renders[0],/30% superiores/);
  assert.match(renders[0],/Estende a mão para o dragão/);
  assert.match(renders[0],/somente feições e cabelo/);
  assert.match(renders[1],/Trocar a camiseta por túnica/);
  assert.equal(result.image,'data:image/jpeg;base64,/9j//9k=');
  assert.deepEqual(result.visualReview,[]);
});

test('o figurino viking tem prioridade na capa e no miolo, inclusive em roteiro antigo',async()=>{
  const viking={...brief,premise:'Joás mora na ilha dos vikings. Na praia ele encontra um dragão e decide ajudá-lo naquela noite.'};
  const old={...plan,pages:plan.pages.map(page=>({...page,wardrobe:'Camiseta amarela da foto'}))};
  const calls=[];
  const engine=createEngine('test-key',async(url,options)=>{
    if (url.endsWith('/images/edits')) {
      calls.push({prompt:options.body.get('prompt'),quality:options.body.get('quality')});
      return Response.json({data:[{b64_json:'/9j/2Q=='}]});
    }
    const body=JSON.parse(options.body);
    assert.match(body.input[0].content[0].text,/túnica de linho/);
    return structured({issues:[],critical:false});
  });
  await engine.illustration({brief:viking,plan:old,index:-1},()=>{});
  await engine.illustration({brief:viking,plan:old,index:0},()=>{});
  for (const {prompt} of calls) {
    assert.match(prompt,/FIGURINO FIXO DA AVENTURA VIKING/);
    assert.match(prompt,/colete de couro/);
    assert.match(prompt,/Sem camiseta de malha moderna/);
    assert.doesNotMatch(prompt,/Camiseta amarela da foto/);
  }
  assert.deepEqual(calls.map(call=>call.quality),['high','medium']);
});

test('roteiro com contagem incorreta é refeito e uma revisão inválida conserva a primeira versão válida',async()=>{
  const wrong={...plan,pages:plan.pages.slice(0,3)};
  const firstValid={...plan,cast:plan.cast.map(person=>({...person,name:'Nome alterado pelo modelo'}))};
  const calls=[];
  const engine=createEngine('test-key',async(url,options)=>{
    const {text}=JSON.parse(options.body);
    const {name,schema}=text.format;
    calls.push(name);
    if (name!=='whizpic_review') {
      assert.equal(schema.properties.pages.minItems,4);
      assert.equal(schema.properties.pages.maxItems,4);
      assert.equal(schema.properties.cast.minItems,2);
      assert.equal(schema.properties.cast.maxItems,2);
    }
    if (name==='whizpic_book_retry') return structured(firstValid);
    if (name==='whizpic_review') return structured({accepted:false,issues:[{page:2,issue:'Mostrar o mapa.'}]});
    return structured(wrong);
  });
  const result=await engine.plan(brief,()=>{});
  assert.deepEqual(calls,['whizpic_book','whizpic_book_retry','whizpic_review','whizpic_revision']);
  assert.equal(result.plan.pages.length,4);
  assert.deepEqual(result.plan.cast.map(person=>person.name),['Lia','Davi']);
  assert.deepEqual(result.editorNotes,[{page:2,issue:'Mostrar o mapa.'}]);
});

test('a idade exata orienta escrita e revisão sem quebrar briefings antigos',async()=>{
  assert.equal(validateBrief(brief).readingAge,null);
  assert.throws(()=>validateBrief({...brief,readingAge:5}),/idade de leitura/);
  const engine=createEngine('test-key',async (url,options)=>{
    const request=JSON.parse(options.body);
    const input=JSON.parse(request.input[0].content[0].text);
    if (request.text.format.name==='whizpic_review') {
      assert.equal(input.brief.readingAge,5);
      assert.match(request.instructions,/palavras difíceis/);
      return structured({accepted:true,issues:[]});
    }
    assert.equal(input.readingAge,5);
    assert.match(request.instructions,/voz alta/);
    return structured(plan);
  });
  await engine.plan({...brief,audience:'2–5',readingAge:'5'},()=>{});
});

test('a gravação usa transcrição em português e valida o formato',async()=>{
  const engine=createEngine('test-key',async (url,options)=>{
    assert.match(url,/\/audio\/transcriptions$/);
    assert.equal(options.body.get('language'),'pt');
    assert.equal(options.body.get('file').name,'fala.webm');
    assert.equal(await options.body.get('file').text(),'sample');
    return Response.json({text:'  Perto do rio.  '});
  });
  assert.deepEqual(await engine.audio({mime:'audio/webm',data:'c2FtcGxl'},()=>{}),{text:'Perto do rio.'});
  await assert.rejects(engine.audio({mime:'image/png',data:'c2FtcGxl'},()=>{}),/formato/);
});

test('a sessão Realtime faz a troca de SDP no servidor com a voz cedar e VAD',async()=>{
  const offer='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
  const answer='v=0\r\ns=mock\r\n';
  const engine=createEngine('test-key',async (url,options)=>{
    assert.match(url,/\/realtime\/calls$/);
    assert.equal(options.headers.Authorization,'Bearer test-key');
    assert.equal(options.body.get('sdp'),offer);
    const session=JSON.parse(options.body.get('session'));
    assert.equal(session.type,'realtime');
    assert.equal(session.audio.output.voice,'cedar');
    assert.equal(session.audio.input.transcription.language,'pt');
    assert.equal(session.audio.input.turn_detection.create_response,false);
    assert.equal(session.audio.input.turn_detection.type,'semantic_vad');
    assert.equal(session.audio.input.turn_detection.eagerness,'low');
    return new Response(answer);
  });
  assert.deepEqual(await engine.realtime({sdp:offer}),{sdp:answer});
  await assert.rejects(engine.realtime({sdp:'invalid'}),/preparar o áudio/);
});

test('a pergunta inicial é enviada ao sintetizador como texto a ser lido',async()=>{
  const text='Qual é o primeiro nome da criança e quantos anos ela tem?';
  const engine=createEngine('test-key',async (url,options)=>{
    assert.match(url,/\/audio\/speech$/);
    const body=JSON.parse(options.body);
    assert.equal(body.input,text);
    assert.equal(body.voice,'cedar');
    assert.match(body.instructions,/Não acrescente palavras nem responda/);
    return new Response(Buffer.from('sample'));
  });
  assert.deepEqual(await engine.speech({text}),{audio:'c2FtcGxl'});
});

test('publicação de coleções exige sessão administrativa e personalização usa o PDF ativo',async()=>{
  const dataDirectory=await mkdtemp(join(tmpdir(),'whizpic-catalog-'));
  const pdf=Buffer.from('%PDF-1.4\n%%EOF\n');
  const engine={plan:async(input,_update,source)=>({title:source.title,pdf:source.pdf.toString()})};
  const server=createPilotServer({studioSessions:true,adminCode:'catalog-test-admin',engine,dataDirectory});
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin=`http://127.0.0.1:${server.address().port}/api/`;
    const send=(path,body,cookie,method='POST')=>fetch(origin+path,{
      method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)
    });
    const record={title:'A estreia do Matheus',pdf:pdf.toString('base64'),active:true};
    assert.equal((await send('admin/collections',record)).status,401);
    const auth=await send('admin/session',{code:'catalog-test-admin'});
    const admin=auth.headers.get('set-cookie').split(';')[0];
    const created=await send('admin/collections',record,admin);
    assert.equal(created.status,201);
    const {id}=await created.json();
    assert.deepEqual(Buffer.from(await (await fetch(origin+'collections/'+id+'/pdf')).arrayBuffer()),pdf);
    const getGuest=async()=>((await fetch(origin+'pilot/status')).headers.get('set-cookie').split(';')[0]);
    const guest=await getGuest();
    const result=await send('pilot/plan',{...brief,collectionId:id},guest);
    assert.equal(result.status,202);
    const job='pilot/jobs/'+(await result.json()).id;
    assert.equal((await fetch(origin+job,{headers:{Cookie:await getGuest()}})).status,404);
    assert.equal((await (await fetch(origin+job,{headers:{Cookie:guest}})).json()).result.pdf,pdf.toString());
    assert.equal((await send('admin/collections/'+id,{active:false},admin,'PATCH')).status,200);
    assert.equal((await fetch(origin+'collections/'+id+'/pdf')).status,404);
    assert.equal((await send('pilot/plan',{...brief,collectionId:id},guest)).status,404);
  } finally {
    await new Promise(resolve=>server.close(resolve));
    await rm(dataDirectory,{recursive:true,force:true});
  }
});

test('a prévia oferece os dois estilos e aceita repetir um por vez',()=>{
  const input={consent:true,photo:image};
  assert.deepEqual(validatePreview(input).styles,['realista','3d']);
  assert.deepEqual(validatePreview({...input,styles:['3d']}).styles,['3d']);
  assert.throws(()=>validatePreview({...input,styles:['digital']}),/estilo válido/);
  assert.throws(()=>validateBrief({...brief,style:'digital'}),/opções do livro/);
  assert.throws(()=>validatePreview({...input,styles:['cartoon']}),/estilo válido/);
});

test('a ilustração e a revisão seguem o estilo escolhido, inclusive em projetos antigos',async()=>{
  for(const [style,description] of [['3d','animação 3D cinematográfica'],['cartoon','desenho cartoon 2D']]){
    let checked=false;
    const engine=createEngine('test-key', async(url,options)=>{
      if(url.endsWith('/images/edits')){
        const prompt=options.body.get('prompt');
        assert.ok(prompt.includes(description));
        assert.doesNotMatch(prompt,/Mantenha as proporções originais, a textura da pele e o rosto com aparência fotográfica/);
        return Response.json({data:[{b64_json:'/9j/2Q=='}]});
      }
      assert.ok(options.body.includes(description));
      assert.ok(options.body.includes(style==='3d'?'anatomia facial natural':'Aceite olhos e feições de desenho'));
      checked=true;
      return structured({issues:[],critical:false});
    });
    await engine.illustration({brief:{...brief,style},plan,index:0,anchor:image},()=>{});
    assert.equal(checked,true);
  }
});

test('prévias exigem autorização, respeitam cotas e ficam isoladas por sessão',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'whizpic-preview-'));
  const calls=[];
  const engine={preview:async(photo,style,signal)=>{
    calls.push(style);
    if(style==='realista')return image;
    return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)));
  }};
  const adminCode='local-test-preview';
  const server=createPilotServer({studioSessions:true,engine,hourlyLimit:3,dataDirectory:directory,adminCode});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port+'/api/pilot/';
    async function login(){
      const response=await fetch(base+'status');
      return {cookie:response.headers.get('set-cookie').split(';')[0],'Content-Type':'application/json'};
    }
    const owner=await login(),other=await login();
    const send=(patch={})=>fetch(base+'preview',{headers:owner,method:'POST',body:JSON.stringify({consent:true,photo:image,...patch})});
    assert.equal((await send({consent:false})).status,400);
    assert.equal((await send({styles:['3d','3d']})).status,400);
    assert.equal((await send({photo:'invalid'})).status,400);
    assert.deepEqual(calls,[]);
    const {id}=await (await send()).json();
    const path=base+'jobs/'+id;
    assert.equal((await fetch(path,{headers:other})).status,404);
    assert.equal((await fetch(path,{headers:other,method:'DELETE'})).status,404);
    const progress=await (await fetch(path,{headers:owner})).json();
    assert.equal(progress.state,'running');
    assert.equal(progress.preview.realista.image,image);
    assert.deepEqual((await (await fetch(path+'?seen=realista',{headers:owner})).json()).preview,{});
    assert.equal((await fetch(path,{headers:owner,method:'DELETE'})).status,200);
    assert.equal((await fetch(path,{headers:owner})).status,404);
    assert.equal((await send()).status,429);
    assert.deepEqual(calls.slice(0,2),['realista','3d']);
    // The dashboard waits for queued preview logs before the temp directory is removed.
    const auth=await fetch(new URL('../admin/session',base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:adminCode})});
    const cookie=auth.headers.get('set-cookie').split(';')[0];
    const report=await (await fetch(new URL('../admin/dashboard',base),{headers:{cookie}})).json();
    assert.equal(report.running,0);
    assert.equal(report.jobs.length,calls.length);
    assert.ok(!JSON.stringify(report.jobs).includes(image));
  }finally{
    await new Promise(resolve=>server.close(resolve));
    await rm(directory,{recursive:true,force:true,maxRetries:3});
  }
});

test('o guia 3D vem depois do elenco e dá lugar à capa nas próximas páginas',async()=>{
  const edits=[],reviews=[];
  const engine=createEngine('test-key',async (url,{body})=>{
    if(url.endsWith('/images/edits')){
      edits.push(body);
      return Response.json({data:[{b64_json:'/9j/2Q=='}]});
    }
    reviews.push(JSON.parse(body));
    return structured({issues:[],critical:false});
  });
  const book={brief:{...brief,style:'3d'},plan};
  await engine.illustration({...book,index:-1},()=>{});
  await engine.illustration({...book,index:0,anchor:image},()=>{});
  assert.equal(edits.length,2);
  for(const edit of edits) {
    assert.match(edit.get('prompt'), /proporções reais do rosto/);
    assert.match(edit.get('prompt'), /sem aumentar olhos ou cabeça/);
    assert.doesNotMatch(edit.get('prompt'), /olhos expressivos um pouco maiores/);
  }
  const cover=edits[0].getAll('image[]');
  assert.equal(cover.length,3);
  assert.equal(cover[2].type,'image/jpeg');
  assert.ok(cover[2].size>cover[0].size);
  assert.ok(edits[0].get('prompt').includes('3: guia de animação 3D'));
  assert.match(edits[1].get('prompt'),/referência de continuidade da capa/);
  assert.doesNotMatch(edits[1].get('prompt'),/guia de animação 3D/);
  assert.equal(edits[1].getAll('image[]').length,3);
  for (const review of reviews) {
    assert.match(review.instructions,/anatomia facial natural/);
    assert.doesNotMatch(review.instructions,/Aceite olhos e feições de desenho/);
    assert.equal(review.input[0].content.filter(item=>item.type==='input_image').length,3);
  }
});
