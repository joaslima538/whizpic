export async function platformAPI(path,options={}) {
  const response=await fetch('/api/'+path,{...options,cache:'no-store',
    headers:options.body?{'Content-Type':'application/json'}:{}});
  const data=await response.json().catch(()=>null);
  if (!response.ok || data===null) throw Object.assign(new Error(data?.error||'Serviço indisponível neste endereço.'),{status:response.status});
  return data;
}

export function base64(file) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(new Error('Não foi possível ler o PDF.'));
    reader.readAsDataURL(file);
  });
}

export async function saveCollection(title,file,active=false) {
  if (file.size>5*1024*1024) throw new Error('Use um PDF de até 5 MB.');
  return platformAPI('admin/collections',{method:'POST',body:JSON.stringify({title,pdf:await base64(file),active})});
}

export async function adminPanel(host,escape) {
  async function show() {
    try {
      const books=await platformAPI('admin/collections');
      host.innerHTML=`<section class="studio-admin-grid">
        <form class="panel" data-upload><h2>Importar um livro</h2>
          <label>Título <input name="title" maxlength="90" placeholder="Usar o nome do PDF"></label>
          <label>Arquivo PDF <input name="file" type="file" accept="application/pdf,.pdf" required></label>
          <label class="studio-check"><input name="active" type="checkbox" checked> Mostrar no catálogo</label>
          <button class="btn">Importar PDF</button><p data-status role="status"></p>
        </form>
        <article class="panel"><h2>Criar uma coleção</h2>
          <p>Escreva, revise e ilustre um livro com o piloto de realismo. Salve o resultado como rascunho para publicar quando estiver pronto.</p>
          <a class="btn secondary" href="#/admin-create">Abrir piloto da coleção</a>
        </article></section>
        <section class="panel studio-collection-list"><h2>Livros da coleção</h2>
        ${books.length?books.map(book=>`<article><div><strong>${escape(book.title)}</strong>
          <p>${book.active?'Visível no catálogo':'Oculto'}</p></div>
          <a class="text-link" href="${escape(book.pdf)}" target="_blank" rel="noopener">Abrir PDF</a>
          <button class="btn small secondary" data-toggle="${escape(book.id)}" data-active="${book.active}">${book.active?'Desativar':'Ativar'}</button></article>`).join(''):'<p>Nenhum livro importado.</p>'}
        <p data-list-status role="status"></p></section>`;
    } catch(error) {
      host.innerHTML=error.status===401?`<form class="panel compact" data-admin-login>
        <label>Código administrativo<input type="password" name="code" autocomplete="current-password" required></label>
        <button class="btn">Entrar no admin</button><p data-status role="status"></p></form>`:
        `<p role="alert">${escape(error.message)}</p>`;
    }
  }

  host.addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.target;
    const fields=new FormData(form);
    const status=form.querySelector('[data-status]');
    const submit=form.querySelector('button');
    submit.disabled=true;
    status.textContent='Salvando…';
    try {
      if (form.matches('[data-admin-login]')) {
        await platformAPI('admin/session',{method:'POST',body:JSON.stringify({code:fields.get('code')})});
      } else {
        const file=fields.get('file');
        const title=fields.get('title').trim() || file.name.replace(/\.pdf$/i,'').slice(0,90);
        await saveCollection(title,file,fields.has('active'));
      }
      await show();
    } catch(error) { status.textContent=error.message; submit.disabled=false; }
  });
  host.addEventListener('click',async event=>{
    const button=event.target.closest('[data-toggle]');
    if (!button) return;
    button.disabled=true;
    try {
      await platformAPI('admin/collections/'+button.dataset.toggle,{method:'PATCH',body:JSON.stringify({active:button.dataset.active!=='true'})});
      await show();
    } catch(error) {
      host.querySelector('[data-list-status]').textContent=error.message;
      button.disabled=false;
    }
  });
  await show();
}
