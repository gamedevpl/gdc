import {buildField,road} from './field.js';
import {cellKey,changes} from './map-edits.js';

export function editMap(sim,lang,onClose){
  const pl=lang==='pl', tr=(a,b)=>pl?a:b;
  const dialog=document.createElement('dialog');
  dialog.className='flow-editor';
  dialog.setAttribute('aria-labelledby','flow-title');
  dialog.innerHTML=`
    <style>
    .flow-editor{width:min(1150px,97vw);height:min(820px,96dvh);max-width:98vw;max-height:98dvh;
      padding:0;background:#101420;color:#f4f4ff;border:1px solid #495269;border-radius:16px;overflow:auto}
    .flow-editor::backdrop{background:#040713db}
    .flow-editor[open]{display:grid;grid-template-columns:1fr 292px;grid-template-rows:auto minmax(0,1fr)}
    .flow-editor .bar{grid-column:1/-1;display:flex;align-items:center;padding:12px 18px;gap:12px;border-bottom:1px solid #30394f}
    .flow-editor strong{font-size:19px}
    .flow-editor small{color:#7eead9;font:12px monospace}
    .flow-editor .map{position:relative;min-width:0;background:#090e18;overflow:hidden}
    .flow-editor canvas{width:100%;height:100%;display:block;touch-action:none;cursor:crosshair}
    .flow-editor .tools{position:absolute;top:10px;left:10px;display:flex;gap:6px}
    .flow-editor button{font:600 13px var(--sans);min-height:36px;border:1px solid #414a63;
      padding:6px 11px;box-shadow:none;border-radius:8px;color:white;background:#242d44}
    .flow-editor button:hover{border-color:#6bf4de}
    .flow-editor button:disabled{opacity:.42}
    .flow-editor button[aria-pressed=true],.flow-editor .primary{background:#5cead2;color:#041a22}
    .flow-editor .panel{display:flex;flex-direction:column;gap:16px;padding:20px;overflow:auto}
    .flow-editor .pair{display:flex;gap:6px}
    .flow-editor .pair>*{flex:1}
    .flow-editor label{font-size:14px}
    .flow-editor output{float:right;color:#5cead2;font-weight:700}
    .flow-editor input{display:block;width:100%;accent-color:#5cead2;margin:8px 0;height:22px}
    .flow-editor .help{color:#b4c2d7;font-size:13px;line-height:1.45}
    @media(max-width:740px){
      .flow-editor[open]{grid-template-columns:1fr;grid-template-rows:auto minmax(210px,1fr) auto}
      .flow-editor .bar{padding:7px 10px}
      .flow-editor .panel{padding:10px;gap:7px}
      .flow-editor input{margin:2px 0}
      .flow-editor button{min-height:33px;padding:5px 8px}
    }
    </style>
    <div class="bar"><strong id="flow-title">${tr('Mapa przepływu','Flow map')}</strong>
    <small>${sim.adaptive?'Quadtree':tr('Duże pola','Large cells')}</small>
    <button data-id="cancel" style="margin-left:auto">${tr('Anuluj','Cancel')}</button></div>
    <div class="map"><canvas aria-label="${tr('Pola toru','Track cells')}"></canvas>
      <div class="tools"><button data-id="out">−</button><button data-id="in">+</button>
      <button data-id="fit">${tr('Cały tor','Fit track')}</button>
      <button data-id="pan">${tr('Przesuń','Pan')}</button></div>
    </div>
    <div class="panel">
      <small data-id="info"></small>
      <div class="help">${tr('Dotknij pola lub przeciągnij strzałkę, by zmienić kierunek.','Select a cell or drag its arrow to change direction.')}</div>
      <label>${tr('Kierunek','Heading')}<output></output><input type="range" min="-180" max="180"></label>
      <label>${tr('Prędkość docelowa','Target speed')}<output></output><input type="range" min="20" max="174"></label>
      <button data-id="brush">${tr('Maluj prędkość','Paint speed')}</button>
      <div class="pair"><button data-id="undo">${tr('Cofnij','Undo')}</button>
      <button data-id="restore">${tr('Przywróć pole','Restore cell')}</button></div>
      <button data-id="reset">${tr('Przywróć całą mapę','Restore entire map')}</button>
      <div style="margin-top:auto" class="pair"><button data-id="save">${tr('Zapisz','Save')}</button>
      <button data-id="test" class="primary">${tr('Zapisz i jedź stąd','Save & drive here')}</button></div>
    </div>`;
  document.body.append(dialog);
  const el=id=>dialog.querySelector('[data-id="'+id+'"]');
  const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d');
  const [angle,speed]=dialog.querySelectorAll('input');
  const defaults=buildField(sim.adaptive).visible;
  const cells=sim.field.visible.map(c=>({...c}));
  const car=sim.cars[0];
  const initial=sim.field.lookup(car.x,car.z);
  let index=Math.max(0,sim.field.visible.indexOf(initial));
  const history=[];
  let zoom=1,cx=480,cz=360,scale,width,height,pan=false,brush=false,drag=null;
  const path=new Path2D();
  for(const p of road) path.lineTo(p.x,p.z);
  path.closePath();
  function draw(){
    const dpr=Math.min(devicePixelRatio,2);
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    scale=zoom*Math.min(width/990,height/775);
    if(!scale)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.translate(width/2,height/2);ctx.scale(scale,scale);ctx.translate(-cx,-cz);
    ctx.lineWidth=86;ctx.strokeStyle='#6c647a';ctx.stroke(path);
    ctx.lineWidth=82;ctx.strokeStyle='#212e41';ctx.stroke(path);
    const edits=changes(cells,defaults);
    cells.forEach((cell,i)=>{
      const {x,z,w,offroad,angle,speed}=cell;
      if(Math.abs(x-cx)>width/scale/2+w || Math.abs(z-cz)>height/scale/2+w)return;
      const r=w*.48,active=i===index,edited=!!edits[cellKey(cell)];
      ctx.save();ctx.translate(x,z);
      ctx.fillStyle=active?'#fff':edited?'#7949a4':offroad?'#4b302260':'#253c52aa';
      ctx.fillRect(-r,-r,r*2,r*2);
      ctx.lineWidth=(active?2:1)/scale;
      ctx.strokeStyle=active?'#ffe386':'#8cabc331';ctx.strokeRect(-r,-r,r*2,r*2);
      ctx.rotate(angle);
      ctx.strokeStyle=active?'#111822':offroad?'#ffa345':speed<135?'#ff8b58':speed<175?'#ffda79':'#50ead2';
      ctx.lineWidth=w*.095;ctx.lineJoin='round';
      ctx.beginPath();ctx.moveTo(-r*.64,0);ctx.lineTo(r*.64,0);
      ctx.moveTo(.06*r,-.44*r);ctx.lineTo(r*.64,0);ctx.lineTo(.06*r,.44*r);ctx.stroke();ctx.restore();
    });
    const c=cells[index];
    el('info').textContent=c.w+' × '+c.w+'  /  '+(c.offroad?tr('Pobocze','Shoulder'):tr('Tor','Track'))+'  ·  Δ '+Object.keys(edits).length;
    angle.value=Math.round(c.angle*180/Math.PI);speed.value=Math.round(c.speed*.8);
    angle.previousElementSibling.value=angle.value+'°';
    speed.previousElementSibling.value=speed.value+' km/h';
    el('undo').disabled=!history.length;
    el('restore').disabled=!edits[cellKey(c)];
    el('reset').disabled=!Object.keys(edits).length;
    el('pan').setAttribute('aria-pressed',String(pan));
    el('brush').setAttribute('aria-pressed',String(brush));
    if(brush) dialog.querySelector('.help').textContent=tr('Przeciągnij po polach, żeby nadać im wybraną prędkość.','Drag across cells to apply the selected speed.');
    canvas.style.cursor=pan?'grab':'crosshair';
  }
  function remember(indices){
    history.push(indices.map(i=>[i,cells[i].angle,cells[i].speed]));
    if(history.length>80)history.shift();
  }
  for(const input of [angle,speed]){
    let changing=false;
    input.oninput=()=>{
      if(!changing)remember([index]);
      changing=true;
      if(input===angle)cells[index].angle=Number(input.value)*Math.PI/180;
      else cells[index].speed=Number(input.value)/.8;
      draw();
    };
    input.onchange=()=>{changing=false;};
  }
  el('undo').onclick=()=>{
    const batch=history.pop();
    for(const [i,angle,speed] of batch)Object.assign(cells[i],{angle,speed});
    if(!brush&&batch.length===1)index=batch[0][0];
    draw();
  };
  function restore(indices){
    remember(indices);
    for(const i of indices)cells[i]={...defaults[i]};
    draw();
  }
  el('restore').onclick=()=>restore([index]);
  el('reset').onclick=()=>restore(cells.map((_,i)=>i));
  function magnify(factor,x=cells[index].x,z=cells[index].z){
    zoom=Math.max(1,Math.min(10,zoom*factor));
    cx=zoom===1?480:x;cz=zoom===1?360:z;draw();
  }
  el('in').onclick=()=>magnify(1.7);
  el('out').onclick=()=>magnify(1/1.7);
  el('fit').onclick=()=>magnify(.01);
  const hint=dialog.querySelector('.help'),normalHint=hint.textContent;
  el('pan').onclick=()=>{pan=!pan;brush=false;hint.textContent=normalHint;draw();};
  el('brush').onclick=()=>{brush=!brush;pan=false;hint.textContent=normalHint;draw();};
  function paint(x,z){
    // Interpolate across rapid pointer movement so narrow cells are not skipped.
    const steps=Math.max(1,Math.ceil(Math.hypot(x-drag.u,z-drag.v)/5));
    for(let i=1;i<=steps;i++){
      const cell=sim.field.lookup(drag.u+(x-drag.u)*i/steps,drag.v+(z-drag.v)*i/steps);
      const n=sim.field.visible.indexOf(cell);
      if(n<0||drag.visited.has(n))continue;
      drag.visited.add(n);
      if(cells[n].speed===drag.speed)continue;
      if(!drag.changed)remember([]);
      drag.changed=true;
      history.at(-1).push([n,cells[n].angle,cells[n].speed]);
      cells[n].speed=drag.speed;
    }
    drag.u=x;drag.v=z;
  }
  function point(e){
    const rect=canvas.getBoundingClientRect();
    return [cx+(e.clientX-rect.left-width/2)/scale,cz+(e.clientY-rect.top-height/2)/scale];
  }
  canvas.onwheel=e=>{
    e.preventDefault();
    const [x,z]=point(e),factor=Math.max(1,Math.min(10,zoom*Math.exp(-e.deltaY*.002)))/zoom;
    magnify(factor,x+(cx-x)/factor,z+(cz-z)/factor);
  };
  canvas.onpointerdown=e=>{
    if(drag)return;
    const [x,z]=point(e);
    const hit=sim.field.visible.indexOf(sim.field.lookup(x,z));
    const move=pan||hit<0||e.button===1;
    if(!move&&!brush)index=hit;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cz,move};
    if(!move&&brush){
      Object.assign(drag,{speed:cells[index].speed,visited:new Set(),u:x,v:z});
      paint(x,z);
    }
    canvas.setPointerCapture(e.pointerId);draw();
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(drag.move){
      cx=Math.max(0,Math.min(960,drag.cx-dx/scale));
      cz=Math.max(0,Math.min(720,drag.cz-dy/scale));
    }else if(drag.visited){
      paint(...point(e));
    }else{
      if(Math.hypot(dx,dy)<5)return;
      if(!drag.changed)remember([index]);
      drag.changed=true;
      const [x,z]=point(e),cell=cells[index];
      cell.angle=Math.atan2(z-cell.z,x-cell.x);
    }
    draw();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  const observer=new ResizeObserver(draw);
  dialog.onkeydown=e=>e.stopPropagation();
  for(const id of ['save','test','cancel'])el(id).onclick=()=>dialog.close(id);
  dialog.onclose=()=>{
    observer.disconnect();dialog.remove();
    const id=dialog.returnValue;
    onClose(id==='save'||id==='test'?changes(cells,defaults):null,id==='test'?defaults[index]:null);
  };
  dialog.showModal();observer.observe(canvas);draw();
}
