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
