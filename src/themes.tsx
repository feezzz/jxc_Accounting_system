import {useEffect, useState, type CSSProperties} from 'react'
import {Copy, Check, PenLine, Smile, Leaf} from 'lucide-react'

export type Theme='doodle'|'cartoon'|'japanese'
export const themeOptions:{id:Theme,name:string,short:string,bg:string}[]=[
  {id:'doodle',name:'手账涂鸦',short:'手账',bg:'#faf7f0'},
  {id:'cartoon',name:'卡通商店',short:'卡通',bg:'#fffbf2'},
  {id:'japanese',name:'日式日常',short:'日式',bg:'#f6f3ec'}
]
export function ThemeIcon({id,size=14}:{id:Theme,size?:number}){
  return id==='doodle'?<PenLine size={size}/>:id==='cartoon'?<Smile size={size}/>:<Leaf size={size}/>
}
export function loadTheme():Theme{
  try{
    const saved=localStorage.getItem('yingji.theme')
    if(saved==='doodle'||saved==='cartoon'||saved==='japanese')return saved
  }catch{/* 默认手账风 */}
  return 'doodle'
}
export function saveTheme(t:Theme){
  try{localStorage.setItem('yingji.theme',t)}catch{/* 仅本次生效 */}
  const meta=document.querySelector('meta[name="theme-color"]')
  const found=themeOptions.find(o=>o.id===t)
  if(meta&&found)meta.setAttribute('content',found.bg)
}

export type BurstEvent={id:number,label:string,tone:'sale'|'buy'|'expense'|'import'}

export function HeroCompanion({theme,profit,margin,topProduct,warnings,backupHint,boost,onWarnings,onCopyReport}:{
  theme:Theme,profit:number,margin:string,topProduct:string,warnings:number,backupHint:string,boost:number,
  onWarnings:()=>void,onCopyReport:()=>Promise<boolean>|boolean
}){
  const [copied,setCopied]=useState(false)
  const [hop,setHop]=useState(false)
  useEffect(()=>{
    if(!boost)return
    setHop(true)
    const t=window.setTimeout(()=>setHop(false),720)
    return ()=>clearTimeout(t)
  },[boost])

  async function copy(){
    if(await onCopyReport()){
      setCopied(true)
      setTimeout(()=>setCopied(false),1800)
    }
  }

  if(theme==='doodle'){
    return <div className={'hero-art doodle-art'+(hop?' art-pop':'')} aria-hidden="true">
      <svg viewBox="0 0 320 185" fill="none" className="doodle-svg">
        {/* Soft highlighter blobs */}
        <ellipse cx="92" cy="116" rx="46" ry="22" fill="#fde047" opacity=".42" transform="rotate(-8 92 116)"/>
        <ellipse cx="182" cy="86" rx="42" ry="24" fill="#5eead4" opacity=".36" transform="rotate(6 182 86)"/>
        {/* Hand-drawn Smartphone */}
        <g transform="translate(36 52) rotate(-10)">
          <rect x="4" y="4" width="52" height="86" rx="10" fill="#1e1d1a" opacity=".12"/>
          <rect x="0" y="0" width="52" height="86" rx="10" fill="#fffdf8" stroke="#1e1d1a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
          <rect x="6" y="10" width="40" height="62" rx="4" fill="#e0f2fe" stroke="#1e1d1a" strokeWidth="1.8"/>
          <path d="M19 5.5h14" stroke="#1e1d1a" strokeWidth="2.2" strokeLinecap="round"/>
          <circle cx="26" cy="79" r="2.5" fill="#1e1d1a"/>
          <path d="M13 50 L22 39 L30 45 L40 28" stroke="#0d9488" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        {/* Hand-drawn Wine Bottle */}
        <g transform="translate(116 24) rotate(4)">
          <path d="M18 8 h14 v16 c0 5 11 10 11 22 v66 c0 6-4 9-18 9 s-18-3-18-9 V46 c0-12 11-17 11-22 Z" fill="#fffdf8" stroke="#1e1d1a" strokeWidth="2.4" strokeLinejoin="round"/>
          <rect x="17" y="4" width="16" height="9" rx="2" fill="#fb7185" stroke="#1e1d1a" strokeWidth="2.2"/>
          <rect x="10" y="58" width="30" height="32" rx="3" fill="#fde047" stroke="#1e1d1a" strokeWidth="2"/>
          <path d="M15 68 h20 M15 76 h14 M15 83 h18" stroke="#1e1d1a" strokeWidth="1.8" strokeLinecap="round"/>
        </g>
        {/* Hand-drawn Receipt */}
        <g transform="translate(182 32) rotate(8)">
          <path d="M4 6 L58 6 L58 92 L49 85 L40 92 L31 85 L22 92 L13 85 L4 92 Z" fill="#ffffff" stroke="#1e1d1a" strokeWidth="2.3" strokeLinejoin="round"/>
          <path d="M14 22 h34 M14 34 h26 M14 46 h32 M14 58 h20 M38 70 h10" stroke="#1e1d1a" strokeWidth="2" strokeLinecap="round"/>
          <circle cx="20" cy="70" r="4" fill="#5eead4" stroke="#1e1d1a" strokeWidth="1.6"/>
        </g>
        {/* Doodle Sparkles */}
        <path d="M24 38 L27 28 L30 38 L40 41 L30 44 L27 54 L24 44 L14 41 Z" fill="#fde047" stroke="#1e1d1a" strokeWidth="1.6" strokeLinejoin="round"/>
        <path d="M262 32 L264 24 L266 32 L274 34 L266 36 L264 44 L262 36 L254 34 Z" fill="#5eead4" stroke="#1e1d1a" strokeWidth="1.5" strokeLinejoin="round"/>
        <circle cx="102" cy="24" r="3" fill="#1e1d1a"/>
        <circle cx="272" cy="72" r="2.5" fill="#fb7185"/>
        {/* Tilted Crimson Rubber Stamp */}
        <g transform="translate(184 96) rotate(-13)" className="doodle-stamp">
          <circle cx="48" cy="40" r="34" fill="rgba(251,113,133,.1)" stroke="#e11d48" strokeWidth="2.4" strokeDasharray="5 3"/>
          <circle cx="48" cy="40" r="28" stroke="#e11d48" strokeWidth="1.4"/>
          <rect x="6" y="25" width="84" height="30" rx="5" fill="#fffdf8" stroke="#e11d48" strokeWidth="2.4"/>
          <text x="48" y="46" textAnchor="middle" fill="#e11d48" fontSize="16" fontWeight="800" letterSpacing="2">成交 ✓</text>
        </g>
      </svg>
    </div>
  }

  if(theme==='cartoon'){
    const mood=warnings>0?'alert':profit<0?'cheer':'happy'
    const bubble=mood==='alert'?`${warnings}件快卖完啦!`:mood==='cheer'?'加油回血中!':'今日大赚!'
    return <div className={'hero-art cartoon-art'+(hop?' art-pop':'')}>
      <button type="button" className={'mascot-bubble mood-'+mood} onClick={mood==='alert'?onWarnings:undefined} title={mood==='alert'?'点击查看低库存预警':undefined}>
        {bubble}
      </button>
      <svg viewBox="0 0 260 175" fill="none" className="mascot-svg" aria-hidden="true">
        {/* Floating sparkles */}
        <path d="M40 44 L43 34 L46 44 L56 47 L46 50 L43 60 L40 50 L30 47 Z" fill="#ffd23f" stroke="#2d2638" strokeWidth="1.8" strokeLinejoin="round"/>
        <circle cx="222" cy="44" r="5" fill="#ff7a8a" stroke="#2d2638" strokeWidth="1.8"/>
        <circle cx="62" cy="96" r="4" fill="#38b6ff" stroke="#2d2638" strokeWidth="1.6"/>
        {/* Shiba Inu Shopkeeper */}
        <g transform="translate(76 26)">
          {/* Ears */}
          <path d="M22 34 L12 4 L44 20 Z" fill="#f59e42" stroke="#2d2638" strokeWidth="3" strokeLinejoin="round"/>
          <path d="M22 27 L17 12 L34 21 Z" fill="#ffd8b5"/>
          <path d="M88 34 L98 4 L66 20 Z" fill="#f59e42" stroke="#2d2638" strokeWidth="3" strokeLinejoin="round"/>
          <path d="M88 27 L93 12 L76 21 Z" fill="#ffd8b5"/>
          {/* Head */}
          <ellipse cx="55" cy="54" rx="44" ry="37" fill="#f59e42" stroke="#2d2638" strokeWidth="3"/>
          {/* Cream cheeks / muzzle */}
          <path d="M16 60 Q28 46 55 52 Q82 46 94 60 Q92 88 55 90 Q18 88 16 60 Z" fill="#fff7ea"/>
          {/* Eyebrows */}
          <ellipse cx="38" cy="39" rx="5.5" ry="3.2" fill="#fff3d6"/>
          <ellipse cx="72" cy="39" rx="5.5" ry="3.2" fill="#fff3d6"/>
          {/* Eyes based on mood */}
          {mood==='happy'?<>
            <path d="M31 53 Q37 46 43 53" stroke="#2d2638" strokeWidth="3.2" strokeLinecap="round"/>
            <path d="M67 53 Q73 46 79 53" stroke="#2d2638" strokeWidth="3.2" strokeLinecap="round"/>
          </>:<>
            <circle cx="37" cy="52" r="4.2" fill="#2d2638"/><circle cx="38.5" cy="50.5" r="1.4" fill="#fff"/>
            <circle cx="73" cy="52" r="4.2" fill="#2d2638"/><circle cx="74.5" cy="50.5" r="1.4" fill="#fff"/>
          </>}
          {mood==='alert'&&<path d="M90 30 Q97 41 90 45 Q83 41 90 30 Z" fill="#38b6ff" stroke="#2d2638" strokeWidth="2"/>}
          {/* Rosy cheeks */}
          <ellipse cx="25" cy="63" rx="6.5" ry="4" fill="#ff8ea0" opacity=".65"/>
          <ellipse cx="85" cy="63" rx="6.5" ry="4" fill="#ff8ea0" opacity=".65"/>
          {/* Nose & Smile */}
          <ellipse cx="55" cy="58" rx="5.2" ry="3.8" fill="#2d2638"/>
          {mood==='cheer'?<path d="M47 68 Q55 64 63 68" stroke="#2d2638" strokeWidth="2.8" strokeLinecap="round"/>:
            <path d="M45 65 Q50 72 55 65 Q60 72 65 65" stroke="#2d2638" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>}
          {/* Body + Blue Shop Apron */}
          <path d="M22 86 Q55 78 88 86 L96 144 H14 Z" fill="#fff7ea" stroke="#2d2638" strokeWidth="3" strokeLinejoin="round"/>
          <path d="M30 89 H80 L84 144 H26 Z" fill="#38b6ff" stroke="#2d2638" strokeWidth="2.8" strokeLinejoin="round"/>
          <rect x="40" y="106" width="30" height="20" rx="5" fill="#8ad8ff" stroke="#2d2638" strokeWidth="2.2"/>
          <circle cx="35" cy="96" r="2.6" fill="#ffd23f" stroke="#2d2638" strokeWidth="1.5"/>
          <circle cx="75" cy="96" r="2.6" fill="#ffd23f" stroke="#2d2638" strokeWidth="1.5"/>
          {/* Left paw holding mini calculator */}
          <g transform="translate(-14 88) rotate(-10)">
            <rect x="0" y="0" width="30" height="36" rx="6" fill="#475569" stroke="#2d2638" strokeWidth="2.6"/>
            <rect x="5" y="5" width="20" height="9" rx="2" fill="#bef264" stroke="#2d2638" strokeWidth="1.5"/>
            <circle cx="9" cy="21" r="2.2" fill="#fff"/><circle cx="15" cy="21" r="2.2" fill="#fff"/><circle cx="21" cy="21" r="2.2" fill="#ffd23f"/>
            <circle cx="9" cy="28" r="2.2" fill="#fff"/><circle cx="15" cy="28" r="2.2" fill="#fff"/><circle cx="21" cy="28" r="2.2" fill="#ff7a8a"/>
          </g>
          {/* Right paw holding shiny gold coin */}
          <g transform="translate(88 76) rotate(12)">
            <circle cx="22" cy="18" r="18" fill="#ffd23f" stroke="#2d2638" strokeWidth="2.8"/>
            <circle cx="22" cy="18" r="13" fill="#ffe580" stroke="#d97706" strokeWidth="1.6"/>
            <text x="22" y="24" textAnchor="middle" fill="#92400e" fontSize="16" fontWeight="800">¥</text>
          </g>
        </g>
      </svg>
    </div>
  }

  // Japanese stationery summary note card with vermilion hanko seal
  return <div className={'hero-art jp-note'+(hop?' art-pop':'')}>
    <div className="jp-note-head">
      <span>本期经营便签</span>
      <button type="button" className="jp-copy" onClick={copy} title="一键复制本期经营简报文本">
        {copied?<><Check size={13}/>已复制</>:<><Copy size={13}/>复制简报</>}
      </button>
    </div>
    <ul className="jp-note-list">
      <li><span>利润冠军</span><b>{topProduct||'暂无记录'}</b></li>
      <li><span>本期净利率</span><b>{margin}</b></li>
      <li><span>本地数据</span><b className={backupHint?'warn':''}>{backupHint||'已安全保存本地'}</b></li>
    </ul>
    <div className="jp-note-foot">
      <span>本地离线 · 随时导出</span>
      <span className="hanko-seal" aria-hidden="true">盈</span>
    </div>
  </div>
}

const particles=Array.from({length:14},(_,i)=>{
  const angle=(i/14)*Math.PI*2+(i%2?.15:-.15)
  const dist=78+(i%4)*26
  return {
    dx:Math.round(Math.cos(angle)*dist)+'px',
    dy:Math.round(Math.sin(angle)*dist-24)+'px',
    rot:((i*47)%180-90)+'deg',
    delay:(i%4)*22+'ms',
    color:['#2bd999','#ffd23f','#ff7a8a','#38b6ff','#a78bfa','#fb923c'][i%6],
    shape:i%3
  }
})

export function CelebrationFX({event,theme,motion}:{event:BurstEvent|null,theme:Theme,motion:boolean}){
  const [active,setActive]=useState<BurstEvent|null>(null)
  useEffect(()=>{
    if(!event||!motion)return
    setActive(event)
    const t=window.setTimeout(()=>setActive(null),900)
    return ()=>clearTimeout(t)
  },[event,motion])

  if(!active)return null
  return <div key={active.id} className={`fx-stage fx-${theme} fx-tone-${active.tone}`} aria-hidden="true">
    <div className="fx-stamp">{active.label}</div>
    {theme!=='japanese'&&<div className="fx-burst">
      {particles.map((p,i)=><i key={i} className={'fx-p shape-'+p.shape}
        style={{'--dx':p.dx,'--dy':p.dy,'--rot':p.rot,'--d':p.delay,'--c':p.color} as CSSProperties}/>)}
    </div>}
  </div>
}
