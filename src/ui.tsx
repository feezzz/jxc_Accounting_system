import {useEffect, useRef, useId,type ReactNode, type CSSProperties} from 'react'
import {Smartphone, Wine, ReceiptText, Boxes, Shapes, X, Wallet, Headphones, Wrench, ChevronDown, Check, Inbox} from 'lucide-react'
import {details, type Product, type Category} from './ledger'

export const icons:Record<string,typeof Smartphone>={phone:Smartphone,wine:Wine,invoice:ReceiptText,other:Boxes}
export function CatIcon({id,size=18}:{id:string,size?:number}){
  const Icon=Object.hasOwn(icons,id)?icons[id]:Shapes
  return <Icon size={size}/>
}
export const accent=(color:string)=>({'--accent':color} as CSSProperties)
export function Dot({color}:{color:string}){return <i className="dot" style={{background:color,color}}/>}
export function CategoryText({c}:{c?:Category}){
  return <span className="cat-text"><Dot color={c?.color||'#98a5b8'}/>{c?.name||'公共费用'}</span>
}
export function Brand(){
  return <div className="brand">
    <svg width="43" height="40" viewBox="0 0 48 44" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="alloy" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#edffff"/><stop offset=".54" stopColor="#56e7ff"/><stop offset="1" stopColor="#3667ff"/></linearGradient>
        <linearGradient id="wing" x1="1" x2=".1" y2=".9"><stop stopColor="#d4f8ff"/><stop offset="1" stopColor="#7272ff"/></linearGradient>
      </defs>
      <path d="m1 14 44-10-29 19-5 15 1-18Z" fill="url(#alloy)"/>
      <path d="M45 4 30 38 18 25Z" fill="url(#wing)"/>
      <path d="m18 25 12 13-15-6Z" fill="#4774ff"/>
    </svg>
    <strong>盈记<span>进销存</span></strong>
  </div>
}
export function Avatar(){
  return <svg className="avatar" width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
    <defs>
      <linearGradient id="visor" x2=".9" y2=".7"><stop stopColor="#62ecff"/><stop offset=".26" stopColor="#338cf5"/><stop offset=".51" stopColor="#222c64"/><stop offset="1" stopColor="#181d3c"/></linearGradient>
      <linearGradient id="suit" x2=".8" y2=".5"><stop stopColor="#f6ffff"/><stop offset="1" stopColor="#99a9ed"/></linearGradient>
    </defs>
    <circle cx="20" cy="20" r="20" fill="#202e59"/>
    <path d="M5 34Q6 25 21 25T36 33V42H5Z" fill="url(#suit)"/>
    <rect x="6" y="6" width="27" height="24" rx="11.5" fill="url(#suit)"/>
    <rect x="8" y="10" width="21" height="16" rx="7.5" fill="url(#visor)"/>
    <path d="M11 17Q12 12 17 13" stroke="white" fill="none" strokeWidth="1.6" strokeLinecap="round"/>
    <path d="M15 23Q23 26 27 19" stroke="#9b81ff" fill="none" strokeWidth="1.2"/>
    <path d="M30 14h4v10h-4zm-17 19h11v5H13z" fill="#41538e"/>
    <path d="M15 35h5" stroke="#71faff" strokeWidth="1.8"/>
  </svg>
}

function Miniature({p}:{p?:Product}){
  const uid=useId().replaceAll(':','')
  if(!p)return <span className="thumb expense"><Wallet size={21}/></span>
  if(p.cat==='phone'){
    const bg=p.color.includes('白')?'#e7edf1':p.color.includes('黑')?'#424752':p.color.includes('沙')?'#e0bfa3':'#bdb6ab'
    return <span className="thumb phone"><svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
      <defs><linearGradient id={uid} x2="1" y2="1"><stop stopColor="#16191e"/><stop offset=".48" stopColor="#7a6d61"/><stop offset=".53" stopColor="#eee5d3"/><stop offset=".59" stopColor="#433a34"/><stop offset="1" stopColor="#171925"/></linearGradient></defs>
      <rect x="15" y="3" width="18.7" height="34" rx="4" fill={'url(#'+uid+')'} stroke="#1d1e1f" strokeWidth="1.5"/>
      <rect x="21" y="5" width="7" height="1.7" rx="1" fill="#121313"/>
      <rect x="5" y="3" width="18" height="34" rx="3.5" fill={bg} stroke="#746e68" strokeWidth=".8"/>
      <rect x="6" y="4" width="11.5" height="12" rx="3" fill="#ffffff44" stroke="#3335" strokeWidth=".4"/>
      {[[9,7.3],[9,12.6],[14,10]].map(([x,y])=><circle key={y} cx={x} cy={y} r="2.3" fill="#1e2431" stroke="#797064" strokeWidth=".75"/>)}
      <circle cx="14" cy="21" r="2" fill="#19171733"/>
    </svg></span>
  }
  if(p.cat==='wine')return <span className="thumb wine"><svg width="37" height="37" viewBox="0 0 40 40" aria-hidden="true">
    <path d="m7 5 11-2 5 2v30l-11 2-5-2Z" fill="#e7ce9a"/><path d="m7 5 10 1v30L7 35Z" fill="#f7ebc8"/><path d="M7 14h10v11H7Z" fill="#d73d24"/>
    <path d="M22 9h6v6q4 2 4 6v13q0 3-7 3t-7-3V21q0-4 4-6Z" fill="#fffdfa" stroke="#cdbaa7" strokeWidth="1"/>
    <path d="M22 4h6v6h-6zM18 22h14v10H18z" fill="#dc3326"/>
    <path d="m18 29 14-6v3l-14 6ZM22 8h6v1h-6z" fill="#ffde89"/>
    <path d="M22 11q4 1 9 7" fill="none" stroke="#cf3420" strokeWidth="2"/>
  </svg></span>
  const Icon=p.cat==='invoice'?ReceiptText:p.id==='pods'?Headphones:p.id==='care'?Wrench:Boxes
  return <span className={'thumb '+(p.cat==='invoice'?'invoice':'other')}><Icon size={22}/></span>
}
export function Item({p,name,sub}:{p?:Product,name?:string,sub?:string}){
  return <span className="item"><Miniature p={p}/><span><strong>{p?.name||name}</strong>{(sub||(p&&details(p)))&&<small>{sub||(p&&details(p))}</small>}</span></span>
}

export function Modal({title,children,close,small=false}:{title:string,children:ReactNode,close:()=>void,small?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  const id=useId()
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLInputElement>('[data-focus]')?.focus()
    const scroll=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{dialog.close();document.body.style.overflow=scroll}
  },[])
  return <dialog ref={ref} className={small?'small':''} aria-labelledby={id}
    onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="modal-content">
      <div className="modal-head"><h2 id={id}>{title}</h2><button className="icon-btn" onClick={close} aria-label="关闭"><X size={21}/></button></div>
      {children}
    </div>
  </dialog>
}
export function Empty({children='暂无数据'}:{children?:ReactNode}){
  return <div className="empty"><Inbox size={30}/>{children}</div>
}
export function Picker({value,onChange,options,label,className=''}:{value:string,onChange:(id:string)=>void,options:{id:string,name:string}[],label:string,className?:string}){
  return <div className={'picker '+className}>
    <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select><ChevronDown size={15}/>
  </div>
}
export function Choice({name,active,action}:{name:string,active:boolean,action:()=>void}){
  return <button className={'choice '+(active?'chosen':'')} onClick={action}>{name}{active&&<Check size={16}/>}</button>
}

