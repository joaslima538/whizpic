import {dictation} from './voice.js';
import {connectVoice} from './realtime-voice.js';

export function openInterview({brief,request,compress,escape,apply,mount,onClose}) {
  const dialog=document.createElement('main');
  dialog.className='interview';
  dialog.setAttribute('aria-labelledby','interview-title');
  const existing=new Map(brief.characters.filter(person=>person.name).map(person=>[person.name.toLowerCase(),person]));
  const photos=new Map([...existing].map(([name,person])=>[name,[...person.photos]]));
  let consent=brief.consent;
  let details={
    name:brief.characters[0]?.name || '',secondName:brief.characters[1]?.name || '',
    age:Number(brief.readingAge)||0,premise:brief.premise,title:brief.title,
    object:brief.object,habit:brief.habit,message:brief.message
  };
  let voice;
  let session;
  let voiceState='idle';
  let voiceError='';
  let reconnectTimer;
  let reconnected=false;
  let muted=false;
  let waiting=false;
  let open=true;
  let lastUpdate;
  const previousFocus=document.activeElement;
  const studio=[...document.querySelectorAll('body > .pilot-top, body > #main, body > .skip')];
  const statuses={
    idle:'Voz em tempo real',connecting:'Conectando à OpenAI…',listening:'Estou ouvindo',
    hearing:'Ouvindo sua resposta…',thinking:'Preparando a resposta…',speaking:'Assistente falando',
    paused:'Microfone pausado'
  };
  function showVoice(state) {
    voiceState=state;
    const pane=dialog.querySelector('.interview-voice');
    if (!pane) return;
    pane.dataset.state=state;
    dialog.dataset.live=String(Boolean(voice) || state==='connecting');
    pane.querySelector('[data-live-status]').textContent=statuses[state];
    pane.querySelector('[data-voice-failure]').textContent=voiceError;
    pane.querySelector('[data-voice-start]').hidden=Boolean(voice) || state==='connecting';
    pane.querySelector('[data-voice-end]').hidden=!voice && state!=='connecting';
    const repeat=pane.querySelector('[data-voice-repeat]');
    repeat.hidden=!voice || stage==='book';
    repeat.disabled=['thinking','hearing','speaking'].includes(state);
    const microphone=pane.querySelector('[data-voice-mute]');
    microphone.hidden=!voice || stage!=='question';
    microphone.textContent=muted?'Reativar microfone':'Silenciar microfone';
  }

  function stopVoice(message='') {
    clearTimeout(reconnectTimer);
    session?.abort();
    session=undefined;
    voice?.close();
    voice=undefined;
    muted=false;
    voiceError=message;
    showVoice('idle');
  }

  function handleDisconnect(message) {
    if (!open) return;
    const wasMuted=muted;
    stopVoice(message);
    muted=wasMuted;
    if (reconnected) return;
    reconnected=true;
    showVoice('connecting');
    reconnectTimer=setTimeout(startVoice,900);
  }

  async function startVoice() {
    const controller=new AbortController();
    session=controller;
    voiceError='';
    showVoice('connecting');
    try {
      const connected=await connectVoice({
        request,signal:controller.signal,state:showVoice,failure:handleDisconnect,
        caption() {
          voiceError='O áudio da pergunta falhou. Leia a pergunta na tela ou toque em Ouvir novamente.';
          showVoice(voiceState);
        },
        transcript(text) {
          if (waiting || stage!=='question') return;
          const field=dialog.querySelector('[data-answer]');
          field.value=text.slice(0,2400);
          next(field.value);
        }
      });
      if (controller.signal.aborted) return;
      voice=connected;
      voice.say(reply,stage==='question' && !waiting && !muted,stage==='question');
      showVoice(voiceState);
    } catch(error) {
      if (controller.signal.aborted) return;
      stopVoice(error.name==='NotAllowedError'?'Permita o acesso ao microfone ou continue digitando.':
        'Não foi possível iniciar a voz da OpenAI. Tente reconectar ou continue digitando.');
    }
  }

  const hasCharacter=()=>details.name.trim() && details.age>=2 && details.age<=10;
  const hasIdea=()=>details.premise.trim().length>=3;
  function nextStep() {
    if (!hasCharacter()) {
      const question=details.name?'Quantos anos a criança tem?':details.age?'Qual é o primeiro nome da criança?':'Qual é o primeiro nome da criança e quantos anos ela tem?';
      return {stage:'question',topic:'character',reply:question};
    }
    if (!hasIdea()) return {stage:'question',topic:'idea',reply:`O que acontece na aventura de ${details.name}? Pode ser só uma frase.`};
    return {stage:'photos',reply:'Você pode adicionar uma foto para personalizar a personagem ou seguir sem foto.'};
  }
  let {stage,topic,reply}=nextStep();
  const people=()=>[details.name,details.secondName].filter(Boolean);
  const photoList=name=>photos.get(name.toLowerCase()) || [];
  const hasPhotos=()=>people().some(name=>photoList(name).length);
  const fieldHTML=()=>people().map((name,index)=>`<label class="interview-upload">Fotos de ${escape(name)}
    <input type="file" data-upload="${index}" accept="image/jpeg,image/png,image/webp" multiple>
    ${photoList(name).map((photo,index)=>`<img src="${escape(photo.url)}" alt="Referência ${index+1} de ${escape(name)}">`).join('')}
    <small>${photoList(name).length} de 2 fotos adicionadas. Escolha novos arquivos para trocar.</small>
    ${photoList(name).length?`<button type="button" class="text-link" data-remove="${index}">Remover referências</button>`:''}</label>`).join('');
  function render() {
    dialog.dataset.stage=stage;
    dialog.innerHTML=`<header class="interview-header"><a class="brand" href="../../"><span class="brand-icon" aria-hidden="true">✦</span>Whiz<span>Pic</span></a><button class="btn small secondary" type="button" data-close>Voltar ao estúdio</button></header>
      <div class="interview-heading"><p class="interview-step">${stage==='photos'?'Referências':stage==='review'?'Revisão':stage==='book'?'Livro em criação':topic==='character'?'Personagem':'Ideia da história'}</p>
      <h1 id="interview-title" tabindex="-1">${stage==='book'?'Seu livro ganhando vida':'Vamos criar uma história?'}</h1></div>
      <div class="interview-layout"><aside class="interview-companion">
      <section class="interview-voice" aria-label="Conversa em tempo real">
        <span class="voice-orb" aria-hidden="true"></span>
        <strong data-live-status role="status"></strong>
        <div class="voice-controls">
          <button type="button" class="btn small" data-voice-start>Iniciar conversa por voz</button>
          <button type="button" class="btn small secondary" data-voice-mute hidden></button>
          <button type="button" class="btn small secondary" data-voice-repeat hidden>Ouvir novamente</button>
          <button type="button" class="btn small secondary" data-voice-end hidden>Encerrar voz</button>
        </div>
        <small data-voice-failure role="status"></small>
      </section>
      <div class="interview-question" aria-live="polite"><p>${escape(reply)}</p></div>
      <p class="hint interview-privacy">Ao ativar a voz, o microfone envia áudio à OpenAI. Você pode silenciá-lo a qualquer momento.</p>
      </aside><section class="interview-workspace">${stage==='book'?'<div data-interview-book></div>':`<form>
        ${stage==='question'?'<h2>Sua resposta</h2><label>Se preferir, responda por escrito<textarea rows="3" maxlength="2400" required data-answer></textarea></label>':
          stage==='photos'?`<h2>Adicione as fotos que quiser usar</h2>${fieldHTML()}<label class="inline-check"><input type="checkbox" data-consent ${consent?'checked':''}> Sou responsável ou tenho autorização para usar essas fotos na geração.</label>`:
          `<h2>Confira a ideia do livro</h2><label>Título <input maxlength="90" name="title" value="${escape(details.title)}" placeholder="A IA pode sugerir um"></label>
          <p><strong>${escape(people().join(' e '))}</strong> · ${details.age} anos</p>
          <label>Ideia da história<textarea name="premise" rows="5" required minlength="3" maxlength="2400">${escape(details.premise)}</textarea></label>`}
        <p class="hint" data-voice-error role="status"></p>
        <div class="pilot-actions"><button class="btn small" type="submit">${stage==='question'?'Enviar resposta':stage==='photos'?'Revisar história':'Usar este briefing'}</button>
        ${stage==='review'?'<button type="button" class="btn small secondary" data-create>Criar livro agora</button>':''}</div>
      </form>`}</section></div>`;
    const field=dialog.querySelector('textarea');
    if (field) field.closest('label').after(dictation(field,request));
    showVoice(voiceState);
  }

  async function next(answer) {
    if (waiting) return;
    waiting=true;
    if (voice) {
      voice.pause();
      showVoice('thinking');
    }
    const form=dialog.querySelector('form');
    const errorNode=form.querySelector('[data-voice-error]');
    const controls=[...form.querySelectorAll('button,input,textarea')];
    controls.forEach(control=>control.disabled=true);
    errorNode.textContent='Organizando a resposta…';
    try {
      const fields=await request('interview',{answer,phase:'story',context:JSON.stringify({details,topic})});
      if (!open) return;
      for (const key of ['name','secondName','age','premise','title','object','habit','message']) {
        if (fields[key]) details[key]=fields[key];
      }
      ({stage,topic,reply}=nextStep());
      render();
      dialog.querySelector('[data-answer], [data-upload], [name=premise]')?.focus();
      voice?.say(reply,stage==='question' && !muted,stage==='question');
    } catch(error) {
      errorNode.textContent=error.message;
      controls.forEach(control=>control.disabled=false);
      voice?.mute(muted || stage!=='question');
    } finally {
      waiting=false;
    }
  }

  function finish(create) {
    const form=dialog.querySelector('form');
    if (recording(form) || !form.reportValidity()) return;
    const fields=new FormData(form);
    const age=details.age;
    const idea=fields.get('premise').trim();
    if (idea.length<3) {
      form.querySelector('[data-voice-error]').textContent='Escreva uma frase sobre o que acontece na aventura.';
      return;
    }
    const characters=people().map(name=>({...existing.get(name.toLowerCase()),name,photos:photoList(name)}));
    const nextBrief={
      title:fields.get('title').trim(),premise:idea.length>=50?idea:`Ideia da família para a aventura: ${idea}. Desenvolva essa ideia como uma história infantil completa.`,readingAge:age,audience:age<=5?'2–5':'6–10',
      object:details.object,habit:details.habit,message:details.message,characters,consent
    };
    if (apply(nextBrief,create,()=>{
      stage='book';
      voice?.pause();
      render();
      mount(dialog.querySelector('[data-interview-book]'));
      dialog.querySelector('h1').focus();
    }) && !create) close();
  }

  function recording(form) {
    if (!form?.querySelector('.voice-tools[data-active]')) return false;
    form.querySelector('[data-voice-error]').textContent='Termine a gravação e aguarde a transcrição.';
    return true;
  }

  dialog.addEventListener('submit',event=>{
    event.preventDefault();
    const form=event.target;
    if (recording(form)) return;
    if (stage==='review') return finish(false);
    if (stage==='photos') {
      if (hasPhotos() && !consent) {
        form.querySelector('[data-voice-error]').textContent='Confirme a autorização ou remova as fotos para continuar.';
        return;
      }
      stage='review';
      reply='Confira a ideia. Quando estiver pronta, posso criar a história e ilustrar a capa.';
      render();
      dialog.querySelector('[name=premise]').focus();
      voice?.say(reply,false);
      return;
    }
    const answer=form.querySelector('[data-answer]').value.trim();
    if (answer) next(answer);
  });
  dialog.addEventListener('change',async event=>{
    const field=event.target;
    if (field.matches('[data-consent]')) consent=field.checked;
    if (!field.matches('[data-upload]') || !field.files.length) return;
    const name=people()[Number(field.dataset.upload)];
    const status=dialog.querySelector('[data-voice-error]');
    const submit=dialog.querySelector('[type=submit]');
    if (field.files.length>2) {
      status.textContent='Escolha até duas fotos por personagem.';
      field.value='';
      return;
    }
    const controls=[...dialog.querySelectorAll('[data-upload],[data-remove],[data-consent]'),submit];
    controls.forEach(control=>control.disabled=true);
    try {
      photos.set(name.toLowerCase(),await Promise.all(Array.from(field.files,compress)));
      consent=false;
      if (open) render();
    } catch(error) {
      status.textContent=error.message;
      controls.forEach(control=>control.disabled=false);
    }
  });
  dialog.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if (!target) return;
    if (target.matches('[data-close]')) close();
    if (target.matches('[data-voice-start]') && !session && !recording(dialog.querySelector('form'))) {
      reconnected=false;
      startVoice();
    }
    if (target.matches('[data-voice-end]')) stopVoice();
    if (target.matches('[data-voice-repeat]')) voice?.say(reply,stage==='question' && !muted,stage==='question');
    if (target.matches('[data-voice-mute]')) {
      muted=!muted;
      if (!waiting) voice?.mute(muted);
      showVoice(voiceState);
    }
    if (target.matches('[data-create]')) finish(true);
    if (target.matches('[data-remove]')) {
      photos.delete(people()[Number(target.dataset.remove)].toLowerCase());
      render();
    }
  });
  function close() {
    open=false;
    dialog.querySelectorAll('.voice-tools').forEach(row=>row.dispatchEvent(new Event('stop-dictation')));
    stopVoice();
    onClose();
    dialog.remove();
    studio.forEach(node=>{node.hidden=false;});
    if (previousFocus?.isConnected) previousFocus.focus();
  }

  render();
  studio.forEach(node=>{node.hidden=true;});
  document.body.append(dialog);
  dialog.querySelector('h1').focus();
  window.scrollTo(0,0);
  return {
    update(key,text) {
      if (stage!=='book' || lastUpdate===key) return;
      lastUpdate=key;
      reply=text;
      dialog.querySelector('.interview-question p').textContent=text;
      voice?.say(text,false);
    }
  };
}
