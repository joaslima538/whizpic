import {dictation,speak} from './voice.js';

export function openInterview({brief,request,compress,escape,apply}) {
  const dialog=document.createElement('dialog');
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
    <small>${photoList(name).length} de 2 fotos adicionadas. Escolha novos arquivos para trocar.</small>
    ${photoList(name).length?`<button type="button" class="text-link" data-remove="${index}">Remover referências</button>`:''}</label>`).join('');
  function render() {
    dialog.innerHTML=`<header><div><p class="interview-step">${stage==='photos'?'Referências':stage==='review'?'Revisão':'Conversa'}</p>
      <h2 id="interview-title">Conte sua história por voz</h2></div><button class="btn small secondary" type="button" data-close>Fechar</button></header>
      <div class="interview-question" aria-live="polite"><p>${escape(reply)}</p><button type="button" class="text-link" data-speak>Ouvir pergunta ou instrução</button></div>
      <form>
        ${stage==='question'?'<label>Sua resposta<textarea rows="3" maxlength="2400" required data-answer></textarea></label>':
          stage==='photos'?`${fieldHTML()}<label class="inline-check"><input type="checkbox" data-consent ${consent?'checked':''}> Sou responsável ou tenho autorização para usar essas fotos na geração.</label>`:
          `<label>Título <input maxlength="90" name="title" value="${escape(details.title)}" placeholder="A IA pode sugerir um"></label>
          <p><strong>${escape(people().join(' e '))}</strong> · ${details.age} anos</p>
          <label>Ideia da história<textarea name="premise" rows="5" required minlength="50" maxlength="2400">${escape(details.premise)}</textarea></label>`}
        <p class="hint" data-voice-error role="status"></p>
        <div class="pilot-actions"><button class="btn small" type="submit">${stage==='question'?'Enviar resposta':stage==='photos'?'Continuar conversa':'Usar este briefing'}</button>
        ${stage==='review'?'<button type="button" class="btn small secondary" data-create>Criar livro agora</button>':''}</div>
      </form>
      <p class="hint">O microfone grava só quando você pede. O áudio segue para transcrição, e você pode revisar a resposta antes de enviar.</p>`;
    const field=dialog.querySelector('textarea');
    if (field) field.closest('label').after(dictation(field,request));
  }

  async function next(answer) {
    const form=dialog.querySelector('form');
    const errorNode=form.querySelector('[data-voice-error]');
    const controls=[...form.querySelectorAll('button,input,textarea')];
    controls.forEach(control=>control.disabled=true);
    errorNode.textContent='Preparando a próxima pergunta…';
    try {
      const response=await request('interview',{answer,phase,context:JSON.stringify({details,question:reply,photos:hasPhotos()})});
      if (!dialog.open) return;
      const {reply:message,next:destination,...fields}=response;
      details=fields;
      reply=message;
      if (ready() && phase==='story' && ['photos','review'].includes(destination)) stage='photos';
      else if (ready() && phase==='photos' && destination==='review') stage='review';
      else stage='question';
      render();
      dialog.querySelector('[data-answer], [data-upload], [name=premise]')?.focus();
      speak(reply);
    } catch(error) {
      errorNode.textContent=error.message;
      controls.forEach(control=>control.disabled=false);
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
    if (apply(nextBrief,create)) dialog.close();
  }

  function recording(form) {
    if (!form.querySelector('.voice-tools[data-active]')) return false;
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
      if (dialog.open) render();
    } catch(error) {
      status.textContent=error.message;
      controls.forEach(control=>control.disabled=false);
    }
  });
  dialog.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if (!target) return;
    if (target.matches('[data-close]')) dialog.close();
    if (target.matches('[data-speak]')) speak(reply);
    if (target.matches('[data-create]')) finish(true);
    if (target.matches('[data-remove]')) {
      photos.delete(people()[Number(target.dataset.remove)].toLowerCase());
      render();
    }
  });
  dialog.addEventListener('close',()=>{
    dialog.querySelectorAll('.voice-tools').forEach(row=>row.dispatchEvent(new Event('stop-dictation')));
    window.speechSynthesis?.cancel();
    dialog.remove();
  });
  render();
  document.body.append(dialog);
  dialog.showModal();
  speak(reply);
}
