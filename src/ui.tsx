import {createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode} from 'react'
import {Smartphone, Wine, ReceiptText, Boxes, Shapes, X, Wallet, Headphones, Wrench, ChevronDown, Check, Inbox} from 'lucide-react'
import {details, type Product, type Category} from './ledger'
import type {Theme} from './themes'

export const icons:Record<string,typeof Smartphone>={phone:Smartphone,wine:Wine,invoice:ReceiptText,other:Boxes}
export function CatIcon({id,size=18}:{id:string,size?:number}){
  const Icon=Object.hasOwn(icons,id)?icons[id]:Shapes
  return <Icon size={size}/>
}
export const accent=(color:string)=>({'--accent':color} as CSSProperties)
export function Dot({color}:{color:string}){return <i className="dot" style={{background:color,color}}/>}
export function CategoryText({c}:{c?:Category}){
  return <span className="cat-text"><Dot color={c?.color||'#94a3b8'}/>{c?.name||'公共费用'}</span>
}
export function Brand({theme='doodle'}:{theme?:Theme}){
  return <div className="brand">
    {theme==='doodle'?<svg width="36" height="36" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="4" y="5" width="30" height="31" rx="6" fill="#fde047" stroke="#1e1d1a" strokeWidth="2.4"/>
      <rect x="7" y="4" width="28" height="30" rx="5" fill="#fffdf8" stroke="#1e1d1a" strokeWidth="2.4"/>
      <path d="M12 13h16M12 19h11M12 25h14" stroke="#1e1d1a" strokeWidth="2.2" strokeLinecap="round"/>
      <circle cx="29" cy="24" r="5" fill="#5eead4" stroke="#1e1d1a" strokeWidth="2"/>
    </svg>:theme==='cartoon'?<svg width="36" height="36" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="34" height="33" rx="11" fill="#38b6ff" stroke="#2d2638" strokeWidth="2.5"/>
      <path d="M6 14 h28 v3 c0 3-2.5 5-5 5 s-4.5-2-4.5-4.5 c0 2.5-2 4.5-4.5 4.5 s-4.5-2-4.5-4.5 c0 2.5-2 4.5-4.5 4.5 s-5-2-5-5 Z" fill="#ff7a8a" stroke="#2d2638" strokeWidth="2.2" strokeLinejoin="round"/>
      <rect x="13" y="23" width="14" height="11" rx="3" fill="#fffbf2" stroke="#2d2638" strokeWidth="2.2"/>
      <circle cx="20" cy="28.5" r="2.2" fill="#ffd23f"/>
    </svg>:<svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="32" height="32" rx="8" fill="#2c5e4f"/>
      <path d="M12 14h16M12 20h10M12 26h14" stroke="#f6f3ec" strokeWidth="2.2" strokeLinecap="round"/>
      <circle cx="28" cy="20" r="3" fill="#d46a43"/>
    </svg>}
    <strong>盈记<span>进销存</span></strong>
  </div>
}
export function Avatar({theme='doodle'}:{theme?:Theme}){
  if(theme==='cartoon'){
    return <svg className="avatar" width="30" height="30" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#ffd23f" stroke="#2d2638" strokeWidth="2.2"/>
      <path d="M12 16 L9 8 L18 12 Z M28 16 L31 8 L22 12 Z" fill="#f59e42" stroke="#2d2638" strokeWidth="2" strokeLinejoin="round"/>
      <circle cx="20" cy="22" r="11" fill="#f59e42" stroke="#2d2638" strokeWidth="2"/>
      <ellipse cx="20" cy="25" rx="9" ry="7" fill="#fff7ea"/>
      <circle cx="16" cy="21" r="1.8" fill="#2d2638"/><circle cx="24" cy="21" r="1.8" fill="#2d2638"/>
      <ellipse cx="20" cy="24" rx="2.2" ry="1.5" fill="#2d2638"/>
    </svg>
  }
  return <svg className="avatar" width="30" height="30" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="18.5" fill={theme==='doodle'?'#5eead4':'#e6eee9'} stroke={theme==='doodle'?'#1e1d1a':'#2c5e4f'} strokeWidth="2"/>
    <circle cx="20" cy="15.5" r="6" fill={theme==='doodle'?'#fffdf8':'#2c5e4f'} stroke={theme==='doodle'?'#1e1d1a':'none'} strokeWidth="2"/>
    <path d="M9.5 32.5 Q12 24 20 24 T30.5 32.5" fill={theme==='doodle'?'#fde047':'#2c5e4f'} stroke={theme==='doodle'?'#1e1d1a':'none'} strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

function Miniature({p}:{p?:Product}){
  if(!p)return <span className="thumb expense"><Wallet size={19}/></span>
  if(p.cat==='phone'){
    const bg=p.color.includes('白')?'#f1f5f9':p.color.includes('黑')?'#334155':p.color.includes('沙')?'#e8cba8':'#cbd5e1'
    return <span className="thumb phone"><svg width="32" height="32" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="11" y="4" width="18" height="32" rx="4" fill={bg} stroke="currentColor" strokeWidth="2"/>
      <rect x="16" y="7" width="8" height="2" rx="1" fill="currentColor"/>
      <circle cx="16" cy="14" r="1.8" fill="currentColor"/><circle cx="16" cy="19" r="1.8" fill="currentColor"/>
      <circle cx="20" cy="31" r="1.6" fill="currentColor"/>
    </svg></span>
  }
  if(p.cat==='wine')return <span className="thumb wine"><svg width="32" height="32" viewBox="0 0 40 40" aria-hidden="true">
    <path d="M16 5 h8 v7 c0 3 6 5 6 10 v11 c0 2.5-2 3.5-10 3.5 s-10-1-10-3.5 V22 c0-5 6-7 6-10 Z" fill="#fffaf0" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
    <rect x="16" y="4" width="8" height="4.5" rx="1" fill="#e11d48" stroke="currentColor" strokeWidth="1.6"/>
    <rect x="12" y="21" width="16" height="9" rx="1.5" fill="#fde047" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M12 27 l16-4" stroke="#e11d48" strokeWidth="2"/>
  </svg></span>
  const Icon=p.cat==='invoice'?ReceiptText:p.id==='pods'?Headphones:p.id==='care'?Wrench:Boxes
  return <span className={'thumb '+(p.cat==='invoice'?'invoice':'other')}><Icon size={19}/></span>
}
export function Item({p,name,sub}:{p?:Product,name?:string,sub?:string}){
  return <span className="item"><Miniature p={p}/><span><strong>{p?.name||name}</strong>{(sub||(p&&details(p)))&&<small>{sub||(p&&details(p))}</small>}</span></span>
}

const ModalCloseContext=createContext<(()=>void)|null>(null)
export function useModalClose(fallback:()=>void){
  return useContext(ModalCloseContext)||fallback
}

function isCalm(){
  return !!document.querySelector('.layout.calm')||matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function Modal({title,children,close,small=false,className=''}:{title:string,children:ReactNode,close:()=>void,small?:boolean,className?:string}){
  const ref=useRef<HTMLDialogElement>(null)
  const timer=useRef<number>(0)
  const [closing,setClosing]=useState(false)
  const id=useId()
  function requestClose(){
    if(closing)return
    if(isCalm()){close();return}
    setClosing(true)
    timer.current=window.setTimeout(()=>close(),175)
  }
  useEffect(()=>{
    const dialog=ref.current!
    if(!dialog.open)dialog.showModal()
    dialog.querySelector<HTMLInputElement>('[data-focus]')?.focus()
    const scroll=document.body.style.overflow
    document.body.style.overflow='hidden'
    return ()=>{
      clearTimeout(timer.current)
      if(dialog.open)dialog.close()
      document.body.style.overflow=scroll
    }
  },[])
  return <ModalCloseContext.Provider value={requestClose}>
    <dialog ref={ref} className={[small?'small':'',closing?'closing':'',className].filter(Boolean).join(' ')} aria-labelledby={id}
      onCancel={e=>{e.preventDefault();requestClose()}} onClick={e=>{if(e.target===ref.current)requestClose()}}>
      <div className="modal-content">
        <div className="modal-head"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" onClick={requestClose} aria-label="关闭"><X size={20}/></button></div>
        {children}
      </div>
    </dialog>
  </ModalCloseContext.Provider>
}

export function AnimatedPop({open,className='',children}:{open:boolean,className?:string,children:ReactNode}){
  const [mounted,setMounted]=useState(open)
  const [leaving,setLeaving]=useState(false)
  useEffect(()=>{
    if(open){setMounted(true);setLeaving(false);return}
    if(!mounted)return
    if(isCalm()){setMounted(false);return}
    setLeaving(true)
    const t=window.setTimeout(()=>{setMounted(false);setLeaving(false)},140)
    return ()=>clearTimeout(t)
  },[open,mounted])
  if(!mounted)return null
  return <div className={'popover '+(leaving?'closing ':'')+className}>{children}</div>
}

export function Empty({children='暂无数据'}:{children?:ReactNode}){
  return <div className="empty"><Inbox size={28}/>{children}</div>
}

export function Picker({value,onChange,options,label,className=''}:{value:string,onChange:(id:string)=>void,options:{id:string,name:string}[],label:string,className?:string}){
  const [open,setOpen]=useState(false)
  const [focusIdx,setFocusIdx]=useState(-1)
  const [pos,setPos]=useState<{top:number,left:number,minWidth:number,maxWidth:number,up:boolean}>()
  const wrapRef=useRef<HTMLDivElement>(null)
  const btnRef=useRef<HTMLButtonElement>(null)
  const menuRef=useRef<HTMLDivElement>(null)
  const listId=useId()
  const current=options.find(o=>o.id===value)||options[0]

  function computePosition(){
    const btn=btnRef.current
    if(!btn)return
    const r=btn.getBoundingClientRect()
    const spaceBelow=window.innerHeight-r.bottom-12
    const spaceAbove=r.top-12
    const estHeight=Math.min(280,options.length*38+16)
    const up=spaceBelow<estHeight&&spaceAbove>spaceBelow
    const maxWidth=Math.min(window.innerWidth-24,Math.max(r.width,300))
    const minWidth=Math.min(maxWidth,Math.max(r.width,168))
    const left=Math.max(12,Math.min(r.left,window.innerWidth-minWidth-12))
    setPos({top:up?r.top-6:r.bottom+6,left,minWidth,maxWidth,up})
  }

  function toggle(){
    if(open){setOpen(false);return}
    computePosition()
    const idx=Math.max(0,options.findIndex(o=>o.id===value))
    setFocusIdx(idx)
    setOpen(true)
  }

  function pick(id:string){
    onChange(id)
    setOpen(false)
    btnRef.current?.focus()
  }

  useEffect(()=>{
    if(!open)return
    const onDown=(e:MouseEvent)=>{
      if(!wrapRef.current?.contains(e.target as Node))setOpen(false)
    }
    const onScroll=(e:Event)=>{
      if(menuRef.current&&e.target instanceof Node&&menuRef.current.contains(e.target))return
      setOpen(false)
    }
    const onResize=()=>setOpen(false)
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);btnRef.current?.focus()}
      else if(e.key==='ArrowDown'){e.preventDefault();setFocusIdx(i=>(i+1)%Math.max(1,options.length))}
      else if(e.key==='ArrowUp'){e.preventDefault();setFocusIdx(i=>(i-1+options.length)%Math.max(1,options.length))}
      else if(e.key==='Home'){e.preventDefault();setFocusIdx(0)}
      else if(e.key==='End'){e.preventDefault();setFocusIdx(options.length-1)}
      else if(e.key==='Enter'||e.key===' '){
        if(focusIdx>=0&&options[focusIdx]){e.preventDefault();pick(options[focusIdx].id)}
      }
    }
    document.addEventListener('mousedown',onDown)
    window.addEventListener('scroll',onScroll,true)
    window.addEventListener('resize',onResize)
    window.addEventListener('keydown',onKey,true)
    return ()=>{
      document.removeEventListener('mousedown',onDown)
      window.removeEventListener('scroll',onScroll,true)
      window.removeEventListener('resize',onResize)
      window.removeEventListener('keydown',onKey,true)
    }
  },[open,focusIdx,options])

  useEffect(()=>{
    if(!open||focusIdx<0)return
    menuRef.current?.querySelector<HTMLElement>(`[data-idx="${focusIdx}"]`)?.scrollIntoView({block:'nearest'})
  },[open,focusIdx])

  return <div ref={wrapRef} className={'picker '+(open?'open ':'')+className}>
    <button ref={btnRef} type="button" className="picker-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open?listId:undefined} onClick={toggle}>
      <span>{current?.name??''}</span>
      <ChevronDown size={15} className="chevron"/>
    </button>
    {open&&pos&&<div ref={menuRef} id={listId} role="listbox" aria-label={label} className={'picker-menu'+(pos.up?' up':'')}
      style={{top:pos.top,left:pos.left,minWidth:pos.minWidth,maxWidth:pos.maxWidth}}>
      {options.map((o,i)=>{
        const selected=o.id===value
        const highlighted=i===focusIdx
        return <button key={o.id} type="button" role="option" aria-selected={selected} data-idx={i}
          className={'picker-opt'+(selected?' selected':'')+(highlighted?' hi':'')}
          onMouseEnter={()=>setFocusIdx(i)} onClick={()=>pick(o.id)}>
          <span>{o.name}</span>{selected&&<Check size={14}/>}
        </button>
      })}
    </div>}
  </div>
}

export function Segmented<T extends string>({value,onChange,options,label,className='',size='sm'}:{
  value:T,onChange:(v:T)=>void,options:{id:T,name:ReactNode,title?:string}[],label:string,className?:string,size?:'sm'|'md'|'lg'
}){
  const hostRef=useRef<HTMLDivElement>(null)
  const [thumb,setThumb]=useState<{left:number,width:number,ready:boolean}>({left:0,width:0,ready:false})

  useLayoutEffect(()=>{
    const host=hostRef.current
    if(!host)return
    const measure=()=>{
      const active=host.querySelector<HTMLElement>('[aria-pressed="true"]')
      if(!active)return
      setThumb({left:active.offsetLeft,width:active.offsetWidth,ready:true})
    }
    measure()
    const ro=new ResizeObserver(measure)
    ro.observe(host)
    return ()=>ro.disconnect()
  },[value,options.length])

  return <div ref={hostRef} className={`seg seg-${size} ${className}`} role="group" aria-label={label}>
    {thumb.ready&&<span className="seg-thumb" aria-hidden="true" style={{transform:`translateX(${thumb.left}px)`,width:thumb.width}}/>}
    {options.map(o=><button key={o.id} type="button" title={o.title} aria-pressed={value===o.id} onClick={()=>onChange(o.id)}>{o.name}</button>)}
  </div>
}

export function Choice({name,active,action}:{name:string,active:boolean,action:()=>void}){
  return <button type="button" className={'choice '+(active?'chosen':'')} onClick={action}>{name}{active&&<Check size={16}/>}</button>
}
