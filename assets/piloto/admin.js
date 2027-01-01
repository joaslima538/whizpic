import {mountShop} from "./shop.js";
import {mountEditions} from "./editions.js";
import {mountQueue} from "./queue.js";
import {mountProofs} from './proofs.js';
import {platformAPI,saveCollection} from './studio.js';
import {filePicker} from './upload.js';

const paths={
  overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  users:'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0m3-4a4 4 0 0 1 0 8',
  collections:'M12 5C9 3 6 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15',
  proofs:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  production:'M3 12h4l3-7 4 14 3-7h4',
  settings:'M4 7h16M4 17h16M8 4v6m8 4v6',
  create:'m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z'
};
const icon=key=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const sections={
  overview:['Visão geral','Acompanhe os acessos e a produção de livros.'],
  collections:['Coleção WhizPic','Publique novos livros ou organize o catálogo.'],
  proofs:['Prova de conceito','Confira a continuidade de cada personagem e registre o custo por livro.'],
  create:['Piloto da coleção','Crie, revise e salve um livro para publicar no catálogo.'],
  users:['Usuários e acessos','Perfis informados no estúdio e sessões registradas no período.'],
  production:['Produção','Acompanhe a atividade recente do motor de IA.'],
  settings:['Configurações','Consulte o estado dos serviços e os limites do estúdio.']
};
const operations={bookCover:'Capa personalizada',bookPages:'Páginas da prévia',preview:'Prévia da página inicial',plan:'Roteiro',illustration:'Ilustração',audio:'Transcrição',interview:'Entrevista',realtime:'Sessão de voz',speech:'Síntese de voz'};
const date=time=>new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(time);
const dateLabel=day=>day.slice(8)+'/'+day.slice(5,7);
const reportDays=()=>sessionStorage.getItem('whiz-admin-days')==='30'?30:7;
const route=key=>key==='overview'?'#/admin':key==='create'?'#/admin-create':'#/admin/'+key;
const brand='<span class="brand"><span class="brand-icon" aria-hidden="true">✦</span>Whiz<span>Pic</span></span>';

const mountedAdmins=new WeakMap();

export async function adminView(site,key,escape,mount,leave) {
  const existing=mountedAdmins.get(site);
  if (existing?.shell.isConnected) {
    existing.show(key);
    return;
  }
  site.innerHTML='<main class="admin-loading" id="main" role="status">Abrindo administração…</main>';
  const opening=site.firstElementChild;
  let days=reportDays();
  let data;
  try { data=await platformAPI('admin/dashboard?days='+days); }
  catch(error) {
    if (!opening.isConnected) return;
    const individual=error.status===401 && (await platformAPI('admin/session').catch(()=>({}))).twoFactor;
    if (!opening.isConnected) return;
    opening.outerHTML=`<main class="admin-login" id="main"><section>${brand}<h1>Administração</h1>
      ${error.status===401?`<form data-login>${individual?'<label>Usuário<input name="user" autocomplete="username" required></label>':''}<label>Código administrativo<input type="password" name="code" autocomplete="current-password" required></label>
      ${individual?'<label>Autenticador<input name="token" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>':''}
      <button class="btn">Entrar no painel</button><p data-feedback role="alert"></p></form>`:`<p role="alert">${escape(error.message)}</p>`}
      <a href="#/home" class="text-link">Voltar ao estúdio</a></section></main>`;
    const form=site.querySelector('[data-login]');
    form?.addEventListener('submit',async event=>{
      event.preventDefault();
      const button=form.querySelector('button');
      button.disabled=true;
      try {
        await platformAPI('admin/session',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});
        if (form.isConnected) adminView(site,key,escape,mount,leave);
      } catch(error) {
        form.querySelector('[data-feedback]').textContent=error.message;
        button.disabled=false;
      }
    });
    return;
  }
  if (!opening.isConnected) return;
  const limited=data.role!=="admin";
  const nav=Object.entries(sections).filter(([id])=>!limited||id==="production").map(([id,[label]])=>
    `<a href="${route(id)}" data-admin-section="${id}">${icon(id)}<span>${label}</span></a>`).join('');
  site.innerHTML=`<div class="admin-shell"><aside class="admin-nav">
    <a href="#/admin" class="admin-brand">${brand}<small>Administração</small></a>
    <nav aria-label="Administração">${nav}</nav><a href="#/home" class="admin-return">← Voltar ao estúdio</a></aside>
    <div class="admin-body"><header class="admin-top"><span>Painel administrativo</span><button type="button" class="text-link" data-signout>Sair</button></header>
    <main id="main" class="admin-main"><header class="admin-heading"><div><h1></h1><p></p></div>
    <label class="admin-period" hidden>Período <select data-period><option value="7">7 dias</option><option value="30">30 dias</option></select></label></header>
    <p data-admin-status role="status" hidden></p><div data-admin-content></div></main></div></div>`;
  const shell=site.firstElementChild;
  const content=shell.querySelector('[data-admin-content]');
  const panelNodes=new Map();
  const period=shell.querySelector('[data-period]');
  const periodLabel=period.closest('label');
  const status=shell.querySelector('[data-admin-status]');
  let host;
  let loadedAt=Date.now();
  let revision=0;
  let refreshing;
  period.value=String(days);

  const userTable=()=>`<section class="admin-card"><h2>Acessos recentes</h2>
    ${data.users.length?`<div class="admin-table-wrap"><table><thead><tr><th>Perfil informado</th><th>Sessão</th><th>Último acesso</th></tr></thead>
      <tbody>${data.users.map(user=>`<tr><td>${escape(user.name)}</td><td>${escape(user.id)}</td><td>${date(user.at)}</td></tr>`).join('')}</tbody></table></div>`:
      '<p>Nenhum acesso registrado neste período.</p>'}</section>`;
  const jobsTable=()=>`<section class="admin-card"><h2>Atividade recente</h2>
    ${data.jobs.length?`<div class="admin-table-wrap"><table><thead><tr><th>Tarefa</th><th>Resultado</th><th>Horário</th></tr></thead><tbody>
    ${data.jobs.map(job=>`<tr><td>${escape(operations[job.operation]||job.operation)}</td><td><span class="admin-pill ${job.status==='completed'?'good':'bad'}">${job.status==='completed'?'Concluída':'Falhou'}</span></td><td>${date(job.at)}</td></tr>`).join('')}</tbody></table></div>`:
    '<p>Nenhuma tarefa concluída ou com falha neste período.</p>'}</section>`;
  function chart(title,primary,secondary) {
    const max=Math.max(1,...data.series.flatMap(item=>secondary?[item[primary],item[secondary]]:[item[primary]]));
    return `<section class="admin-card"><h2>${title}</h2>${secondary?'<div class="chart-legend"><span>Concluídas</span><span>Falharam</span></div>':''}
    <div class="admin-chart" role="group" aria-label="${title}">${data.series.map((item,index)=>`<div class="chart-day" role="img" aria-label="${dateLabel(item.date)} · ${item[primary]}${secondary?', falhas '+item[secondary]:''}" title="${dateLabel(item.date)} · ${item[primary]}${secondary?', falhas '+item[secondary]:''}">
      <i style="--bar:${100*item[primary]/max}%"></i>${secondary?`<i style="--bar:${100*item[secondary]/max}%"></i>`:''}
      <small>${days===7||index%5===0||index===days-1?dateLabel(item.date):''}</small></div>`).join('')}</div></section>`;
  }
  function overview() {
    const active=data.books.filter(book=>book.active).length;
    const failures=data.series.reduce((sum,item)=>sum+item.failed,0);
    const metrics=[['users','Sessões no período',data.sessions,'#/admin/users'],['collections','Livros publicados',active,'#/admin/collections'],
      ['production','Tarefas registradas',data.totalJobs,'#/admin/production'],['settings','Falhas no período',failures,'#/admin/production']];
    return `<div class="admin-metrics">${metrics.map(([symbol,label,value,href])=>`<a class="admin-card admin-metric" href="${href}">${icon(symbol)}<span>${label}</span><strong>${value}</strong></a>`).join('')}</div>
      <div class="admin-charts">${chart('Sessões por dia','sessions')}${chart('Tarefas de IA por dia','completed','failed')}</div>
      ${jobsTable()}`;
  }
  function collections() {
    return `<div class="admin-collection-grid"><section class="admin-card">
      <div class="admin-card-head"><h2>Livros da coleção</h2><span>${data.books.length}</span></div>
      ${data.books.length?`<ul class="admin-books">${data.books.map(book=>`<li>
        ${book.cover?`<img src="${escape(book.cover)}" alt="">`:`<span class="admin-book-icon">${icon('collections')}</span>`}
        <div><strong>${escape(book.title)}</strong><span class="admin-pill ${book.active?'good':''}">${book.active?'Publicado':'Oculto'}</span></div>
        <a class="text-link" href="${escape(book.pdf)}" target="_blank" rel="noopener">PDF</a>
        <button type="button" class="btn small secondary" data-toggle="${escape(book.id)}" data-active="${book.active}">${book.active?'Ocultar':'Publicar'}</button>
      </li>`).join('')}</ul>`:'<p>Nenhum livro importado.</p>'}
      <p data-feedback role="status"></p></section>
      <div class="admin-upload-stack"><form class="admin-card" data-upload><h2>Importar PDF</h2>
      <label>Título<input name="title" maxlength="90" placeholder="Usar o nome do arquivo"></label>
      <label>Sinopse para as famílias<textarea name="intro" maxlength="260" required></textarea></label>
      <label>Capa da história<input name="cover" type="file" accept="image/jpeg,image/png,image/webp" required></label>
      <label>Arquivo PDF ${filePicker('name="file" accept="application/pdf,.pdf" required',{title:'Escolher ou arrastar PDF',hint:'Até 5 MB'})}</label>
      <label class="admin-check"><input name="active" type="checkbox" checked> Publicar na coleção</label>
      <button class="btn">Importar livro</button><p data-feedback role="status"></p></form>
      <section class="admin-card admin-create-card"><h2>Criar um livro</h2><a class="btn secondary" href="#/admin-create">Abrir piloto da coleção</a></section></div></div>`;
  }
  function draw() {
    if(limited){host.innerHTML="";void mountQueue(host,data.role,escape);return}
    if(key==="proofs") return mountProofs(host,escape,data.engineReady);
    if (key==='create') { mount(host);return; }
    if (key==='overview') host.innerHTML=overview();
    if (key==='users') host.innerHTML=`<div class="admin-single-chart">${chart('Sessões por dia','sessions')}</div>${userTable()}`;
    if (key==='production') host.innerHTML=`<div class="admin-single-chart">${chart('Tarefas por dia','completed','failed')}</div>${jobsTable()}`;
    if (key==='collections') {host.innerHTML=collections();mountEditions(host,refresh,escape);}
    if (key==='settings') host.innerHTML=`<section class="admin-card"><h2>Serviços</h2><dl class="admin-settings">
      <div><dt>Motor de IA</dt><dd><span class="admin-pill ${data.engineReady?'good':'bad'}">${data.engineReady?'Configurado':'Indisponível'}</span></dd></div>
      <div><dt>Tarefas em andamento</dt><dd>${data.running}</dd></div><div><dt>Limite global por hora</dt><dd>${data.hourlyLimit}</dd></div>
      <div><dt>Armazenamento do catálogo</dt><dd>${escape(data.storage)}</dd></div></dl>
      <p>Credenciais e limites são configurados no servidor do Render.</p></section>`;
    if(key==='settings')void mountShop(host,escape);
    if(key==='production'||key==='settings')void mountQueue(host,data.role,escape);
  }
  async function refresh({background=false,afterMutation=false}={}) {
    if (background && refreshing) return refreshing;
    const request=++revision;
    const task=platformAPI('admin/dashboard?days='+days);
    refreshing=task;
    try {
      const updated=await task;
      if (!shell.isConnected || request!==revision) return;
      data=updated;
      loadedAt=Date.now();
      status.hidden=true;
      if (key==='create') return;
      if (key==='collections' && !afterMutation) {
        updateCollectionList();
      } else draw();
    } catch(error) {
      if (shell.isConnected && request===revision && error.status===401) {
        signOut();
        return;
      }
      if (!background) throw error;
    } finally {
      if (refreshing===task) refreshing=undefined;
    }
  }
  function updateCollectionList() {
    const current=host.querySelector('.admin-collection-grid > section');
    if (!current) return;
    const template=document.createElement('template');
    template.innerHTML=collections();
    current.replaceWith(template.content.querySelector('.admin-collection-grid > section'));
  }
  function signOut() {
    leave?.();
    mountedAdmins.delete(site);
    if (shell.isConnected) adminView(site,key,escape,mount,leave);
  }
  function show(next) {
    key=limited?'production':next;
    const [title,subtitle]=sections[key];
    shell.querySelector('.admin-heading h1').textContent=title;
    shell.querySelector('.admin-heading p').textContent=subtitle;
    shell.querySelectorAll('[data-admin-section]').forEach(link=>{
      if (link.dataset.adminSection===key) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    });
    periodLabel.hidden=!['overview','users','production'].includes(key);
    status.hidden=true;
    const saved=panelNodes.get(key);
    host=saved||document.createElement('div');
    content.replaceChildren(host);
    if (!saved) panelNodes.set(key,host);
    if (key==='collections' && saved) updateCollectionList();
    else draw();
    if (Date.now()-loadedAt>20000) void refresh({background:true});
  }
  shell.addEventListener('change',async event=>{
    if (event.target!==period) return;
    days=Number(period.value);
    sessionStorage.setItem('whiz-admin-days',String(days));
    period.disabled=true;
    status.textContent='Atualizando período…';
    status.hidden=false;
    try { await refresh(); }
    catch(error) { status.textContent=error.message;status.hidden=false; }
    finally { period.disabled=false; }
  });
  content.addEventListener('submit',async event=>{
    const form=event.target;
    if (!form.matches('[data-upload]')) return;
    event.preventDefault();
    const button=form.querySelector('button');
    const feedback=form.querySelector('[data-feedback]');
    const fields=new FormData(form);
    const file=fields.get('file');
    button.disabled=true;
    feedback.textContent='Importando…';
    try {
      await saveCollection(fields.get('title').trim()||file.name.replace(/\.pdf$/i,'').slice(0,90),file,fields.has('active'),fields.get('intro'),fields.get('cover'));
      form.reset();
      form.querySelector('[data-file-name]').textContent='';
      await refresh({afterMutation:true});
      const target=panelNodes.get('collections')?.querySelector('[data-upload] [data-feedback]');
      if (target) target.textContent='Livro importado.';
    } catch(error) {
      feedback.textContent=error.message;
    } finally { button.disabled=false; }
  });
  shell.addEventListener('click',async event=>{
    const button=event.target.closest('[data-toggle],[data-signout]');
    if (!button) return;
    button.disabled=true;
    try {
      if (button.hasAttribute('data-signout')) {
        await platformAPI('admin/session',{method:'DELETE'});
        signOut();
      } else {
        await platformAPI('admin/collections/'+button.dataset.toggle,{method:'PATCH',body:JSON.stringify({active:button.dataset.active!=='true'})});
        await refresh();
      }
    } catch(error) {
      const feedback=host.querySelector('[data-feedback]')||shell.querySelector('.admin-top span');
      feedback.textContent=error.message;
      button.disabled=false;
    }
  });
  mountedAdmins.set(site,{shell,show});
  show(key);
}
