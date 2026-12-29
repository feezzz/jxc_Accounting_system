import {createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode} from 'react'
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
    timer.current=window.setTimeout(()=>close(),195)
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
        <div className="modal-head"><h2 id={id}>{title}</h2><button type="button" className="icon-btn" onClick={requestClose} aria-label="关闭"><X size={21}/></button></div>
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
    const t=window.setTimeout(()=>{setMounted(false);setLeaving(false)},155)
    return ()=>clearTimeout(t)
  },[open,mounted])
  if(!mounted)return null
  return <div className={'popover '+(leaving?'closing ':'')+className}>{children}</div>
}

export function Empty({children='暂无数据'}:{children?:ReactNode}){
  return <div className="empty"><Inbox size={30}/>{children}</div>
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

export function useSpotlight(enabled:boolean){
  useEffect(()=>{
    if(!enabled)return
    let raf=0, lastCard:HTMLElement|null=null, lastMetric:HTMLElement|null=null
    let px=0, py=0, target:EventTarget|null=null
    const clear=(el:HTMLElement|null)=>{
      if(el)el.removeAttribute('data-spot')
    }
    const update=()=>{
      raf=0
      const el=target instanceof HTMLElement?target:null
      const card=el?.closest<HTMLElement>('.card, .metrics')??null
      const metric=el?.closest<HTMLElement>('.metric')??null
      if(lastCard&&lastCard!==card)clear(lastCard)
      if(lastMetric&&lastMetric!==metric)clear(lastMetric)
      if(card){
        const r=card.getBoundingClientRect()
        card.style.setProperty('--mx',(px-r.left).toFixed(1)+'px')
        card.style.setProperty('--my',(py-r.top).toFixed(1)+'px')
        card.setAttribute('data-spot','1')
      }
      if(metric){
        const r=metric.getBoundingClientRect()
        metric.style.setProperty('--mx',(px-r.left).toFixed(1)+'px')
        metric.style.setProperty('--my',(py-r.top).toFixed(1)+'px')
        metric.setAttribute('data-spot','1')
      }
      lastCard=card;lastMetric=metric
    }
    const onMove=(e:PointerEvent)=>{
      if(e.pointerType!=='mouse')return
      px=e.clientX;py=e.clientY;target=e.target
      if(!raf)raf=requestAnimationFrame(update)
    }
    const onLeave=()=>{
      clear(lastCard);clear(lastMetric)
      lastCard=null;lastMetric=null
    }
    document.addEventListener('pointermove',onMove,{passive:true})
    document.addEventListener('pointerleave',onLeave)
    return ()=>{
      cancelAnimationFrame(raf)
      clear(lastCard);clear(lastMetric)
      document.removeEventListener('pointermove',onMove)
      document.removeEventListener('pointerleave',onLeave)
    }
  },[enabled])
}
