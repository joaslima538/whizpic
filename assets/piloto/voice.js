function asBase64(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=reject;
    reader.readAsDataURL(blob);
  });
}

export function dictation(field, request) {
  const row=document.createElement('div');
  row.className='voice-tools';
  const button=document.createElement('button');
  button.type='button';
  button.className='btn small secondary';
  button.textContent='Ditar por áudio';
  const status=document.createElement('small');
  status.setAttribute('role','status');
  row.append(button,status);
  let recorder;
  let timer;

  button.addEventListener('click',async ()=>{
    if (recorder?.state==='recording') {
      recorder.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      status.textContent='Microfone indisponível neste navegador. Você pode digitar.';
      return;
    }
    button.disabled=true;
    let stream;
    try {
      window.speechSynthesis?.cancel();
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if (!field.isConnected || field.closest('dialog:not([open])')) {
        stream.getTracks().forEach(track=>track.stop());
        return;
      }
      const format=['audio/webm','audio/mp4','audio/ogg'].find(type=>MediaRecorder.isTypeSupported(type));
      recorder=new MediaRecorder(stream,{...(format?{mimeType:format}:{}),audioBitsPerSecond:48000});
      const chunks=[];
      recorder.ondataavailable=event=>{ if (event.data.size) chunks.push(event.data); };
      recorder.onerror=()=>{
        status.textContent='A gravação falhou. Tente novamente ou digite.';
        stream.getTracks().forEach(track=>track.stop());
      };
      recorder.onstop=async ()=>{
        clearTimeout(timer);
        stream.getTracks().forEach(track=>track.stop());
        if (row.dataset.discard==='true' || !field.isConnected || field.closest('dialog:not([open])')) return;
        row.dataset.active='true';
        button.disabled=true;
        button.textContent='Transcrevendo…';
        status.textContent='';
        try {
          const mime=(recorder.mimeType || chunks[0]?.type || '').split(';')[0];
          const clip=new Blob(chunks,{type:mime});
          if (!clip.size || clip.size>2000000) throw new Error('Grave um trecho curto e tente novamente.');
          const {text}=await request('audio',{mime,data:await asBase64(clip)});
          if (!field.isConnected || field.closest('dialog:not([open])')) return;
          const combined=[field.value.trim(),text].filter(Boolean).join(' ');
          field.value=field.maxLength>0?combined.slice(0,field.maxLength):combined;
          field.dispatchEvent(new Event('input',{bubbles:true}));
          status.textContent=combined===field.value?'Transcrição inserida. Você pode editar.':'Transcrição inserida até o limite do campo.';
        } catch(error) {
          status.textContent=error.message;
        } finally {
          delete row.dataset.active;
          button.disabled=false;
          button.textContent='Ditar por áudio';
        }
      };
      recorder.start();
      row.dataset.active='true';
      timer=setTimeout(()=>{ if (recorder.state==='recording') recorder.stop(); },45000);
      button.textContent='Parar e transcrever';
      status.textContent='Gravando. Limite de 45 segundos por trecho.';
    } catch(error) {
      stream?.getTracks().forEach(track=>track.stop());
      status.textContent='Não foi possível usar o microfone. Confira a permissão do navegador.';
    } finally {
      button.disabled=false;
    }
  });
  row.addEventListener('stop-dictation',()=>{
    row.dataset.discard='true';
    if (recorder?.state==='recording') recorder.stop();
  });
  return row;
}

export function speak(text) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.lang='pt-BR';
  utterance.rate=.95;
  const voice=speechSynthesis.getVoices().find(item=>item.lang.toLowerCase()==='pt-br');
  if (voice) utterance.voice=voice;
  speechSynthesis.speak(utterance);
}
