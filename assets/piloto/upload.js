// Keep the native input for keyboard, mobile camera and form validation.
export function filePicker(attributes,{title='Escolher fotos',hint='JPG, PNG ou WebP'}={}) {
  return `<span class="file-picker" data-file-picker>
    <input type="file" ${attributes} aria-label="${title}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>
    <span><strong>${title}</strong><small>${hint}</small><small data-file-name aria-live="polite"></small></span>
  </span>`;
}

const zone=event=>event.target.closest?.('[data-file-picker]');
document.addEventListener('change',event=>{
  const picker=zone(event);
  if (picker && event.target.type==='file') picker.querySelector('[data-file-name]').textContent=Array.from(event.target.files,file=>file.name).join(', ');
},true);
for (const type of ['dragover','dragleave','drop']) {
  document.addEventListener(type,event=>{
    const picker=zone(event);
    if (!picker) return;
    event.preventDefault();
    const input=picker.querySelector('input');
    picker.classList.toggle('is-dragging',type==='dragover'&&!input.disabled);
    if (type!=='drop' || input.disabled || !event.dataTransfer.files.length) return;
    const transfer=new DataTransfer();
    const files=Array.from(event.dataTransfer.files);
    (input.multiple?files:files.slice(0,1)).forEach(file=>transfer.items.add(file));
    input.files=transfer.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  });
}
