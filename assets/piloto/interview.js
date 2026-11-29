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
        transcript(text) {
          if (waiting || stage!=='question') return;
          const field=dialog.querySelector('[data-answer]');
          field.value=text.slice(0,2400);
          next(field.value);
        }
      });
      if (controller.signal.aborted) return;
      voice=connected;
      voice.say(reply,stage==='question' && !waiting && !muted);
      showVoice(voiceState);
    } catch(error) {
      if (controller.signal.aborted) return;
      stopVoice(error.name==='NotAllowedError'?'Permita o acesso ao microfone ou continue digitando.':
        'Não foi possível iniciar a voz da OpenAI. Tente reconectar ou continue digitando.');
    }
  }

  let phase='story';
  let stage='question';
  let reply=details.name
    ? 'O que você quer manter ou mudar na aventura? Me conte a idade e um pouco da ideia, se ainda estiverem em aberto.'
    : 'Vamos inventar um livro juntos? Qual é o primeiro nome da criança e quantos anos ela tem?';

  const ready=()=>details.name.trim() && details.premise.trim().length>=50 && details.age>=2 && details.age<=10;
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
      <div class="interview-heading"><p class="interview-step">${stage==='photos'?'Referências':stage==='review'?'Revisão':stage==='book'?'Livro em criação':'Conversa'}</p>
      <h1 id="interview-title" tabindex="-1">${stage==='book'?'Seu livro ganhando vida':'Vamos criar uma história?'}</h1></div>
      <div class="interview-layout"><aside class="interview-companion">
      <section class="interview-voice" aria-label="Conversa em tempo real">
        <span class="voice-orb" aria-hidden="true"></span>
        <strong data-live-status role="status"></strong>
        <div class="voice-controls">
          <button type="button" class="btn small" data-voice-start>Iniciar conversa por voz</button>
          <button type="button" class="btn small secondary" data-voice-mute hidden></button>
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
          <label>Ideia da história<textarea name="premise" rows="5" required minlength="50" maxlength="2400">${escape(details.premise)}</textarea></label>`}
        <p class="hint" data-voice-error role="status"></p>
        <div class="pilot-actions"><button class="btn small" type="submit">${stage==='question'?'Enviar resposta':stage==='photos'?'Continuar conversa':'Usar este briefing'}</button>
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
    errorNode.textContent='Preparando a próxima pergunta…';
    try {
      const response=await request('interview',{answer,phase,context:JSON.stringify({details,question:reply,photos:hasPhotos()})});
      if (!open) return;
      const {reply:message,next:destination,...fields}=response;
      details=fields;
      reply=message;
      if (ready() && phase==='story' && ['photos','review'].includes(destination)) stage='photos';
      else if (ready() && phase==='photos' && destination==='review') stage='review';
      else stage='question';
      render();
      dialog.querySelector('[data-answer], [data-upload], [name=premise]')?.focus();
      voice?.say(reply,stage==='question' && !muted);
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
    const characters=people().map(name=>({...existing.get(name.toLowerCase()),name,photos:photoList(name)}));
    const nextBrief={
      title:fields.get('title').trim(),premise:fields.get('premise').trim(),readingAge:age,audience:age<=5?'2–5':'6–10',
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
      phase='photos';
      return next(hasPhotos()?'Terminei de adicionar as fotos e confirmei a autorização.':'Quero seguir sem fotos.');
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
