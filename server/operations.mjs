import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const day=86400000;
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
const dateKey=time=>dayFormat.format(time);

export function createOperations(directory) {
  const path=join(directory,'operations.json');
  let queue=Promise.resolve();
  async function read() {
    try { return JSON.parse(await readFile(path,'utf8')); }
    catch(error) { if (error.code==='ENOENT') return {access:[],jobs:[]}; throw error; }
  }
  function record(group,event) {
    const next=queue.then(async()=>{
      const data=await read();
      const cutoff=Date.now()-30*day;
      const entries=data[group].filter(item=>item.at>=cutoff);
      const last=group==='access' && entries.findLast(item=>item.id===event.id);
      if (last && last.name===event.name && Date.now()-last.at<15*60_000 && dateKey(last.at)===dateKey(Date.now())) return;
      data[group]=[...entries,{at:Date.now(),...event}].slice(-8000);
      await mkdir(directory,{recursive:true});
      await writeFile(path+'.tmp',JSON.stringify(data),{mode:0o600});
      await rename(path+'.tmp',path);
    });
    queue=next.catch(()=>{});
    return next;
  }
  return {
    record,
    flush:()=>queue,
    async report(days) {
      await queue;
      const data=await read();
      const series=Array.from({length:days},(_,i)=>({date:dateKey(Date.now()-(days-i-1)*day),sessions:0,completed:0,failed:0}));
      const grouped=new Map(series.map(item=>[item.date,{row:item,unique:new Set()}]));
      const sessions=new Map();
      for (const {id,at,name} of data.access) {
        const entry=grouped.get(dateKey(at));
        if (!entry) continue;
        entry.unique.add(id);
        sessions.set(id,{name,at,id:id.slice(0,8)});
      }
      for (const {row,unique} of grouped.values()) row.sessions=unique.size;
      const jobs=data.jobs.filter(job=>grouped.has(dateKey(job.at)));
      for (const job of jobs) grouped.get(dateKey(job.at)).row[job.status]++;
      return {series,sessions:sessions.size,users:[...sessions.values()].sort((a,b)=>b.at-a.at).slice(0,200),
        totalJobs:jobs.length,jobs:jobs.slice(-100).reverse()};
    }
  };
}
