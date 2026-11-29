import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEngine,validateBrief} from './engine.mjs';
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
      case 'whizpic_review': return structured({accepted:false,issues:[{page:1,issue:'Use o mapa na ação.'}]});
      case 'whizpic_revision': return structured(fixed);
    }
  });
  const result=await engine.plan(brief,()=>{});
  assert.equal(result.plan.pages[0].body,fixed.pages[0].body);
  assert.equal(calls[0].input[0].content.filter(item=>item.type==='input_image').length,2);
  assert.match(calls[2].input[0].content.at(-1).text,/Use o mapa na ação/);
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
