function linesFor(ctx, title, width) {
  const lines=[];
  let line='';
  for (const word of title.split(/\s+/)) {
    const next=line?`${line} ${word}`:word;
    if (line && ctx.measureText(next).width>width) { lines.push(line); line=word; }
    else line=next;
  }
  if (line) lines.push(line);
  return lines;
}

export async function composeCover(source, title) {
  const art=new Image();
  art.src=source;
  await art.decode();

  const canvas=document.createElement('canvas');
  const width=1024;
  const height=1536;
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext('2d');
  const scale=Math.max(width/art.naturalWidth,height/art.naturalHeight);
  const artWidth=art.naturalWidth*scale;
  const artHeight=art.naturalHeight*scale;
  ctx.drawImage(art,(width-artWidth)/2,(height-artHeight)*.38,artWidth,artHeight);

  const shade=ctx.createLinearGradient(0,0,0,height*.37);
  shade.addColorStop(0,'rgba(13,10,27,.87)');
  shade.addColorStop(.62,'rgba(13,10,27,.66)');
  shade.addColorStop(1,'rgba(13,10,27,0)');
  ctx.fillStyle=shade;
  ctx.fillRect(0,0,width,height*.37);

  ctx.strokeStyle='#eed8a1';
  ctx.globalAlpha=.72;
  ctx.lineWidth=3;
  ctx.strokeRect(42,42,width-84,height-84);
  ctx.lineWidth=1;
  ctx.strokeRect(54,54,width-108,height-108);
  for (const [x,y,sx,sy] of [[56,56,1,1],[width-56,56,-1,1],[56,height-56,1,-1],[width-56,height-56,-1,-1]]) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(sx,sy);
    ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(0,49);
    ctx.quadraticCurveTo(13,17,49,0);
    ctx.moveTo(0,25);
    ctx.quadraticCurveTo(8,7,26,0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha=1;
  ctx.textAlign='center';
  ctx.fillStyle='#f5d899';
  ctx.font='700 24px system-ui';
  ctx.fillText('W H I Z P I C',width/2,106);
  ctx.beginPath();
  ctx.moveTo(width/2-94,126);
  ctx.lineTo(width/2+94,126);
  ctx.stroke();

  const name=title.trim()||'Uma história WhizPic';
  let size=105;
  let lines;
  do {
    ctx.font=`bold ${size}px Georgia, serif`;
    lines=linesFor(ctx,name,width*.82);
    if (lines.length<=3 && lines.every(line=>ctx.measureText(line).width<=width*.82)) break;
    size-=3;
  } while (size>20);
  ctx.font=`bold ${size}px Georgia, serif`;
  const foil=ctx.createLinearGradient(0,155,0,430);
  foil.addColorStop(0,'#fff5dc');
  foil.addColorStop(.63,'#f9e6ac');
  foil.addColorStop(1,'#e5ba68');
  ctx.fillStyle=foil;
  ctx.shadowColor='rgba(9,5,16,.78)';
  ctx.shadowBlur=8;
  const step=size*1.05;
  const y=132+size;
  lines.forEach((line,index)=>ctx.fillText(line,width/2,y+index*step,width*.82));
  return canvas.toDataURL('image/jpeg',.93);
}
