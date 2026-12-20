import React from 'react';
import { Grid3X3, ArrowDown, ArrowUp, Copy, Minus, Plus, Trash2, X } from 'lucide-react';
import { pipAnchor, pipGeometry, pipPose } from '../editor/pip';
import type { LayerTrack, OverlayLayer } from '../editor/types';

type Props = {
  layer:OverlayLayer; time:number; ratio:number; aspect:number; tracks:LayerTrack[];
  move:(x:number,y:number)=>void; resize:(scale:number)=>void;
  reorder:(dir:-1|1)=>void; transfer:(track:string)=>void;
  duplicate:()=>void; remove:()=>void; close:()=>void;
};

export function PipBar({layer,time,ratio,aspect,tracks,move,resize,reorder,transfer,duplicate,remove,close}:Props) {
  const [open,setOpen] = React.useState(false);
  const pose = pipPose(layer,time);
  const box = pipGeometry(layer,time,ratio,1,aspect);
  const index = tracks.findIndex(t=>t.id===layer.trackId);
  return <div className="pip-shell"><div className="pip-bar" role="toolbar" aria-label="Ajustar sobreposição">
    <button aria-label="Concluir ajuste" title="Concluir" onClick={close}><X size={17}/></button>
    <button aria-label="Posições rápidas" aria-expanded={open} onClick={()=>setOpen(!open)}><Grid3X3 size={17}/>Posição</button>
    <select aria-label="Mover para outra faixa" value={layer.trackId} onChange={e=>transfer(e.target.value)}>
      {[...tracks].reverse().map(t=><option key={t.id} value={t.id} disabled={!t.visible}>{t.name}</option>)}
      <option value="new">+ Nova faixa</option>
    </select>
    <button aria-label="Diminuir PiP" disabled={pose.scale<=0.2} onClick={()=>resize(Math.max(.2,pose.scale-.1))}><Minus size={16}/></button>
    <button aria-label="Restaurar tamanho do PiP" onClick={()=>resize(1)}>{Math.round(pose.scale*100)}%</button>
    <button aria-label="Aumentar PiP" disabled={pose.scale>=2.5} onClick={()=>resize(Math.min(2.5,pose.scale+.1))}><Plus size={16}/></button>
    <button title="Trazer faixa para frente" disabled={index===tracks.length-1} onClick={()=>reorder(1)}><ArrowUp size={15}/>Frente</button>
    <button title="Enviar faixa para trás" disabled={index<=0} onClick={()=>reorder(-1)}><ArrowDown size={15}/>Trás</button>
    <button aria-label="Duplicar PiP" onClick={duplicate}><Copy size={16}/></button>
    <button aria-label="Excluir PiP" onClick={remove}><Trash2 size={16}/></button>
  </div>
  {open && <div className="pip-presets">
    <span>Posição na tela</span>
    <div className="pip-grid" aria-label="Posições rápidas">
      {['superior esquerda','superior central','superior direita','esquerda','centro','direita','inferior esquerda','inferior central','inferior direita'].map((title,i)=>{
        const {x,y}=pipAnchor(box,ratio,i%3-1,Math.floor(i/3)-1);
        return <button key={title} aria-label={'Posição '+title} title={title}
          aria-pressed={Math.abs(x-pose.x)<0.001 && Math.abs(y-pose.y)<0.001}
          onClick={()=>{move(x,y);setOpen(false)}}/>;
      })}
    </div>
  </div>}
  </div>;
}
