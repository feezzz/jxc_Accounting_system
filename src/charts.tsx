import {useId, useState, useRef, useEffect, useMemo, type CSSProperties, type ReactNode} from 'react'
import {Wallet,Package,ArrowUpRight,ArrowDownRight, ReceiptText, Coins,ChartSpline,ChartColumn, ChartPie, Plus, Activity, ChevronRight, Pin} from 'lucide-react'
import {dayCount, shift, monthEnd, monthRange, inside, money, fmt, summary, type Row, type Period, type Category, type Stock} from './ledger'
import {accent, Dot, Empty, Segmented} from './ui'
import type {Theme} from './themes'

type Point=[number,number]
function curve(points:Point[]){
  const slopes=points.slice(1).map(([x,y],i)=>(y-points[i][1])/(x-points[i][0]))
  const tangent=(i:number)=>{
    const a=slopes[i-1]??slopes[0], b=slopes[i]??slopes.at(-1)!
    return a*b<=0?0:2*a*b/(a+b)
  }
  return points.map(([x,y],i)=>{
    if(i===0) return 'M'+x+','+y
    const [px,py]=points[i-1], dx=(x-px)*.36
    return 'C'+[px+dx,py+dx*tangent(i-1),x-dx,y-dx*tangent(i),x,y].join(',')
  }).join('')
}

const palettes:Record<Theme,{
  sales:string,costs:string,fees:string,value:string,profit:string,
  cats:Record<string,string>
}>={
  doodle:{
    sales:'#0ea5e9',costs:'#8b5cf6',fees:'#f59e0b',value:'#14b8a6',profit:'#8b5cf6',
    cats:{'#3867f7':'#38bdf8','#11bda8':'#2dd4bf','#ffab45':'#facc15','#8d78f6':'#fb7185'}
  },
  cartoon:{
    sales:'#24a8ff',costs:'#8b5cf6',fees:'#ff8a4c',value:'#1ec98c',profit:'#a78bfa',
    cats:{'#3867f7':'#38b6ff','#11bda8':'#2bd999','#ffab45':'#ffd23f','#8d78f6':'#ff7a8a'}
  },
  japanese:{
    sales:'#2c5e4f',costs:'#55718f',fees:'#d46a43',value:'#4a8573',profit:'#d46a43',
    cats:{'#3867f7':'#2c5e4f','#11bda8':'#4a6b82','#ffab45':'#d46a43','#8d78f6':'#c59d5f'}
  }
}

function Spark({values,color,bars}:{values:number[],color:string,bars:boolean}){
  const id=useId()
  const data=values.length<2?[values[0]??0,values[0]??0]:values
  const min=Math.min(...data), max=Math.max(...data)
  const pts:Point[]=data.map((v,i)=>[i*100/(data.length-1),max===min?22:38-(v-min)*31/(max-min)])
  const path=curve(pts)
  const tip=pts.at(-1)!
  return <svg className="spark" viewBox="0 0 100 48" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".24"/><stop offset="1" stopColor={color} stopOpacity=".02"/></linearGradient></defs>
    {bars?values.map((v,i)=>{
      const h=3+35*(v-min)/(max-min||1),w=100/values.length
      return <rect key={i} className="spark-bar" x={i*w} y={42-h} width={w*.64} height={h} rx={2} opacity={.52+h*.012} fill={color}/>
    }):<><path fill={'url(#'+id+')'} d={path+'L100 48H0Z'}/>
    <path fill="none" stroke={color} strokeWidth="2.3" vectorEffect="non-scaling-stroke" d={path} strokeLinecap="round"/>
    <circle cx={tip[0]} cy={tip[1]} r="2.8" fill="#ffffff" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke"/></>}
  </svg>
}
function points(rows:Row[],period:Period,interval:number){
  const list=Array.from({length:Math.ceil(dayCount(period)/interval)},(_,i)=>({date:shift(period.from,i*interval),rows:[] as Row[]}))
  let i=0
  for(const r of rows){
    while(list[i+1]&&r.date>=list[i+1].date)i++
    list[i].rows.push(r)
  }
  return list.map(b=>({date:b.date,...summary(b.rows),value:b.rows.at(-1)?.value}))
}
type Metric='sales'|'costs'|'fees'|'value'
const cardMeta=[
  {id:'sales',name:'销售总额',Icon:Wallet,help:'所选时段的销售单总金额'},
  {id:'costs',name:'已售成本',Icon:Coins,help:'已售商品及服务的成本，点击查看利润明细'},
  {id:'fees',name:'费用支出',Icon:ReceiptText,help:'独立支出和进货、销售时登记的额外费用'},
  {id:'value',name:'库存总值',Icon:Package,help:'当前在库商品按移动加权平均成本计价，与日期筛选无关'}
] as const
const previous=(all:Row[],period:Period)=>{
  const span={from:shift(period.from,-dayCount(period)),to:shift(period.from,-1)}
  return summary(all.filter(r=>inside(r.date,span)))
}
function Change({current,old}:{current:number,old:number}){
  if(!old)return <span className="muted">较上期 —</span>
  const delta=(current-old)/Math.abs(old)*100
  const Arrow=delta>=0?ArrowUpRight:ArrowDownRight
  return <>较上期 <b className={delta>=0?'good':'negative'}><Arrow size={14} strokeWidth={2.5}/>{Math.abs(delta).toFixed(1)}%</b></>
}

function useAnimatedValue(amount:number,enabled:boolean,duration=460){
  const prior=useRef(enabled?amount:amount)
  const [value,setValue]=useState(amount)
  useEffect(()=>{
    if(!enabled){prior.current=amount;setValue(amount);return}
    const from=prior.current, start=performance.now()
    if(from===amount){setValue(amount);return}
    let frame=0
    function tick(time:number){
      const t=Math.min(1,Math.max(0,(time-start)/duration))
      prior.current=Math.round(amount+(from-amount)*(1-t)**3)
      setValue(prior.current)
      if(t<1)frame=requestAnimationFrame(tick)
    }
    frame=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(frame)
  },[amount,enabled,duration])
  return value
}

function Counter({amount,enabled,variant='hero'}:{amount:number,enabled:boolean,variant?:'hero'|'metric'}){
  const value=useAnimatedValue(amount,enabled,variant==='hero'?500:420)
  const [int,frac]=fmt(Math.abs(value),true).split('.')
  if(variant==='metric'){
    return <><span>{value<0?'−':''}¥</span>{int}.{frac}</>
  }
  return <span className="digits"><small>{value<0?'−':''}¥</small>{int}<em>.{frac}</em></span>
}
export function Profit({all,period,rows,show,motion,boost=0,inspect}:{all:Row[],rows:Row[],period:Period,show:boolean,motion:boolean,boost?:number,inspect:()=>void}){
  const {profit,sales}=summary(rows)
  const [pulsing,setPulsing]=useState(false)
  const lastBoost=useRef(boost)
  useEffect(()=>{
    if(boost===lastBoost.current)return
    lastBoost.current=boost
    if(!motion)return
    setPulsing(true)
    const t=window.setTimeout(()=>setPulsing(false),680)
    return ()=>clearTimeout(t)
  },[boost,motion])
  const polarity=profit<0?' is-negative':profit>0?' is-positive':''
  return <>
    <button className={'hero-total'+(Math.abs(profit)>=1e9?' tight':'')+polarity+(pulsing?' hero-boost':'')} onClick={inspect} title="查看利润明细">
      {show?<Counter amount={profit} enabled={motion}/>:<span>••••••</span>}
      <ChevronRight size={22}/>
    </button>
    <div className="profit-sub">{show?<><Change current={profit} old={previous(all,period).profit}/><i/>净利率 <strong>{sales?(profit/sales*100).toFixed(2)+'%':'—'}</strong></>:'金额已隐藏'}</div>
  </>
}
export function Metrics({all,period,rows,qty,show,motion=true,theme,onSelect}:{all:Row[],period:Period,rows:Row[],qty:number,show:boolean,motion?:boolean,theme:Theme,onSelect:(id:Metric)=>void}){
  const days=dayCount(period)
  const prev=previous(all,period)
  const totals={...summary(rows),value:all.at(-1)?.value||0}
  const samples=points(rows,period,Math.ceil(days/14))
  let last=all.findLast(r=>r.date<period.from)?.value||0
  const data=samples.map(p=>({...p,value:last=p.value??last}))
  const pal=palettes[theme]
  return <div className="metrics">{cardMeta.map(({id,name,Icon,help})=>{
    const color=pal[id]
    return <button className="metric" key={id} style={accent(color)} onClick={()=>onSelect(id)} title={help}>
      <span className="metric-head"><span className="metric-ico"><Icon size={16}/></span>{name}</span>
      <strong className={'metric-number '+(String(Math.abs(totals[id])).length>=9?'compact':'')}>
        {show?<Counter amount={totals[id]} enabled={motion} variant="metric"/>:'••••••'}
      </strong>
      <span className="metric-sub">{id==='value'?<>在库 <b>{qty}</b> 件</>:!show?'较上期 —':<Change current={totals[id]} old={prev[id]}/>}</span>
      {show&&<Spark values={data.map(p=>p[id])} color={color} bars={id==='fees'||id==='costs'}/>}
    </button>
  })}</div>
}
const shortDate=(day:string)=>day.slice(5).replace('-','/')
const axis=(n:number)=>Math.abs(n)>=1000000?+(n/1000000).toFixed(2)+'万':fmt(n)
function stepSize(range:number){
  const single=(range||100000)/5
  const pow=10**Math.floor(Math.log10(single))
  return Math.max(1,Math.ceil(([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*pow>=single)??10)*pow))
}
function monthPoints(rows:Row[],period:Period){
  const months=monthRange(period.from,period.to)
  const sameYear=months.length>0&&months.every(ym=>ym.slice(0,4)===months[0].slice(0,4))
  const buckets=months.map(ym=>{
    const start=ym+'-01', end=monthEnd(ym)
    const from=start<period.from?period.from:start
    const to=end>period.to?period.to:end
    const monthNum=Number(ym.slice(5))
    return {
      ym, from, to,
      xLabel:sameYear?`${monthNum}月`:`${ym.slice(2,4)}/${ym.slice(5)}`,
      tipTitle:from===start&&to===end?`${ym.slice(0,4)}年${monthNum}月`:from===to?shortDate(from):`${shortDate(from)} – ${shortDate(to)}`,
      rows:[] as Row[]
    }
  })
  const byMonth=new Map(buckets.map(b=>[b.ym,b]))
  for(const r of rows) byMonth.get(r.date.slice(0,7))?.rows.push(r)
  return buckets.map(b=>({from:b.from,to:b.to,xLabel:b.xLabel,tipTitle:b.tipTitle,...summary(b.rows),value:b.rows.at(-1)?.value}))
}
export function Trend({rows,period,show,theme,inspect}:{rows:Row[],period:Period,show:boolean,theme:Theme,inspect:(p:Period)=>void}){
  const [bars,setBars]=useState(false)
  const [unit,setUnit]=useState<'day'|'week'|'month'>('day')
  const [hover,setHover]=useState<number|null>(null)
  const [active,setActive]=useState<'sales'|'profit'|null>(null)
  const gid=useId()
  const pal=palettes[theme]
  const days=dayCount(period)
  const interval=Math.max(unit==='day'?1:7,Math.ceil(days/90))
  const series=unit==='month'?monthPoints(rows,period):(()=>{
    const raw=points(rows,period,interval)
    return raw.map((b,i)=>{
      const to=i===raw.length-1?period.to:shift(b.date,interval-1)
      return {...b,from:b.date,to,xLabel:shortDate(b.date),tipTitle:interval>1?`${shortDate(b.date)} – ${shortDate(to)}`:shortDate(b.date)}
    })
  })()
  const n=series.length
  const idx=hover!==null&&hover<n?hover:null
  const lines=[{id:'sales' as const,name:'销售额',color:pal.sales},{id:'profit' as const,name:'净利润',color:pal.profit}]
  const visible=lines.filter(l=>!active||l.id===active)
  const values=series.flatMap(d=>visible.map(c=>d[c.id]))
  const lo=Math.min(...values,0),hi=Math.max(...values,0)
  const step=stepSize(hi-lo), top=Math.ceil(hi/step)*step||(!lo?5*step:0), bottom=Math.floor(lo/step)*step
  const x=(i:number)=>bars?(i+.5)/n*100:n===1?50:i/(n-1)*100
  const y=(v:number)=>(top-v)/(top-bottom)*100
  const ticks=Math.round((top-bottom)/step)
  const labels=Math.min(n,7)
  function column(el:HTMLDivElement,clientX:number){
    const box=el.getBoundingClientRect(), f=(clientX-box.left)/box.width
    return Math.min(n-1,Math.max(0,bars?Math.floor(f*n):Math.round(f*(n-1))))
  }
  const view=(i:number)=>inspect({from:series[i].from,to:series[i].to})
  const hovered=idx!==null?series[idx]:null
  const hoveredMargin=hovered&&hovered.sales?((hovered.profit/hovered.sales)*100).toFixed(1)+'%':null
  return <section className="card trend">
    <div className="card-head"><h2><Activity size={19}/>经营趋势</h2>
      <div className="legend">{lines.map(l=><button key={l.id} onClick={()=>setActive(active===l.id?null:l.id)} aria-pressed={!active||active===l.id}><Dot color={l.color}/>{l.name}</button>)}</div>
      <Segmented value={bars?'bar':'line'} onChange={v=>setBars(v==='bar')} label="图表类型" className="chart-mode" options={[
        {id:'line',name:<ChartSpline size={15}/>,title:'曲线图'},
        {id:'bar',name:<ChartColumn size={15}/>,title:'柱状图'}
      ]}/>
      <Segmented value={unit} onChange={setUnit} label="趋势统计周期" className="unit-switch" options={[
        {id:'day',name:days>90?'分段':'按日'},
        {id:'week',name:days>630?'分段':'按周'},
        {id:'month',name:'按月'}
      ]}/>
    </div>
    {!show||!rows.length||!n?<Empty>{show?'该时段暂无流水':'金额已隐藏'}</Empty>:<div className="plot-wrap"><div className="plot" onPointerLeave={()=>setHover(null)}
      role="button" tabIndex={0} aria-label="查看区间流水。方向键选择时段，回车查看"
      onPointerMove={e=>setHover(column(e.currentTarget,e.clientX))}
      onClick={e=>view(column(e.currentTarget,e.clientX))} onBlur={()=>setHover(null)}
      onKeyDown={e=>{
        if(e.key==='ArrowRight')setHover(Math.min(n-1,(idx??-1)+1))
        if(e.key==='ArrowLeft')setHover(Math.max(0,(idx??n)-1))
        if(e.key==='Enter')view(idx??n-1)
      }}>
      {Array.from({length:ticks+1},(_,i)=><div className="gridline" style={{top:i/ticks*100+'%'}} key={i}><span>{axis(Math.round(top-i*step))}</span></div>)}
      {Array.from({length:labels},(_,i)=>{
        const index=Math.round((n-1)*i/Math.max(labels-1,1))
        return <div key={i} className={'x-label '+(i%2===1&&i!==labels-1?'minor':'')+(idx===index?' active-x':'')} style={{left:x(index)+'%'}}>{series[index].xLabel}</div>
      })}
      <svg className={bars?'bars-svg':'line-svg'} viewBox="0 0 800 220" preserveAspectRatio="none" role="img" aria-label="销售额与净利润变化" key={unit+period.from+period.to+active+bars+theme}>
        {bars&&idx!==null&&<rect className="col-beam" x={x(idx)*8-Math.min(34,400/n)} y={0} width={Math.min(68,800/n)} height={220} rx={6}/>}
        {visible.map((l,li)=>{
          const id=gid+l.id
          const bw=Math.min(24,630/n/visible.length)
          if(bars)return <g key={id}>
            {series.map((p,i)=>{
              const h=Math.abs(y(p[l.id])-y(0))*2.2
              const yPos=Math.min(y(0),y(p[l.id]))*2.2
              return <rect key={i} className={'bar-rect'+(idx===i?' hot':'')+(p[l.id]<0?' neg':'')}
                style={{'--bi':Math.min(i,18)} as CSSProperties}
                x={x(i)*8+(li-visible.length/2)*bw} y={yPos}
                width={bw*.84} height={h} rx={Math.min(bw*.26,4)}
                fill={l.color} opacity={idx!==null&&idx!==i?.38:.88}/>
            })}
          </g>
          const path=curve(series.map((p,i)=>[x(i)*8,y(p[l.id])*2.2]))
          const hatchId=id+'h'
          return <g key={id}>
            <defs>
              <linearGradient id={id} x2="0" y2="1">
                <stop stopColor={l.color} stopOpacity={theme==='japanese'?.14:.22}/>
                <stop offset="1" stopColor={l.color} stopOpacity=".01"/>
              </linearGradient>
              {theme==='doodle'&&<pattern id={hatchId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
                <line x1="0" y1="0" x2="0" y2="8" stroke={l.color} strokeWidth="1.5" strokeOpacity=".24"/>
              </pattern>}
            </defs>
            <path d={path+'L800 '+y(0)*2.2+'H0Z'} fill={n===1?'none':theme==='doodle'?`url(#${hatchId})`:`url(#${id})`}/>
            <path className="trace" d={path} fill="none" stroke={l.color} strokeWidth={theme==='japanese'?'2.2':'2.8'} strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
          </g>
        })}
      </svg>
      {!bars&&visible.map(l=>{
        const i=idx??n-1
        return <span key={l.id} className={'point'+(idx!==null?' tracking':'')} style={{left:x(i)+'%',top:y(series[i][l.id])+'%',background:l.color,color:l.color}}/>
      })}
      {idx!==null&&hovered&&<>
        <div className="crosshair" style={{left:x(idx)+'%'}}/>
        <div className={'tip'+(x(idx)>54?' flip':'')} style={{left:x(idx)+'%'}}>
          {theme==='doodle'&&<Pin size={14} className="tip-pin" aria-hidden="true"/>}
          <div className="tip-head">
            <b>{hovered.tipTitle}</b>
            {hovered.count>0&&<em>{hovered.count} 笔</em>}
          </div>
          {visible.map(l=><span key={l.id}><Dot color={l.color}/>{l.name}<b>{money(hovered[l.id])}</b></span>)}
          {hoveredMargin&&<div className="tip-meta"><span>净利率</span><b className={hovered.profit<0?'negative':'good'}>{hoveredMargin}</b></div>}
          <div className="tip-hint">点击查看明细 →</div>
        </div>
      </>}
    </div></div>}
  </section>
}

export function Breakdown({rows,stocks,categories,show,theme,select,onProduct,add}:{
  add:()=>void,rows:Row[],stocks:Stock[],categories:Category[],show:boolean,theme:Theme,
  select:(c:string)=>void,onProduct:(s:Stock)=>void
}){
  const [mode,setMode]=useState<'sales'|'count'>('sales')
  const [rankTab,setRankTab]=useState<'profit'|'stock'>('profit')
  const [hover,setHover]=useState<string>()
  const pal=palettes[theme]
  const totals=summary(rows)
  const total=totals[mode]
  let from=0
  const segments=categories.map(c=>{
    const data=summary(rows.filter(r=>r.cat===c.id))
    const pct=total?data[mode]/total*100:0
    const s={...c,...data,from,pct,color:pal.cats[c.color]||c.color}
    from+=pct
    return s
  })
  const focus=segments.find(c=>c.id===hover)

  const {profitTop,stockTop}=useMemo(()=>{
    const stockTop=stocks.filter(s=>s.item.tracked&&s.value>0)
      .sort((a,b)=>b.value-a.value).slice(0,3)
      .map(s=>({stock:s,label:s.item.name,amount:s.value,sub:`在库 ${s.qty}${s.item.unit}`}))
    const map=new Map<string,{stock?:Stock,name:string,profit:number,qty:number,unit:string}>()
    for(const r of rows){
      if(r.kind!=='sale'||!r.product||!r.item)continue
      const prev=map.get(r.product)||{stock:stocks.find(s=>s.item.id===r.product),name:r.item.name,profit:0,qty:0,unit:r.item.unit}
      prev.profit+=r.profit;prev.qty+=r.qty
      map.set(r.product,prev)
    }
    const profitTop=[...map.values()].filter(v=>v.stock&&v.profit>0)
      .sort((a,b)=>b.profit-a.profit).slice(0,3)
      .map(v=>({stock:v.stock!,label:v.name,amount:v.profit,sub:`售 ${v.qty}${v.unit}`}))
    return {profitTop,stockTop}
  },[rows,stocks])
  const topProducts=rankTab==='stock'?stockTop:profitTop
  const maxRank=topProducts[0]?.amount||1

  const strokeOutline=theme==='doodle'?'#1e1d1a':theme==='cartoon'?'#2d2638':'none'
  const center=(a:ReactNode,b:string,sub?:string)=><div className="ring-text" key={focus?.id||'all'}><strong>{a}</strong><span>{b}</span>{sub&&<small>{sub}</small>}</div>

  return <section className="card breakdown">
    <div className="card-head">
      <h2><ChartPie size={19}/>项目占比</h2>
      <Segmented value={mode} onChange={setMode} label="占比口径" className="push" options={[
        {id:'sales',name:'销售额'},
        {id:'count',name:'笔数'}
      ]}/>
      <button className="icon-btn" title="新增项目分类" onClick={add}><Plus size={17}/></button>
    </div>
    {!total||!show?<Empty>{!show?'金额已隐藏':'暂无销售数据'}</Empty>:<>
      <div className="composition">
        <div className="ring">
          <svg viewBox="0 0 220 220" role="img" aria-label="各项目销售占比环形图">
            <circle cx="110" cy="110" r="82" fill="none" stroke="var(--ring-track)" strokeWidth="22"/>
            {segments.filter(c=>c.pct>0).map(c=>{
              const gap=c.pct===100?0:Math.min(1.4,c.pct*.22)
              const active=hover===c.id
              const segment={pathLength:100,cx:110,cy:110,fill:'none',strokeDasharray:(c.pct-gap)+' '+(100-c.pct+gap),strokeDashoffset:-c.from-gap/2}
              return <g key={c.id} transform="rotate(-90 110 110)" opacity={!hover||active?1:.36} className={'slice'+(active?' active':'')}
                onMouseEnter={()=>setHover(c.id)} onMouseLeave={()=>setHover(undefined)} onClick={()=>select(c.id)}>
                <circle {...segment} r={82} stroke={c.color} strokeWidth={active?27:22}/>
              </g>
            })}
            {strokeOutline!=='none'&&<>
              <circle cx="110" cy="110" r="93" fill="none" stroke={strokeOutline} strokeWidth="2"/>
              <circle cx="110" cy="110" r="71" fill="none" stroke={strokeOutline} strokeWidth="2"/>
            </>}
          </svg>
          {focus?center(focus.pct.toFixed(1)+'%',focus.name,mode==='sales'?money(focus.sales):focus.count+' 笔'):center(totals.count,'销售笔数')}
        </div>
        <div className="segments">{segments.map(c=><button key={c.id} className={hover===c.id?'active-seg':''} style={accent(c.color)}
          onClick={()=>select(c.id)} onMouseEnter={()=>setHover(c.id)} onMouseLeave={()=>setHover(undefined)} title={c.name+'  '+money(c.sales)+' · '+c.count+' 笔'}>
          <Dot color={c.color}/><span>{c.name}</span><small>{mode==='sales'?money(c.sales):c.count+' 笔'}</small><b>{c.pct.toFixed(1)}%</b>
        </button>)}</div>
      </div>
      {(profitTop.length>0||stockTop.length>0)&&<div className="rank-strip">
        <div className="rank-head">
          <span>单品洞察</span>
          <div className="rank-tabs">
            <button type="button" className={rankTab==='profit'?'on':''} onClick={()=>setRankTab('profit')}>利润榜</button>
            <button type="button" className={rankTab==='stock'?'on':''} onClick={()=>setRankTab('stock')}>压货榜</button>
          </div>
        </div>
        {topProducts.length>0?<div className="rank-list">{topProducts.map((p,i)=><button key={p.stock.item.id} type="button" className="rank-item" onClick={()=>onProduct(p.stock)} title={'查看 '+p.label+' 相关流水'}>
          <em className="rank-no">{i+1}</em>
          <span className="rank-name">{p.label}</span>
          <span className="rank-bar" aria-hidden="true"><i style={{width:Math.max(14,Math.round(p.amount/maxRank*100))+'%'}}/></span>
          <b>{money(p.amount)}</b>
        </button>)}</div>:<div className="rank-empty muted">{rankTab==='profit'?'该时段暂无盈利单品':'当前暂无在库实物'}</div>}
      </div>}
    </>}
  </section>
}
