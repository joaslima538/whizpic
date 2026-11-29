import {composeCover,linesFor} from './cover.js';

const pixels=1440;

async function storyPage(page, source, number) {
  const art=new Image();
  art.src=source;
  await art.decode();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=pixels;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff8ea';
  ctx.fillRect(0,0,pixels,pixels);

  let size=46;
  let lines;
  do {
    ctx.font=`${size}px Georgia, serif`;
    lines=linesFor(ctx,page.body.trim(),pixels-222);
    if (lines.length<=6 && lines.every(line=>ctx.measureText(line).width<=pixels-222)) break;
    size-=2;
  } while (size>30);
  const artHeight=Math.min(989,pixels-243-lines.length*size*1.3);
  const width=pixels-72;
  const scale=Math.max(width/art.naturalWidth,artHeight/art.naturalHeight);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(36,36,width,artHeight,10);
  ctx.clip();
  ctx.drawImage(art,(pixels-art.naturalWidth*scale)/2,36+(artHeight-art.naturalHeight*scale)/2,art.naturalWidth*scale,art.naturalHeight*scale);
  ctx.restore();

  ctx.strokeStyle='#c69b62';
  ctx.lineWidth=2;
  ctx.strokeRect(24,24,pixels-48,pixels-48);
  ctx.textAlign='center';
  ctx.fillStyle='#674681';
  ctx.font='600 24px Georgia, serif';
  ctx.fillText('◆',pixels/2,artHeight+81);
  ctx.fillStyle='#332345';
  ctx.font='bold 53px Georgia, serif';
  ctx.fillText(page.heading,pixels/2,artHeight+145,pixels-180);
  ctx.font=`${size}px Georgia, serif`;
  lines.forEach((line,index)=>ctx.fillText(line,pixels/2,artHeight+210+index*size*1.3,pixels-180));
  ctx.fillStyle='#755e84';
  ctx.font='25px Georgia, serif';
  ctx.fillText(String(number),pixels/2,pixels-45);
  return canvas.toDataURL('image/jpeg',.9);
}

export async function bookPDF(plan, images) {
  const sheets=[await composeCover(images[-1],plan.title)];
  for (const [index,page] of plan.pages.entries()) {
    sheets.push(await storyPage(page,images[index],index+1));
  }

  const encoder=new TextEncoder();
  const chunks=[];
  const offsets=[0];
  let length=0;
  function append(value) {
    const bytes=typeof value==='string'?encoder.encode(value):value;
    chunks.push(bytes);
    length+=bytes.length;
  }
  function object(id, dictionary, stream) {
    offsets[id]=length;
    append(`${id} 0 obj\n${dictionary}\n`);
    if (stream) {
      append('stream\n');
      append(stream);
      append('\nendstream\n');
    }
    append('endobj\n');
  }
  append('%PDF-1.4\n%âãÏÓ\n');
  object(1,'<< /Type /Catalog /Pages 2 0 R >>');
  const kids=sheets.map((_,index)=>`${3+index*3} 0 R`).join(' ');
  object(2,`<< /Type /Pages /Count ${sheets.length} /Kids [${kids}] >>`);
  const side=595.276;
  const draw=encoder.encode(`q\n${side} 0 0 ${side} 0 0 cm\n/Art Do\nQ\n`);
  for (const [index,sheet] of sheets.entries()) {
    const id=3+index*3;
    const dim=index===0?1024:pixels;
    const jpeg=Uint8Array.from(atob(sheet.split(',')[1]),char=>char.charCodeAt(0));
    object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${side} ${side}] /Resources << /XObject << /Art ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
    object(id+1,`<< /Type /XObject /Subtype /Image /Width ${dim} /Height ${dim} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,jpeg);
    object(id+2,`<< /Length ${draw.length} >>`,draw);
  }
  const xref=length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10,'0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:'application/pdf'});
}
