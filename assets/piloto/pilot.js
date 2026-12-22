import {artStyles,preferredStyle} from './styles.js';
import {filePicker} from './upload.js';
import {mountReader} from '../../reader.js';
import {composeCover} from './cover.js';
import {bookPDF} from './book-pdf.js';
import {dictation} from './voice.js';
import {openInterview} from './interview.js';

export async function mountPilot(root, {draftKey='current', collection, admin=false, publish}={}) {
const editor = root.querySelector('#editor');
const stepsNode = root.querySelector('#steps');
const summary = root.querySelector('#summary');
const message = root.querySelector('#message');
const cropDialog=root.querySelector('#crop-dialog');
const cropForm=root.querySelector('#crop-form');
const cropCanvas=root.querySelector('#crop-preview');
let cropping;
const labels = [
  ['Universo','<circle cx="12" cy="12" r="8"/><path d="M4 12h16m-8-8a13 13 0 0 1 0 16 13 13 0 0 1 0-16Z"/>'],
  ['Elenco','<circle cx="9" cy="8" r="3"/><path d="M3 19v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1m1-14a3 3 0 0 1 0 6m6 8v-1a5 5 0 0 0-4-5"/>'],
  ['Enredo','<path d="M4 4h12a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V4zm4 5h6m-6 4h6"/>'],
  ['Bancada','<path d="M12 2l2.1 6.4L20.5 11l-6.4 2.6L12 20l-2.1-6.4L3.5 11l6.4-2.6L12 2Zm7 14v5m-2.5-2.5h5"/>'],
  ['Livro','<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v14"/>']
];
const sections = [
  ['Que mundo vamos criar?','Comece pelo universo. Você ajusta a idade e o estilo aqui mesmo.'],
  ['Quem vive a história?','Defina até duas personagens. Cada uma tem suas próprias referências e um papel na aventura.'],
  ['Como começa a aventura?','Escreva sua ideia ou escolha um começo para adaptar.'],
  ['O livro ganha forma','O estúdio cria a capa, usa essa referência no miolo e confere cada cena.'],
  ['Seu livro','Folheie as páginas prontas e salve uma cópia em PDF.']
];
const fields = [
  ['heading','Título da página',100],['body','Texto do livro',620],
  ['setting','Cenário',240],['time','Momento e luz',220],['action','Ação',260],
  ['emotion','Reação da personagem',260],['wardrobe','Traje',260],
  ['continuity','Continuidade de objetos e detalhes',330],['framing','Enquadramento',240]
];
const newPerson = () => ({name:'',description:'',wardrobe:'',trait:'',photos:[]});
const emptyDraft = () => ({
  step:collection?1:0,brief:{title:collection?.title||'',theme:'Aventura',audience:'6–10',tone:'Infantil',style:admin?'realista':preferredStyle(),count:4,
    premise:collection?`Personalizar a aventura da Coleção WhizPic: ${collection.title}. Preserve o enredo e o desfecho do livro original.`:'',object:'',habit:'',message:'',consent:false,characters:[newPerson()]},
  plan:null,images:{},approved:{},stale:{},reviews:{},pending:null,sourceDirty:false,editorNotes:[],auto:false,assembly:false,assemblyPage:-1,replacePlan:false,reviewStory:true,storyApproved:false
});
let draft = emptyDraft();
let busy = false;
let connection = 'checking';
let saveTimer;
let noticeTimer;
let selectedImage=-1;
let progressText='';
let composedCover;
let writtenPage;
const motion=matchMedia('(prefers-reduced-motion: reduce)');

const database = new Promise((resolve,reject) => {
  const request = indexedDB.open('whizpic-pilot',1);
  request.onupgradeneeded = () => request.result.createObjectStore('project');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function load() {
  const db = await database;
  return new Promise((resolve,reject)=>{
    const request = db.transaction('project').objectStore('project').get(draftKey);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function persist() {
  clearTimeout(saveTimer);
  try {
    const db = await database;
    await new Promise((resolve,reject)=>{
      const transaction = db.transaction('project','readwrite');
      transaction.objectStore('project').put(draft,draftKey);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch { notice('O navegador não conseguiu salvar o rascunho.',true); }
}
const schedule = () => { clearTimeout(saveTimer); saveTimer=setTimeout(persist,160); };
function notice(text,error=false,lasting=false) {
  clearTimeout(noticeTimer);
  message.textContent=text;
  message.dataset.error=String(error);
  if (text && !lasting) noticeTimer=setTimeout(()=>{message.textContent='';},6500);
}

const esc = value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const button = (action,text,{secondary=false,disabled=false}={}) =>
  `<button type="button" class="btn ${secondary?'secondary':''}" data-action="${action}" ${disabled?'disabled':''}>${text}</button>`;
const input = (name,label,value,limit,attributes='') =>
  `<label>${label}<input data-brief="${name}" maxlength="${limit}" value="${esc(value)}" ${attributes}></label>`;
const select = (name,label,value,values) =>
  `<label>${label}<select data-brief="${name}">${values.map(([key,desc])=>
    `<option value="${esc(key)}" ${String(value)===String(key)?'selected':''}>${esc(desc)}</option>`).join('')}</select></label>`;
const validCover = () => Boolean(draft.images[-1] && !draft.stale[-1]);
const indices = () => [-1,...Array.from({length:draft.brief.count},(_,index)=>index)];
const finished = () => Boolean(draft.plan && !draft.sourceDirty && indices().every(index=>draft.images[index] && !draft.stale[index]));
const approvedBook = () => finished() && indices().every(index=>draft.approved[index]);
const maxStep = () => finished() ? 4 : draft.auto || (draft.plan && !draft.sourceDirty) ? 3 : 2;
const hasPhoto = () => draft.brief.characters.some(person=>person.photos.length>0);

const themes = [
  ['Aventura','Dragões e travessias','/assets/piloto/universos/aventura.webp'],['Fantasia','Um mundo encantado','/assets/piloto/universos/fantasia.webp'],
  ['Natal','Uma noite cheia de luz','/assets/piloto/universos/natal.webp'],['Mistério','Siga uma pista','/assets/piloto/universos/misterio.webp'],
  ['Cotidiano','⌂'],['Natureza','❋'],['Educativo','✎'],['Vikings','◇']
];
const choices=(field, values, current, visuals=false)=>`<div class="creative-choices ${visuals?'visual-choices':''}">${values.map(([value,label,description,art])=>
  `<button type="button" data-action="choice" data-choice-field="${field}" data-value="${esc(value)}" aria-pressed="${String(value)===String(current)}">
    ${art?`<img src="${art}" alt="">`:''}<span><strong>${label}</strong>${description?`<small>${description}</small>`:''}</span></button>`).join('')}</div>`;

function coverWithTitle() {
  const raw=draft.images[-1];
  const title=draft.plan?.title||draft.brief.title||'Uma história WhizPic';
  if (!composedCover || composedCover.raw!==raw || composedCover.title!==title) {
    composedCover={raw,title,image:composeCover(raw,title)};
    composedCover.image.catch(()=>{});
  }
  return composedCover.image;
}

function stylePicker(){
  return `<fieldset class="creative-field"><legend>Estilo da ilustração</legend>
    <div class="style-picker">${choices('style',artStyles.map(({id,label,description})=>
      [id,label,description,'/assets/piloto/face-'+id+'.webp']),draft.brief.style)}</div>
  </fieldset>`;
}

function basic() {
  const b=draft.brief;
  return `<div class="pilot-form">
    <fieldset class="creative-field"><legend>Escolha um universo</legend>
    ${choices('theme',themes.slice(0,4).map(([name,description,art])=>[name,name,description,art]),b.theme,true)}
    ${choices('theme',themes.slice(4).map(([name,icon])=>[name,`${icon} ${name}`]),b.theme)}</fieldset>
    ${stylePicker()}
    <div class="pilot-grid">
      ${select('readingAge','Idade de leitura',b.readingAge??'',[['','Usar faixa etária'],...Array.from({length:9},(_,index)=>[index+2,`${index+2} anos`])])}
      ${select('audience','Para quem é o livro?',b.audience,[['2–5','2 a 5 anos'],['6–10','6 a 10 anos']])}
      ${select('count','Tamanho do livro',b.count,[[4,'4 páginas + capa'],[6,'6 páginas + capa']])}
    </div>
    <details class="creative-details"><summary>Título e linguagem</summary><div class="pilot-form">
      ${input('title','Título do livro <small>Opcional. A IA pode sugerir um.</small>',b.title,90,'placeholder="Ex. O mistério da estação azul"')}
      ${select('tone','Linguagem',b.tone,[['Infantil','Infantil'],['Poética','Poética'],['Educativa','Educativa']])}
    </div></details>
  </div>`;
}

function references() {
  return `<div class="pilot-form">${collection?stylePicker():''}${draft.brief.characters.map((person,index)=>`<fieldset class="pilot-character">
    <legend>Personagem ${index+1}</legend>
    <label>Nome <input data-person="${index}" data-field="name" maxlength="45" value="${esc(person.name)}" placeholder="Ex. Nina"></label>
    <label>Traços do rosto e do cabelo <small>Opcional quando há foto</small><textarea data-person="${index}" data-field="description" rows="2" maxlength="320" placeholder="Ex. Cachos curtos, olhos castanhos e sardas.">${esc(person.description)}</textarea></label>
    <label>Figurino da história <small>Opcional. Sem preferência, o estúdio desenha o traje para cada cena.</small><input data-person="${index}" data-field="wardrobe" maxlength="200" value="${esc(person.wardrobe)}" placeholder="Ex. Túnica de linho, colete de couro e botas numa vila de dragões."></label>
    <label>O que essa criança faz muito bem?<input data-person="${index}" data-field="trait" maxlength="130" value="${esc(person.trait)}" placeholder="Ex. Desenha mapas de todos os caminhos"></label>
    <label>Adicionar referências <small>Até 2 por personagem. Use boa luz e deixe o cabelo visível. Se tiver uma segunda foto, prefira uma expressão neutra em outro ângulo.</small>${filePicker(`data-photos="${index}" accept="image/jpeg,image/png,image/webp" multiple ${person.photos.length===2?'disabled':''}`)}</label>
    <div class="reference-list">${person.photos.map((photo,p)=>`<div class="reference-item"><img src="${esc(photo.url)}" alt="Referência ${p+1} da personagem ${index+1}">
      <p>${photo.width} × ${photo.height}px · ${esc(photo.note)}</p>
      <button type="button" class="text-link" data-action="crop-photo" data-person-index="${index}" data-photo-index="${p}">Recortar rosto</button>
      <button type="button" class="text-link" data-action="remove-photo" data-person-index="${index}" data-photo-index="${p}">Remover foto</button></div>`).join('')}</div>
    ${index?button('remove-person','Remover segunda personagem',{secondary:true}):''}
  </fieldset>`).join('')}
  ${draft.brief.characters.length<2?button('add-person','+ Adicionar segunda personagem',{secondary:true}):''}
  ${hasPhoto()?`<label class="inline-check"><input data-brief="consent" type="checkbox" ${draft.brief.consent?'checked':''}> Autorizo o envio dessas referências para geração deste livro e confirmo que sou responsável ou tenho autorização do responsável.</label>`:''}
  <p class="hint">O piloto salva referências no navegador. Ao gerar, elas são enviadas ao provedor de IA para processar o pedido. Você pode removê-las a qualquer momento.</p></div>`;
}

function storyPlan() {
  if (!draft.plan) return '';
  const plan=draft.plan;
  const cover=typeof plan.cover==='object'?plan.cover:null;
  return `<div class="pilot-plan-head">
      <h3>${esc(plan.title)}</h3><p>${esc(plan.synopsis)}</p><p><strong>Direção visual</strong> · ${esc(plan.styleGuide)}</p>
      ${plan.cast.map(person=>`<p><strong>${esc(person.name)}</strong> · ${esc(person.role)}. ${esc(person.signature)}</p>`).join('')}
      ${draft.editorNotes.length?`<details><summary>Apontamentos da revisão da IA</summary><ul>${draft.editorNotes.map(entry=>`<li>${entry.page>0?'Página '+Number(entry.page)+' · ':''}${esc(entry.issue)}</li>`).join('')}</ul></details>`:''}
    </div>
    <div class="pilot-plan">${cover?`<details><summary>Direção da capa</summary>
      <div class="pilot-form">${fields.slice(2).map(([name,label,limit])=>`<label>${label}<textarea data-cover="${name}" rows="2" maxlength="${limit}">${esc(cover[name])}</textarea></label>`).join('')}</div></details>`:''}${plan.pages.map((page,index)=>`<details ${index===0?'open':''}><summary>${index+1}. <span data-heading="${index}">${esc(page.heading)}</span></summary>
      <div class="pilot-form">${fields.map(([name,label,limit])=>`<label>${label}<textarea data-scene="${index}" data-field="${name}" rows="${name==='body'?3:2}" maxlength="${limit}">${esc(page[name])}</textarea></label>`).join('')}</div>
      </details>`).join('')}</div>`;
}

const starters = [
  ['object','✧','Um objeto fora do lugar','encontra um objeto perdido num lugar familiar. O objeto tem uma pista sobre quem o deixou ali, mas a primeira hipótese leva a um lugar inesperado.'],
  ['place','◎','Um lugar que mudou','chega a um lugar conhecido e percebe que algo importante mudou. Para descobrir o que aconteceu, precisa ouvir alguém que costuma passar despercebido.'],
  ['choice','◇','Uma escolha importante','precisa decidir entre completar um plano que preparou há dias ou ajudar alguém a terminar algo importante. A escolha faz a aventura tomar outro rumo.']
];

function story() {
  const b=draft.brief;
  return `<div class="pilot-form">
    <div class="creative-choices story-starters">${starters.map(([id,icon,label])=>`<button type="button" data-action="starter" data-value="${id}"><span class="starter-icon" aria-hidden="true">${icon}</span><strong>${label}</strong></button>`).join('')}</div>
    <label>Sua ideia <small>Inclua o lugar, o que muda e uma decisão da criança. Mínimo de 50 caracteres.</small><textarea data-brief="premise" rows="4" maxlength="2400" placeholder="Ex. A árvore de Natal da praça se apaga. Duas crianças decidem acender suas próprias estrelas de papel…">${esc(b.premise)}</textarea></label>
    <details class="creative-details"><summary>Detalhes que só essa criança teria</summary><div class="pilot-form">
    <div class="pilot-grid">
      ${input('object','Objeto querido',b.object,130,'placeholder="Ex. um coelho de pano"')}
      ${input('habit','Jeitinho ou frase',b.habit,180,'placeholder="Ex. conta até três antes de tentar"')}
    </div>
    ${input('message','Tema que quer transmitir',b.message,180,'placeholder="Ex. pedir ajuda também é coragem"')}
    </div></details>
  </div>
  ${draft.plan?`<details class="creative-details saved-script"><summary>Ver e editar roteiro atual</summary><div>${storyPlan()}</div></details>`:''}
  <div class="pilot-actions">
    ${button('automatic',draft.plan&&!draft.sourceDirty?(finished()?'Abrir livro':'Criar livro completo'):'Criar meu livro',{disabled:busy||connection!=='ready'})}
    ${button('plan',draft.plan?'Atualizar só o roteiro':'Prévia de roteiro',{secondary:true,disabled:busy||connection!=='ready'})}
    ${button('back','Voltar ao elenco',{secondary:true,disabled:busy})}
  </div>
  ${!finished()?'<p class="hint">A geração usa créditos, incluindo uma nova tentativa quando a conferência detectar um desvio importante.</p>':''}`;
}

function magicBook() {
  const index=draft.assemblyPage??-1;
  const page=index>=0?draft.plan?.pages[index]:null;
  const image=draft.replacePlan?null:page?draft.images[index]:validCover()?draft.images[-1]:null;
  const awaiting=validCover()&&!draft.approved[-1]&&!busy;
  const count=draft.replacePlan?0:indices().filter(i=>draft.images[i]&&!draft.stale[i]).length;
  const total=draft.brief.count+1;
  const review=draft.reviews[-1];
  const caption=page?`Página ${index+1} de ${draft.brief.count}`:'Capa';
  const title=draft.plan?.title || draft.brief.title || 'Uma história WhizPic';
  let status='O roteiro e a capa são preparados juntos.';
  if (awaiting) status='Aprovar a capa abre a primeira página e inicia o miolo.';
  else if (page) status='O texto e a ilustração ganham forma na página.';
  return `<section class="magic-stage" aria-label="Livro em criação">
    <div class="magic-top"><span>${caption}</span><strong>${count} / ${total} peças prontas</strong></div>
    <div class="magic-book ${page?'magic-open':'magic-closed'}" data-assembling="${busy}">
      ${page?`<div class="magic-sheet">
        <div class="magic-art">${image?`<img class="magic-reveal" src="${esc(image)}" alt="Ilustração de ${esc(page.heading)}">`:`<div class="magic-sparks" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span></div>`}</div>
        <div class="magic-text"><h3>${esc(page.heading)}</h3><p aria-label="${esc(page.body)}"><span data-magic-write aria-hidden="true">${esc(page.body)}</span></p></div>
      </div>`:`<div class="magic-cover">${image?`<img src="${esc(image)}" data-composed-cover alt="${esc(title)}">`:
        `<div class="magic-cover-blank"><span class="magic-emblem" aria-hidden="true">✦</span><strong>${esc(title)}</strong></div>`}</div>`}
    </div>
    <progress value="${count}" max="${total}" aria-label="Progresso da criação"></progress>
    <p id="work-status" role="status">${esc(progressText||status)}</p>
  </section>
  ${awaiting?`<div class="pilot-actions magic-decision">${button('approve-cover','Aprovar capa e abrir o livro →',{disabled:connection!=='ready'})}</div>
    ${review===null||review?.length?`<p class="hint">${review===null?'Conferência automática indisponível. Confira a capa antes de aprovar.':esc(review.join(' · '))}</p>`:''}
    <details class="creative-details magic-adjust"><summary>Ajustar a capa</summary><div class="pilot-form">
    <label>O que precisa mudar?<textarea data-feedback="-1" rows="2" maxlength="500" placeholder="Ex. Túnica de lã, botas e olhar surpreso para o dragão"></textarea></label>
    <button class="btn small secondary" type="button" data-action="illustrate" data-index="-1" ${connection!=='ready'?'disabled':''}>Refazer capa</button></div></details>`
  :!busy?`<div class="pilot-actions">${button('automatic','Continuar criação',{disabled:connection!=='ready'})}</div>`:''}`;
}

function animateWriting() {
  const element=editor.querySelector('[data-magic-write]');
  if (!element) { writtenPage=undefined; return; }
  const text=element.textContent;
  const page=draft.assemblyPage;
  if (motion.matches || writtenPage===page) return;
  writtenPage=page;
  const letters=Array.from(text);
  element.textContent='';
  let started;
  const duration=Math.min(1250,letters.length*10);
  function frame(now) {
    if (!element.isConnected) return;
    started??=now;
    const count=Math.ceil((now-started)*letters.length/Math.max(1,duration));
    element.textContent=letters.slice(0,count).join('');
    if (count<letters.length) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function illustrations() {
  if (awaitingStoryApproval()) {
    return `<div class="work-progress"><strong>Confira o roteiro antes de ilustrar</strong>
      <p>Leia a história e ajuste o que precisar. A capa começa depois da sua aprovação.</p></div>
      ${storyPlan()}
      <div class="pilot-actions">${button('approve-story','Aprovar roteiro e criar capa',{disabled:busy||connection!=='ready'})}
      ${button('back','Voltar ao briefing',{secondary:true,disabled:busy})}</div>`;
  }
  if (draft.assembly) return magicBook();
  const total=draft.brief.count+1;
  const count=indices().filter(index=>draft.images[index]&&!draft.stale[index]).length;
  const index=selectedImage;
  const image=draft.images[index];
  const page=index<0?null:draft.plan?.pages[index];
  const review=draft.reviews[index];
  const title=index<0?'Capa':page?.heading||`Página ${index+1}`;
  const state=draft.stale[index]?'Direção alterada':draft.approved[index]?'Aprovada':image?'Pronta para revisão':'Aguardando geração';
  const hasPlan=Boolean(draft.plan&&!draft.sourceDirty);
  const thumbnails=indices().map(i=>`<button type="button" class="film-item" data-action="select-image" data-index="${i}" aria-pressed="${i===index}" aria-label="${i<0?'Capa':`Página ${i+1}`}" title="${i<0?'Capa':`Página ${i+1}`}">
    ${draft.images[i]?`<img src="${esc(draft.images[i])}" alt="">`:`<span class="film-placeholder" aria-hidden="true">${i<0?'✦':i+1}</span>`}
    <span>${i<0?'Capa':i+1}${draft.approved[i]?' ✓':''}</span></button>`).join('');
  return `<div class="work-progress"><div><strong>${esc(draft.plan?.title||draft.brief.title||'Preparando a história')}</strong><span>${count} / ${total} imagens</span></div>
    <progress max="${total}" value="${count}" aria-label="Ilustrações prontas"></progress>
    <p id="work-status" role="status">${esc(progressText||(finished()?'Livro pronto para folhear.':'A capa é usada como referência visual para as páginas.'))}</p></div>
    <nav class="filmstrip" aria-label="Capa e páginas">${thumbnails}</nav>
    <div class="work-preview">
      <div class="work-image">${image?`<img src="${esc(image)}" ${index<0?'data-composed-cover':''} alt="${index<0?esc(draft.plan?.title||title):'Ilustração de '+esc(title)}">`:
        `<div class="work-placeholder" data-working="${busy}"><span aria-hidden="true">✦</span><p>${busy?'Criando seu livro':esc(state)}</p></div>`}</div>
      <div class="work-detail"><h3>${esc(title)}</h3><p>${esc(state)}</p>
      ${page?`<details><summary>Ler esta página</summary><p>${esc(page.body)}</p></details>`:''}
      ${image&&!draft.stale[index]?`<details class="visual-notes"><summary>Conferência visual</summary>${review?.length
        ?`<ul>${review.map(issue=>`<li>${esc(issue)}</li>`).join('')}</ul>`
        :`<p>${review?'Nenhuma divergência foi sinalizada. Confira a imagem antes de aprovar.':'Conferência automática indisponível.'}</p>`}</details>`:''}
      ${image?`<details><summary>Ajustar esta imagem</summary><label class="hint">O que deve mudar? <textarea data-feedback="${index}" rows="2" maxlength="500" placeholder="Ex. Manter o casaco azul"></textarea></label>
      ${`<button class="btn small secondary" type="button" data-action="illustrate" data-index="${index}" ${busy||connection!=='ready'||!hasPlan?'disabled':''}>Refazer cena</button>`}</details>`:''}
      ${image&&!draft.stale[index]?`<button class="text-link" type="button" data-action="approve" data-index="${index}" ${busy?'disabled':''}>${draft.approved[index]?'Desmarcar aprovação':'Aprovar imagem'}</button>`:''}
    </div></div>
    ${!finished()&&!busy?`<div class="pilot-actions">${button('automatic',count?'Continuar criação':'Criar livro completo',{disabled:connection!=='ready'})}</div>`:''}`;
}

function finalBook() {
  if (!finished()) return '<p>Complete as ilustrações para abrir o livro.</p>';
  const approved=approvedBook();
  const issues=indices().filter(index=>draft.reviews[index]?.length).length;
  const unchecked=indices().filter(index=>draft.reviews[index]===null).length;
  return `<div class="pilot-review" id="pilot-reader"></div>
    <div class="pilot-actions">${button('print','Baixar livro em PDF')} ${admin?button('publish-collection','Salvar na coleção',{secondary:true,disabled:busy}):''}
    ${approved?'':button('approve-all','Aprovar livro',{secondary:true})}
    ${button('back','Revisar cenas',{secondary:true})}</div>
    <details class="creative-details magic-adjust"><summary>Gerar uma nova versão</summary>
      <div class="pilot-actions">${button('rebuild','Refazer com o mesmo briefing',{secondary:true,disabled:connection!=='ready'})}</div></details>
    ${unchecked&&!approved?`<p class="hint">A conferência automática ficou indisponível em ${unchecked} ${unchecked===1?'imagem':'imagens'}. Confira na bancada antes de aprovar.</p>`:''}
    <p class="hint">${approved?'Todas as imagens foram aprovadas neste navegador.':
      issues?`A conferência sinalizou ${issues} ${issues===1?'imagem':'imagens'} para revisão. Você pode abrir a bancada e conferir antes de aprovar.`:'A aprovação registra o aceite do livro neste navegador.'}</p>`;
}

function renderSummary() {
  const ready=connection==='ready';
  summary.innerHTML=`<h3>Seu projeto</h3><dl><dt>Título</dt><dd>${esc(draft.plan?.title||draft.brief.title||'Em definição')}</dd><dt>Páginas</dt><dd>${draft.brief.count} + capa</dd><dt>Elenco</dt><dd>${draft.brief.characters.length}</dd><dt>Arte</dt><dd>${artStyles.find(s=>s.id===draft.brief.style)?.label || (draft.brief.style==='cartoon'?'Cartoon (anterior)':'Ilustrado')}</dd></dl>
    <div class="connection" data-ready="${ready}"><strong>${ready?'Motor conectado':connection==='checking'?'Verificando o motor':'Motor indisponível neste endereço'}</strong>
    <p>${ready?'Texto e imagens são gerados sob demanda.':connection==='checking'?'Aguarde um instante.':'Você pode preencher o briefing e folhear um livro de exemplo.'}</p></div>
    <a class="text-link prototype-link" href="/assets/natal/">Ver exemplo de livro finalizado →</a>
    ${button('reset','Limpar rascunho',{secondary:true,disabled:busy||Boolean(draft.pending)})}`;
}

let interview;
let creationError='';
const editorHome=document.createComment('Local do editor no estúdio');
const messageHome=document.createComment('Local dos avisos do estúdio');
editor.before(editorHome);
message.before(messageHome);

function awaitingStoryApproval() {
  return draft.reviewStory && !draft.storyApproved && draft.plan && !draft.sourceDirty && !draft.replacePlan;
}

function narrateCreation() {
  if (!interview) return;
  const title=draft.plan?.title;
  const index=draft.assemblyPage ?? -1;
  if (creationError) return interview.update('error:'+creationError,'A criação pausou. '+creationError);
  if (finished() && draft.step===4) return interview.update('done','O livro está pronto! Agora vocês já podem folhear a história e baixar o PDF.');
  if (!title || draft.sourceDirty || draft.replacePlan) {
    return interview.update('plan','Vou transformar a ideia que combinamos em uma história e planejar o que vai aparecer nas ilustrações.');
  }
  if (awaitingStoryApproval()) return interview.update('story-ready','O roteiro está pronto. Confira se a história está como você imaginou. Quando aprovar, eu começo a capa.');
  if (index<0) {
    if (validCover() && !busy) return interview.update('cover-ready','A capa está pronta. Dê uma olhada e, se gostar, aprove para abrir a primeira página.');
    const cover=draft.plan.cover;
    const scene=typeof cover==='object'?(cover.action || cover.setting):cover;
    return interview.update('cover','Estou criando a capa de '+title+'. A ideia para a imagem é: '+briefScene(scene));
  }
  const page=draft.plan.pages[index];
  if (page) {
    const number=index+1;
    const ready=draft.images[index] && !draft.stale[index];
    return interview.update('page-'+index+(ready?'-ready':''),ready
      ? `A página ${number} está pronta. Aqui está a cena que acabamos de ilustrar.`
      : `Virei para a página ${number}, ${page.heading}. Agora estou ilustrando esta ação: ${briefScene(page.action || page.setting)}`);
  }
}

function briefScene(text) {
  if (!text?.trim()) return 'a cena principal da aventura.';
  const first=text.trim().split(/(?<=[.!?])\s/)[0];
  return first.length<=155?first:first.slice(0,155).replace(/\s+\S*$/,'')+'…';
}

function render() {
  const step=draft.step;
  const [title,description]=sections[step];
  stepsNode.innerHTML=labels.map(([label,icon],index)=>`<li><button type="button" data-action="step" data-step="${index}" ${index===step?'aria-current="step"':''} ${busy||index>maxStep()?'disabled':''}><span aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></span>${label}</button></li>`).join('');
  const pending=draft.pending&&!busy?'<div class="pilot-actions">'+button('resume','Retomar tarefa pendente',{disabled:connection!=='ready'})+'</div>':'';
  editor.querySelectorAll('.voice-tools').forEach(row=>row.dispatchEvent(new Event('stop-dictation')));
  editor.innerHTML=`<h2 id="step-title" tabindex="-1">${title}</h2><p class="pilot-lead">${description}</p>
    ${[0,2].includes(step)?`<div class="voice-entry">${button('interview','Criar com a assistente de voz',{secondary:true,disabled:busy||connection!=='ready'})}</div>`:''}
    ${[basic,references,story,illustrations,finalBook][step]()}
    ${pending}
    ${step!==2&&step<4&&!(step===3&&draft.assembly)?`<div class="pilot-actions">${step?button('back','← Voltar',{secondary:true,disabled:busy}):''}
    ${button('next',step===3?'Folhear meu livro →':'Continuar →',{disabled:busy||(step===3&&!finished())})}
    </div>`:''}`;
  renderSummary();
  const coverPreview=editor.querySelector('[data-composed-cover]');
  animateWriting();
  if (coverPreview) coverWithTitle().then(url=>{ if(coverPreview.isConnected) coverPreview.src=url; }).catch(()=>{});
  if (!busy && connection==='ready') {
    editor.querySelectorAll('textarea,input[data-brief=object],input[data-brief=habit],input[data-brief=message]').forEach(field=>{
      field.closest('label')?.after(dictation(field,voiceRequest));
    });
  }
  if (busy) editor.querySelectorAll('input,textarea,select,button:not([data-action=select-image])').forEach(control=>{control.disabled=true;});
  narrateCreation();
  if (step===4 && finished()) {
    const pages=draft.plan.pages.map((page,index)=>({title:page.heading,body:page.body,image:draft.images[index],alt:page.setting}));
    const host=root.querySelector('#pilot-reader');
    const book={title:draft.plan.title,coverArt:draft.images[-1],
      spreads:Array.from({length:pages.length/2},(_,index)=>pages.slice(index*2,index*2+2))};
    coverWithTitle().then(url=>{
      if(host.isConnected) mountReader(host,{...book,coverArt:url,coverTypeset:true});
    }).catch(()=>{ if(host.isConnected) mountReader(host,book); });
  }
}

async function connect() {
  connection='checking';
  renderSummary();
  try {
    const status=await fetch('/api/pilot/status',{cache:'no-store'});
    connection=status.ok?'ready':'offline';
  } catch { connection='offline'; }
  render();
}

function changeSource() {
  if (draft.plan) draft.sourceDirty=true;
  schedule();
}

async function setStep(step) {
  if (busy || step<0 || step>maxStep()) return;
  if (step>=1 && !draft.brief.theme) return notice('Escolha um tema.',true);
  if (step>=2 && draft.brief.characters.some(person=>!person.name.trim())) return notice('Preencha o nome de cada personagem.',true);
  draft.step=step;
  await persist();
  render();
  const heading=root.querySelector('#step-title');
  heading.scrollIntoView({block:'nearest'});
  heading.focus({preventScroll:true});
}

async function compress(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>10*1024*1024) {
    throw new Error('Use JPEG, PNG ou WebP de até 10 MB.');
  }
  const bitmap=await createImageBitmap(file);
  try {
    if (Math.min(bitmap.width,bitmap.height)<160) throw new Error('Use uma foto maior, com pelo menos 160 pixels no lado menor.');
    const ratio=Math.min(1,1000/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(bitmap.width*ratio);
    canvas.height=Math.round(bitmap.height*ratio);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    let sum=0;
    for (let i=0;i<pixels.length;i+=64) sum+=(pixels[i]*.21+pixels[i+1]*.72+pixels[i+2]*.07);
    const luma=sum/Math.ceil(pixels.length/64);
    const note=luma<56?'Foto escura. Vale trocar por uma com mais luz.':Math.min(bitmap.width,bitmap.height)<400?'Baixa resolução. Confira a nitidez.':'Arquivo legível. Confira se o rosto está de frente.';
    return {url:canvas.toDataURL('image/jpeg',.86),width:bitmap.width,height:bitmap.height,note};
  } finally { bitmap.close(); }
}

function drawCrop() {
  if (!cropping) return;
  const image=cropping.image;
  const options=new FormData(cropForm);
  const side=Math.min(image.naturalWidth,image.naturalHeight)*100/Number(options.get('zoom'));
  const x=(image.naturalWidth-side)*Number(options.get('x'))/100;
  const y=(image.naturalHeight-side)*Number(options.get('y'))/100;
  cropCanvas.getContext('2d').drawImage(image,x,y,side,side,0,0,cropCanvas.width,cropCanvas.height);
  cropping.options={zoom:options.get('zoom'),x:options.get('x'),y:options.get('y')};
}

async function openCrop(person,index) {
  const photo=person?.photos[index];
  if (!photo || cropDialog.open) return;
  try {
    const image=new Image();
    image.src=photo.original||photo.url;
    await image.decode();
    cropping={photo,image};
    cropForm.reset();
    for (const [name,value] of Object.entries(photo.crop||{})) cropForm.elements[name].value=value;
    drawCrop();
    cropDialog.showModal();
  } catch { notice('Não foi possível abrir a referência.',true); }
}

cropForm.addEventListener('input',drawCrop);
cropForm.addEventListener('submit',event=>{
  event.preventDefault();
  if (!cropping) return;
  const {photo,options}=cropping;
  photo.original ||= photo.url;
  photo.url=cropCanvas.toDataURL('image/jpeg',.94);
  photo.crop=options;
  photo.note='Recorte de rosto';
  changeSource();
  cropDialog.close();
  render();
});
cropDialog.addEventListener('close',()=>{cropping=null;});

function briefForAPI() {
  return {...draft.brief,...(collection?{collectionId:collection.id}:{}),characters:draft.brief.characters.map(({name,description,wardrobe,trait,photos})=>({name,description,wardrobe,trait,photos:photos.map(photo=>photo.url)}))};
}

function prerequisites() {
  const b=draft.brief;
  if (b.premise.trim().length<50) throw new Error('Conte a ideia em pelo menos 50 caracteres.');
  if (b.characters.some(p=>!p.name.trim())) throw new Error('Preencha o nome de cada personagem.');
  if (hasPhoto()&&!b.consent) throw new Error('Confirme a autorização do responsável na etapa de personagens.');
}

async function api(path,options={}) {
  const response=await fetch('/api/pilot/'+path,{...options,headers:{
    ...(options.body?{'Content-Type':'application/json'}:{})
  },cache:'no-store'});
  const payload=await response.json().catch(()=>({}));
  if (!response.ok) {
    if (response.status===401) connection='offline';
    throw Object.assign(new Error(payload.error||'Não foi possível acessar o motor.'),{status:response.status});
  }
  return payload;
}

async function voiceRequest(type,body,signal) {
  const response=await api(type,{method:'POST',body:JSON.stringify(body),signal});
  if (type==='realtime' || type==='speech') return response;
  const {id}=response;
  const path='jobs/'+id;
  for (let attempt=0;attempt<240;attempt++) {
    const job=await api(path);
    if (job.state!=='running') {
      await api(path,{method:'DELETE'}).catch(()=>{});
      if (job.state==='done') return job.result;
      throw new Error(job.error||'Não foi possível concluir esta etapa de voz.');
    }
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw new Error('A etapa de voz demorou demais. Tente novamente ou digite.');
}

async function applyResult(pending,result) {
  if (pending.type==='plan') {
    draft.plan=result.plan;
    draft.editorNotes=result.editorNotes || [];
    draft.storyApproved=false;
    draft.sourceDirty=false;
    draft.replacePlan=false;
    draft.images={};
    draft.approved={};
    draft.stale={};
    draft.reviews={};
    draft.step=draft.auto?3:2;
  } else {
    draft.images[pending.index]=result.image;
    draft.reviews[pending.index]=result.visualReview;
    if (pending.index===-1) draft.approved={};
    else delete draft.approved[pending.index];
    delete draft.stale[pending.index];
  }
  draft.pending=null;
  await persist();
}

async function polling() {
  const pending=draft.pending;
  if (!pending) return;
  const jobPath='jobs/'+pending.id;
  try {
    for (let attempt=0;attempt<170;attempt++) {
      const status=await api(jobPath);
      if (status.state==='done') {
        await applyResult(pending,status.result);
        await api(jobPath,{method:'DELETE'}).catch(()=>{});
        return;
      }
      if (status.state==='failed') {
        draft.pending=null;
        await persist();
        await api(jobPath,{method:'DELETE'}).catch(()=>{});
        throw new Error(status.error||'A geração não foi concluída.');
      }
      progressText=status.stage||'Processando…';
      const workStatus=root.querySelector('#work-status');
      if (workStatus) workStatus.textContent=progressText;
      else notice(progressText,false,true);
      await new Promise(resolve=>setTimeout(resolve,2500));
    }
    throw new Error('A tarefa ainda está em andamento. Use Retomar tarefa pendente.');
  } catch(error) {
    if (error.status===404) { draft.pending=null; await persist(); }
    throw error;
  }
}

async function run(type,index,feedback='') {
  if (draft.pending) { await polling(); return; }
  prerequisites();
  const brief=briefForAPI();
  let body=brief;
  if (type==='illustration') {
    const visualReference=async url=>url ? (await compress(await (await fetch(url)).blob())).url : undefined;
    body={brief,plan:draft.plan,index,feedback,
      anchor:index>=0?await visualReference(draft.images[-1]):undefined,
      continuityImage:index>0 && !draft.stale[index-1] && Array.isArray(draft.reviews[index-1]) && !draft.reviews[index-1].length
        ?await visualReference(draft.images[index-1]):undefined,
      previousImage:await visualReference(draft.images[index])};
  }
  const job=await api(type,{method:'POST',body:JSON.stringify(body)});
  draft.pending={id:job.id,type,index};
  await persist();
  await polling();
}

async function operation(task) {
  if (busy) return;
  busy=true;
  creationError='';
  render();
  notice(draft.step===3?'':'Enviando para a IA…',false,true);
  try {
    await task();
    notice(draft.assembly && validCover() && !draft.approved[-1] ? '' : 'Etapa concluída.');
  } catch(error) {
    creationError=error instanceof Error ? error.message : 'Não foi possível concluir a etapa.';
    notice(creationError,true);
  } finally {
    busy=false;
    progressText='';
    render();
  }
}

async function createCompleteBook() {
  prerequisites();
  draft.auto=true;
  draft.assembly=true;
  draft.step=3;
  const pending=draft.pending;
  if (pending?.type==='illustration') draft.assemblyPage=pending.index;
  else if (!draft.approved[-1] || draft.replacePlan) draft.assemblyPage=-1;
  progressText=validCover()?'Preparando a próxima página…':'Preparando o roteiro e a capa…';
  await persist();
  render();
  try {
    if (pending) await polling();
    if (!draft.plan || draft.sourceDirty || draft.replacePlan) await run('plan');
    if (awaitingStoryApproval()) return;
    if (!validCover()) {
      draft.assemblyPage=-1;
      progressText='Ilustrando a capa…';
      render();
      await run('illustration',-1);
    }
    if (!draft.approved[-1]) return;

    for (const index of indices().slice(1)) {
      if (draft.images[index] && !draft.stale[index]) continue;
      const turning=draft.assemblyPage!==index;
      draft.assemblyPage=index;
      progressText=`Criando a página ${index+1}…`;
      render();
      editor.querySelector('.magic-book')?.classList.toggle('magic-turn',turning);
      await run('illustration',index);
      progressText=`Página ${index+1} pronta.`;
      render();
      if (!motion.matches) await new Promise(resolve=>setTimeout(resolve,650));
    }
    if (finished()) {
      draft.assembly=false;
      draft.step=4;
    }
  } finally {
    draft.auto=Boolean(draft.pending);
    if (!draft.auto && draft.replacePlan) {
      draft.replacePlan=false;
      draft.assembly=false;
      draft.step=finished()?4:2;
    }
    if (!draft.auto && (!draft.plan || draft.sourceDirty)) {
      draft.assembly=false;
      draft.step=2;
    }
    await persist();
  }
}

async function downloadBook(button) {
  button.disabled=true;
  button.textContent='Montando o PDF…';
  try {
    const file=await bookPDF(draft.plan,draft.images);
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.href=url;
    link.download=draft.plan.title.replace(/[<>:"/\\|?*]/g,'-')+'.pdf';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  } catch {
    notice('Não foi possível montar o PDF. Tente novamente.',true);
  } finally {
    button.disabled=false;
    button.textContent='Baixar livro em PDF';
  }
}

editor.addEventListener('input',event=>{
  const field=event.target;
  if (field.dataset.brief!==undefined) {
    const name=field.dataset.brief;
    draft.brief[name]=field.type==='checkbox'?field.checked:name==='count'?Number(field.value):field.value;
    if (name==='readingAge' && field.value) {
      draft.brief.audience=Number(field.value)<=5?'2–5':'6–10';
      editor.querySelector('[data-brief=audience]').value=draft.brief.audience;
    }
    if (name==='audience' && draft.brief.readingAge && (Number(draft.brief.readingAge)<=5?'2–5':'6–10')!==field.value) {
      draft.brief.readingAge='';
      editor.querySelector('[data-brief=readingAge]').value='';
    }
    changeSource();
    renderSummaryUnlessTyping();
  }
  if (field.dataset.person!==undefined) {
    draft.brief.characters[Number(field.dataset.person)][field.dataset.field]=field.value;
    changeSource();
  }
  if (field.dataset.cover!==undefined && draft.plan && typeof draft.plan.cover==='object') {
    draft.plan.cover[field.dataset.cover]=field.value;
    if (draft.images[-1]) draft.stale[-1]=true;
    draft.approved={};
    schedule();
  }
  if (field.dataset.scene!==undefined) {
    const index=Number(field.dataset.scene);
    const name=field.dataset.field;
    draft.plan.pages[index][name]=field.value;
    if (name==='heading') editor.querySelector(`[data-heading="${index}"]`).textContent=field.value;
    if (!['body','heading'].includes(name)&&draft.images[index]) draft.stale[index]=true;
    delete draft.approved[index];
    schedule();
  }
});

function renderSummaryUnlessTyping() {
  if (!summary.contains(document.activeElement)) renderSummary();
}

editor.addEventListener('change',async event=>{
  const field=event.target;
  if (field.dataset.photos===undefined) return;
  const person=draft.brief.characters[Number(field.dataset.photos)];
  if (field.files.length+person.photos.length>2) {
    notice('Escolha até duas fotos por personagem.',true);
    field.value='';
    return;
  }
  try {
    const photos=await Promise.all(Array.from(field.files,compress));
    if (draft.brief.characters.includes(person)) {
      person.photos.push(...photos.slice(0,2-person.photos.length));
      draft.brief.consent=false;
      changeSource();
    }
  } catch(error) { notice(error.message,true); }
  render();
});

root.addEventListener('click',async event=>{
  const target=event.target.closest('[data-action]');
  if (!target) return;
  const {action}=target.dataset;
  if (busy && action!=='select-image') return;
  const index=Number(target.dataset.index);
  if (action==='interview') {
    interview=openInterview({host:root,brief:draft.brief,request:voiceRequest,compress,escape:esc,
      mount(slot) { slot.append(editor,message); },
      onClose() {
        editorHome.after(editor);
        messageHome.after(message);
        interview=undefined;
      },
      apply(brief,create,mountBook) {
      if (draft.pending) {
        notice('Retome a tarefa pendente antes de trocar o briefing.',true);
        return false;
      }
      if (create && Object.keys(draft.images).length && !confirm('Criar com este briefing usará créditos e substituirá as imagens após o novo roteiro. Continuar?')) return false;
      draft.brief={...draft.brief,...brief,characters:brief.characters.map(person=>({...newPerson(),...person}))};
      changeSource();
      if (create) {
        draft.reviewStory=true;
        draft.storyApproved=false;
        mountBook();
        operation(createCompleteBook);
      }
      else setStep(2);
      return true;
    }});
    return;
  }
  if (action==='select-image') {
    selectedImage=index;
    render();
    editor.querySelector(`[data-index="${index}"][data-action=select-image]`)?.focus({preventScroll:true});
    return;
  }
  if (action==='choice') {
    draft.brief[target.dataset.choiceField]=target.dataset.value;
    changeSource();
    render();
    editor.querySelector(`[data-choice-field="${target.dataset.choiceField}"][data-value="${target.dataset.value}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action==='starter') {
    const field=editor.querySelector('[data-brief=premise]');
    const idea=starters.find(([id])=>id===target.dataset.value)?.[3];
    const name=draft.brief.characters[0].name.trim()||'A personagem principal';
    if (idea) {
      field.value=[field.value.trim(),`${name} ${idea}`].filter(Boolean).join('\n\n').slice(0,2400);
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
    field.focus();
    return;
  }
  if (action==='approve-story' && awaitingStoryApproval()) {
    draft.storyApproved=true;
    return operation(createCompleteBook);
  }
  if (action==='approve-cover' && validCover() && !draft.sourceDirty) {
    return operation(async()=>{
      const cover=editor.querySelector('.magic-cover');
      if (cover && !motion.matches) {
        await cover.animate([{transform:'rotateY(0)'},{transform:'rotateY(-86deg)',opacity:.35}],
          {duration:390,easing:'ease-in',fill:'forwards'}).finished.catch(()=>{});
      }
      draft.approved[-1]=true;
      await createCompleteBook();
    });
  }
  if (action==='rebuild') {
    if (!finished() || !confirm('Gerar uma nova versão usa créditos e substitui as ilustrações deste rascunho depois que o novo roteiro estiver pronto. Continuar?')) return;
    draft.replacePlan=true;
    return operation(createCompleteBook);
  }
  if (action==='automatic') {
    if (finished()) return setStep(4);
    if (draft.sourceDirty&&Object.keys(draft.images).length&&!confirm('A ideia mudou. A nova versão substituirá as ilustrações depois de gerar o roteiro. Continuar?')) return;
    return operation(createCompleteBook);
  }
  if (action==='step') return setStep(Number(target.dataset.step));
  if (action==='next') return setStep(draft.step+1);
  if (action==='back') return setStep(draft.step-1);
  if (action==='reset' && confirm('Limpar o livro e as referências salvas neste navegador?')) {
    draft=emptyDraft(); await persist(); render(); return;
  }
  if (action==='add-person') { draft.brief.characters.push(newPerson()); changeSource(); render(); }
  if (action==='remove-person') { draft.brief.characters.pop(); changeSource(); render(); }
  if (action==='crop-photo') return openCrop(draft.brief.characters[Number(target.dataset.personIndex)],Number(target.dataset.photoIndex));
  if (action==='crop-cancel') return cropDialog.close();
  if (action==='remove-photo') {
    draft.brief.characters[Number(target.dataset.personIndex)].photos.splice(Number(target.dataset.photoIndex),1);
    changeSource(); render();
  }
  if (action==='plan') {
    if (draft.plan&&Object.keys(draft.images).length&&!confirm('Um novo roteiro substituirá as ilustrações do rascunho quando terminar. Continuar?')) return;
    return operation(()=>run('plan'));
  }
  if (action==='illustrate') {
    const feedback=editor.querySelector(`[data-feedback="${index}"]`)?.value.trim()||'';
    return operation(()=>run('illustration',index,feedback));
  }
  if (action==='approve-all' && finished()) {
    const flagged=indices().some(i=>draft.reviews[i]?.length&&!draft.approved[i]);
    if (flagged&&!confirm('A conferência visual sinalizou imagens. Você já conferiu as cenas e quer aprovar o livro?')) return;
    draft.approved=Object.fromEntries(indices().map(i=>[i,true]));
    await persist();
    render();
  }
  if (action==='approve' && draft.images[index] && !draft.stale[index]) {
    draft.approved[index]=!draft.approved[index]; await persist(); render();
  }
  if (action==='resume') return operation(draft.auto?createCompleteBook:polling);
  if (action==='publish-collection' && admin && finished()) return operation(async()=>{
    await publish(draft.plan.title,await bookPDF(draft.plan,draft.images));
  });
  if (action==='print') return downloadBook(target);
});

try { draft=await load()||draft; } catch { notice('O navegador não conseguiu recuperar o rascunho.',true); }
// Retain the painted finish for books with art already in progress.
if (draft.brief.style==='digital') {
  draft.brief.style=Object.keys(draft.images).length || draft.pending || draft.auto ? 'ilustrado' : '3d';
}
draft.reviews ||= {};
if (draft.step>maxStep()) draft.step=maxStep();
render();
await connect();
if ((draft.pending||draft.auto) && connection==='ready') operation(draft.auto?createCompleteBook:polling);

return {leave:()=>interview?.close()};
}
