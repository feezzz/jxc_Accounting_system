import {createRoot} from 'react-dom/client'
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {LayoutDashboard, PackagePlus, ShoppingCart, Boxes,Wallet,ScrollText,Users,Plus,Database, CircleHelp, Layers3, Search, Bell, ChevronDown, Eye, EyeOff, Check, SquarePen, CircleAlert,Menu,BookOpen,Sparkles,FileSpreadsheet,RotateCcw} from 'lucide-react'
import {type Book,type Kind,type Row,type Stock,type Period,type Category,calculate,inside,low,itemLabel,money,summary,unpaidSummary} from './ledger'
import {load,persist,type Account,type BackupMeta,accountNames,loadBackupMeta,saveBackupMeta,recordBackupChange,markBackedUp,backupReminder} from './storage'
import {type SyncState,isFileSyncSupported,initFileSync,bindBackupFile,syncBackupFile,unbindBackupFile} from './autosync'
import {Brand,Avatar,CatIcon,accent,Modal,AnimatedPop,Segmented} from './ui'
import {Metrics,Trend,Breakdown,Profit} from './charts'
import {HeroCompanion,CelebrationFX,loadTheme,saveTheme,themeOptions,ThemeIcon,type Theme,type BurstEvent} from './themes'
import {EntryForm,CategoryForm,ProductForm,StockAdjustDialog,Detail,actions,type CommitOptions} from './forms'
import {Transactions,Inventory,Parties,SearchDialog,ProfitDialog,type QuickCommand} from './tables'
import {Dates,DataDialog,ImportDialog,Books,Alerts,Help,range} from './controls'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/sora'
import './style.css'
import './themes.css'
import './responsive.css'

type Page='home'|Kind|'stock'|'parties'|'all'|'category'
type Dialog={type:'entry',kind:Kind,existing?:Row,prefill?:Row,cat?:string,product?:string}|
  {type:'item',stock?:Stock}|{type:'adjust',stock:Stock}|{type:'detail',row:Row}|{type:'cat',category?:Category}|
  {type:'search'|'money'|'data'|'import'|'help'}
type Pop='account'|'dates'|'alerts'|'categories'|null
type ToastState={id:number,text:string,tone:'ok'|'info'|'warn',leaving:boolean,duration:number,undoBook?:Book,undoMeta?:BackupMeta}
const nav=[
  {key:'home',name:'经营概览',Icon:LayoutDashboard},
  {key:'buy',name:'进货管理',Icon:PackagePlus},
  {key:'sale',name:'销售管理',Icon:ShoppingCart},
  {key:'stock',name:'库存管理',Icon:Boxes},
  {key:'expense',name:'费用支出',Icon:Wallet},
  {key:'parties',name:'往来对账',Icon:Users},
  {key:'all',name:'交易流水',Icon:ScrollText},
] as const

function App(){
  const [state,setState]=useState(()=>load())
  const {book,account}=state
  const ledger=useMemo(()=>calculate(book),[book])
  const [theme,setThemeState]=useState<Theme>(()=>loadTheme())
  const [page,setPage]=useState<Page>('home')
  const [filter,setFilter]=useState('')
  const [focus,setFocus]=useState('')
  const [focusParty,setFocusParty]=useState('')
  const [alertOnly,setAlertOnly]=useState(false)
  const [cat,setCat]=useState('')
  const [tab,setTab]=useState<'all'|'stock'>('all')
  const [show,setShow]=useState(true)
  const [time,setTime]=useState<string|Period>('30')
  const [pop,setPop]=useState<Pop>(null)
  const [modal,setModal]=useState<Dialog>()
  const [motion,setMotion]=useState(()=>{
    try{return localStorage.getItem('yingji.effects')!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
    catch{return true}
  })
  const [boost,setBoost]=useState(0)
  const [burst,setBurst]=useState<BurstEvent|null>(null)
  const [backupMeta,setBackupMeta]=useState(()=>loadBackupMeta(state.account))
  const [syncState,setSyncState]=useState<SyncState>(()=>isFileSyncSupported()?{status:'unbound'}:{status:'unsupported'})
  const accountRef=useRef(account)
  accountRef.current=account
  const [mobile,setMobile]=useState(false)
  const [mobileClosing,setMobileClosing]=useState(false)
  const [toast,setToast]=useState<ToastState|null>(null)
  const [stale,setStale]=useState(false)
  const toastTimers=useRef<{a:number,b:number}>({a:0,b:0})
  const navRef=useRef<HTMLElement>(null)
  const [beam,setBeam]=useState<{left:number,width:number,ready:boolean}>({left:0,width:0,ready:false})

  function changeTheme(next:Theme){
    if(next===theme)return
    setThemeState(next)
    saveTheme(next)
    const label=themeOptions.find(o=>o.id===next)?.name||next
    notify(`已切换至「${label}」皮肤`,'info')
  }
  useEffect(()=>{saveTheme(theme)},[])

  function notify(text:string,tone:'ok'|'info'|'warn'='ok',undoBook?:Book,undoMeta?:BackupMeta){
    clearTimeout(toastTimers.current.a)
    clearTimeout(toastTimers.current.b)
    const id=Date.now()+Math.random()
    const duration=undoBook?5000:2400
    setToast({id,text,tone,leaving:false,duration,undoBook,undoMeta})
    toastTimers.current.a=window.setTimeout(()=>{
      setToast(cur=>cur&&cur.id===id?{...cur,leaving:true}:cur)
      toastTimers.current.b=window.setTimeout(()=>{
        setToast(cur=>cur&&cur.id===id?null:cur)
      },220)
    },duration)
  }

  function closeMobile(){
    if(!mobile)return
    if(!motion){setMobile(false);return}
    setMobileClosing(true)
    window.setTimeout(()=>{setMobile(false);setMobileClosing(false)},200)
  }

  function toggleMotion(){
    const next=!motion
    setMotion(next)
    try{localStorage.setItem('yingji.effects',next?'on':'off')}catch{/* 此时仅本次生效 */}
    notify(next?'已开启事件交互特效':'已关闭动态特效','info')
  }

  useEffect(()=>{
    let cancelled=false
    void initFileSync(account).then(next=>{if(!cancelled)setSyncState(next)})
    return ()=>{cancelled=true}
  },[account])

  useEffect(()=>()=>{
    clearTimeout(toastTimers.current.a)
    clearTimeout(toastTimers.current.b)
  },[])

  const period=typeof time==='string'?range(time,book):time
  const rows=ledger.rows.filter(r=>inside(r.date,period))
  const stocks=ledger.stocks
  const warnings=stocks.filter(low).length
  const unpaid=useMemo(()=>unpaidSummary(ledger.rows),[ledger.rows])
  const quantity=stocks.reduce((n,s)=>n+s.qty,0)
  const periodTotals=summary(rows)
  const marginText=periodTotals.sales?(periodTotals.profit/periodTotals.sales*100).toFixed(2)+'%':'—'
  const topProductName=useMemo(()=>{
    const map=new Map<string,{name:string,profit:number}>()
    for(const r of rows){
      if(r.kind!=='sale'||!r.product||!r.item)continue
      const prev=map.get(r.product)||{name:r.item.name,profit:0}
      prev.profit+=r.profit
      map.set(r.product,prev)
    }
    let best='',max=0
    for(const v of map.values()){if(v.profit>max){max=v.profit;best=v.name}}
    return best
  },[rows])
  const backupHint=backupReminder(account,backupMeta,book.entries.length)
  const syncWarn=syncState.status==='needs-permission'||syncState.status==='error'
  const syncReadyText=syncState.status==='ready'?`已直连自动备份 · ${syncState.fileName}`:''
  const statusText=backupHint||(
    syncReadyText||
    (syncState.status==='needs-permission'?`待重新授权 · ${syncState.fileName}`:
      syncState.status==='error'?`自动备份异常 · ${syncState.fileName||'请重试'}`:
      '数据已保存在本地浏览器')
  )
  const heroBackupHint=backupHint||syncReadyText
  const category=book.categories.find(c=>c.id===cat)
  const home=page==='home'
  const heading=category?.name||nav.find(n=>n.key===page)?.name
  const kind=page==='sale'||page==='buy'||page==='expense'?page:undefined
  const selected=focus?ledger.byId.get(focus)?.item:undefined
  const close=()=>setModal(undefined)
  function dialog(d:Dialog){setModal(d);setPop(null);setMobile(false);setMobileClosing(false)}
  function entry(k:Kind,s?:Stock){dialog({type:'entry',kind:k,product:s?.item.id,cat:s?.item.cat||cat||filter||undefined})}
  function open(row:Row){dialog({type:'detail',row})}
  function go(next:Page,category='',alerts=false){
    setPage(next);setFilter('');setFocus('');setFocusParty('');setAlertOnly(alerts);setCat(category);setTab('all')
    setPop(null);setMobile(false);setMobileClosing(false);close();window.scrollTo({top:0})
  }
  function history(s:Stock){go('all');setFocus(s.item.id);setTime('all')}
  function openParty(party:string){go('all');setFocusParty(party)}
  function activate(a:Account){
    if(a===account){setPop(null);return}
    setState(load(a));setBackupMeta(loadBackupMeta(a));setSyncState(isFileSyncSupported()?{status:'unbound'}:{status:'unsupported'});setStale(false);setTime('30');setShow(true);go('home');notify('已切换到'+accountNames[a],'info')
  }
  function autoSync(nextAccount:Account,nextBook:Book){
    void syncBackupFile(nextAccount,nextBook,false).then(res=>{
      if(res.synced){
        const meta=markBackedUp(nextAccount)
        if(accountRef.current===nextAccount){setSyncState(res.state);setBackupMeta(meta)}
      }else if(accountRef.current===nextAccount&&(res.state.status==='needs-permission'||res.state.status==='error')){
        setSyncState(res.state)
      }
    })
  }
  async function handleBindFile(){
    const target=account
    const res=await bindBackupFile(target,book)
    if(res.cancelled)return
    if(accountRef.current===target)setSyncState(res.state)
    if(res.synced){
      const meta=markBackedUp(target)
      if(accountRef.current===target)setBackupMeta(meta)
      notify(res.state.status==='ready'?`已绑定并同步到 ${res.state.fileName}`:'已绑定本地备份文件','ok')
    }else if(res.state.status==='error'){
      notify(`绑定失败：${res.state.reason}`,'warn')
    }
  }
  async function handleSyncFileNow(){
    const target=account
    const res=await syncBackupFile(target,book,true)
    if(accountRef.current===target)setSyncState(res.state)
    if(res.synced){
      const meta=markBackedUp(target)
      if(accountRef.current===target)setBackupMeta(meta)
      notify(res.state.status==='ready'?`已同步到 ${res.state.fileName}`:'已同步到本地文件','ok')
    }else if(res.state.status==='needs-permission'){
      notify('未获得写入权限，请允许访问备份文件','warn')
    }else if(res.state.status==='error'){
      notify(`同步失败：${res.state.reason}`,'warn')
    }
  }
  async function handleUnbindFile(){
    const target=account
    const next=await unbindBackupFile(target)
    if(accountRef.current===target)setSyncState(next)
    notify('已解除本地文件自动备份绑定','info')
  }
  function commit(next:Book,message:string,opts?:CommitOptions){
    const prevMeta=backupMeta
    const updated=persist(account,state.raw,next)
    setState(updated)
    const delta=Math.max(1,Math.abs(next.entries.length-book.entries.length))
    setBackupMeta(opts?.isRestore?markBackedUp(account):recordBackupChange(account,delta))
    if(opts?.burst){
      setBurst({id:Date.now()+Math.random(),...opts.burst})
      setBoost(b=>b+1)
    }else if(next.entries.length>book.entries.length){
      setBoost(b=>b+1)
    }
    const prevEntries=new Map(book.entries.map(e=>[e.id,e]))
    const hasOutsideEntry=next.entries!==book.entries&&next.entries.some(e=>{
      const prev=prevEntries.get(e.id)
      return (!prev||prev!==e)&&!inside(e.date,period)
    })
    if(opts?.showAll||hasOutsideEntry)setTime('all')
    if(cat&&!next.categories.some(c=>c.id===cat))go('home')
    if(focus&&!next.products.some(p=>p.id===focus))setFocus('')
    close();notify(message,opts?.undoBook?'warn':'ok',opts?.undoBook,opts?.undoBook?prevMeta:undefined)
    autoSync(account,next)
  }
  function undoDelete(){
    if(!toast?.undoBook)return
    try{
      const restored=persist(account,state.raw,toast.undoBook)
      setState(restored)
      if(toast.undoMeta)setBackupMeta(saveBackupMeta(account,toast.undoMeta))
      notify('已撤销删除，单据已恢复','ok')
      autoSync(account,toast.undoBook)
    }catch{notify('恢复失败，请刷新页面重试','warn')}
  }
  async function copyReport(){
    const stockVal=ledger.rows.at(-1)?.value||0
    const lines=[
      `【盈记经营简报 ${period.from} ~ ${period.to}】`,
      `净利润：${money(periodTotals.profit,true)}（净利率 ${marginText}）`,
      `销售额：${money(periodTotals.sales,true)}（共 ${periodTotals.count} 笔）`,
      `已售成本：${money(periodTotals.costs,true)}｜费用支出：${money(periodTotals.fees,true)}`,
      `当前库存：${money(stockVal,true)}（在库 ${quantity} 件${warnings?`，${warnings} 项低库存预警`:''}）`,
      ...(topProductName?[`利润冠军：${topProductName}`]:[])
    ]
    try{
      await navigator.clipboard.writeText(lines.join('\n'))
      notify('已复制本期经营简报，可直接粘贴到微信或备忘录','ok')
      return true
    }catch{notify('当前浏览器不支持自动复制','warn');return false}
  }
  function runCommand(cmd:QuickCommand){
    if(cmd==='sale'||cmd==='buy'||cmd==='expense')entry(cmd)
    else if(cmd==='parties')go('parties')
    else if(cmd==='import')dialog({type:'import'})
    else if(cmd==='switch')activate(account==='demo'?'mine':'demo')
    else if(cmd==='motion'){close();toggleMotion()}
    else if(cmd.startsWith('theme:')){close();changeTheme(cmd.slice(6) as Theme)}
  }

  useLayoutEffect(()=>{
    const navEl=navRef.current
    if(!navEl)return
    const measure=()=>{
      const active=navEl.querySelector<HTMLElement>('.nav-item.active')
      if(!active){setBeam(b=>b.ready?{...b,ready:false}:b);return}
      const nr=navEl.getBoundingClientRect()
      const ar=active.getBoundingClientRect()
      if(!ar.width)return
      setBeam({left:ar.left-nr.left,width:ar.width,ready:true})
    }
    measure()
    const ro=new ResizeObserver(measure)
    ro.observe(navEl)
    window.addEventListener('resize',measure)
    document.fonts?.ready.then(measure)
    return ()=>{ro.disconnect();window.removeEventListener('resize',measure)}
  },[page,cat,warnings,unpaid.count,theme])

  const shared={book,close,commit}
  const popup=(key:Pop)=>()=>setPop(pop===key?null:key)
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setPop(null);closeMobile()}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault()
        if(!modal) dialog({type:'search'})
        return
      }
      if(modal||pop||e.ctrlKey||e.metaKey||e.altKey)return
      const tag=(e.target as HTMLElement|null)?.tagName
      if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||(e.target as HTMLElement|null)?.isContentEditable)return
      const k=e.key.toLowerCase()
      if(k==='s'){e.preventDefault();entry('sale')}
      else if(k==='b'){e.preventDefault();entry('buy')}
      else if(k==='e'){e.preventDefault();entry('expense')}
      else if(k==='i'){e.preventDefault();dialog({type:'import'})}
    }
    const click=(e:MouseEvent)=>{if(!(e.target as HTMLElement).closest('.relative, [data-pop]'))setPop(null)}
    const sync=(e:StorageEvent)=>{if(e.key===null||e.key==='yingji.v1.'+account)setStale(true)}
    window.addEventListener('keydown',handler);window.addEventListener('click',click);window.addEventListener('storage',sync)
    return ()=>{window.removeEventListener('keydown',handler);window.removeEventListener('click',click);window.removeEventListener('storage',sync)}
  },[modal,pop,account,mobile,motion,cat,filter])

  if(state.blocked)return <Modal title="本地账本暂时无法读取" close={()=>location.reload()} small><div className="modal-body guide">
    <p>请确认当前浏览器允许本地存储。原有账本未被覆盖。</p><button className="btn" onClick={()=>location.reload()}>重试</button>
    <button className="btn primary" onClick={()=>activate(account==='mine'?'demo':'mine')}>切换账本</button>
  </div></Modal>

  const addProduct=()=>dialog({type:'item'})
  const dates=<Dates value={time} change={setTime} open={pop==='dates'} close={()=>setPop(null)} toggle={popup('dates')}/>
  const eye=<button className="icon-btn" title={show?'隐藏金额':'显示金额'} onClick={()=>setShow(!show)}>{show?<Eye size={17}/>:<EyeOff size={17}/>}</button>
  const navItem=({key,name,Icon}:typeof nav[number])=><button key={key} className={'nav-item '+(page===key?'active':'')} aria-current={page===key?'page':undefined} title={name} onClick={()=>go(key)}>
    <Icon size={16}/><span>{name}</span>{key==='stock'&&warnings>0&&<b className="nav-count">{warnings}</b>}{key==='parties'&&unpaid.count>0&&<b className="nav-count">{unpaid.count}</b>}</button>
  const primaryAction=(k:Kind)=><button className="btn primary" onClick={()=>entry(k)}><Plus size={17}/>{actions[k]}</button>
  const inventory=<Inventory book={book} stocks={stocks} cat={cat||filter} initial={alertOnly?'low':''} key={'inventory'+String(alertOnly)+cat}
    changeCat={cat?undefined:setFilter} history={history} edit={stock=>dialog({type:'item',stock})}
    buy={s=>entry('buy',s)} sell={s=>entry('sale',s)} adjust={stock=>dialog({type:'adjust',stock})} add={cat?addProduct:undefined} onImport={()=>dialog({type:'import'})} show={show}/>
  const breakdown=<Breakdown add={()=>dialog({type:'cat'})} show={show} theme={theme} rows={rows} stocks={stocks} categories={book.categories} select={id=>go('category',id)} onProduct={history}/>
  const catList=book.categories.map(c=><button key={c.id} title={c.name} className={'category '+(cat===c.id?'active':'')} style={accent(c.color)} onClick={()=>go('category',c.id)}>
    <CatIcon id={c.id}/><span>{c.name}</span></button>)
  const addCat=<button className="add-cat" onClick={()=>dialog({type:'cat'})}><Plus size={16}/>新增项目分类</button>
  const settings=<>
    <button className="manage" onClick={()=>dialog({type:'import'})}><FileSpreadsheet size={16}/>批量导入（Excel / CSV）</button>
    <button className="manage" onClick={()=>dialog({type:'data'})}><Database size={16}/>账本与备份{(backupHint||syncWarn)&&<i className="menu-dot"/>}</button>
    <button className="manage" onClick={()=>dialog({type:'help'})}><CircleHelp size={16}/>使用说明与快捷键</button>
  </>
  const themeSwitcher=<Segmented value={theme} onChange={changeTheme} label="切换界面风格" className="theme-switch"
    options={themeOptions.map(t=>({id:t.id,title:t.name,name:<><ThemeIcon id={t.id} size={13}/><span>{t.short}</span></>}))}/>

  return <div className={'layout'+(motion?'':' calm')+(mobile?' mobile':'')+(home?' home':' inside')} data-theme={theme}>
    {mobile&&<><button className={'shade'+(mobileClosing?' closing':'')} onClick={closeMobile} aria-label="关闭导航"/>
      <aside className={mobileClosing?'closing':''}>
        <Brand theme={theme}/>
        <div className="aside-theme">{themeSwitcher}</div>
        {nav.map(navItem)}
        <h3>项目分类</h3>
        {catList}{addCat}
        <div className="spacer"/>{settings}
      </aside>
    </>}
    <div className="workspace">
      <header><div className="bar">
        <button className="icon-btn menu" onClick={()=>setMobile(true)} aria-label="导航菜单"><Menu size={21}/></button>
        <button className="home-link" onClick={()=>go('home')} aria-label="盈记首页"><Brand theme={theme}/></button>
        <nav ref={navRef}>
          {beam.ready&&<span className="nav-beam" aria-hidden="true" style={{transform:`translateX(${beam.left}px)`,width:beam.width}}/>}
          {nav.map(navItem)}
          <div className="relative">
            <button className={'nav-item '+(cat?'active':'')} onClick={popup('categories')} aria-expanded={pop==='categories'}><Layers3 size={16}/><span>项目分类</span><ChevronDown size={14} className="chevron"/></button>
            <AnimatedPop open={pop==='categories'} className="category-pop">{catList}{addCat}</AnimatedPop>
          </div>
        </nav>
        <div className="spacer"/>
        <div className="bar-theme">{themeSwitcher}</div>
        <button className="top-search" title="搜索商品、单号与快捷指令 (Ctrl K)" aria-label="全局搜索" onClick={()=>dialog({type:'search'})}>
          <Search size={15}/><kbd className="kbd-hint">Ctrl K</kbd>
        </button>
        <button className="icon-btn top-import" title="批量导入历史表格 (快捷键 I)" aria-label="批量导入" onClick={()=>dialog({type:'import'})}><FileSpreadsheet size={18}/></button>
        <div className="relative">
          <button className="icon-btn bell" onClick={popup('alerts')} aria-expanded={pop==='alerts'} aria-label={'库存预警 '+warnings}><Bell size={18}/>{warnings>0&&<i/>}</button>
          <Alerts open={pop==='alerts'} stocks={stocks} buy={s=>entry('buy',s)} go={()=>go('stock','',true)}/>
        </div>
        <div className="vline"/>
        <div className="relative">
          <button className={'account account-'+account} onClick={popup('account')} aria-expanded={pop==='account'}>
            <Avatar theme={theme}/>
            <span className="account-name"><i className={'account-dot'+(backupHint?' due':'')} aria-hidden="true"/>{accountNames[account]}</span>
            <ChevronDown size={14} className="chevron"/>
          </button>
          <AnimatedPop open={pop==='account'} className="book-pop">
            <Books account={account} activate={activate}/>
            {settings}
            <div className={'status'+(backupHint||syncWarn?' warn':'')} title={statusText}><i/><span>{statusText}</span></div>
          </AnimatedPop>
        </div>
      </div></header>
      <main key={page+cat+focus+focusParty+account}>
        {stale&&<div className="error-text"><CircleAlert size={16}/>其他窗口已更新账本 <button className="link" onClick={()=>location.reload()}>刷新页面</button></div>}
        {backupHint&&home&&<div className="backup-banner">
          <span><CircleAlert size={15}/>本地备份提醒：{backupHint}（数据保存在当前浏览器，建议定期导出备份）</span>
          <button type="button" className="link" onClick={()=>dialog({type:'data'})}>立即备份 →</button>
        </div>}
        {home?<section className="hero-card" aria-label="经营概览">
          <div className="hero-copy">
            <div className="profit-head"><h1>本期净利润</h1>{eye}<i/>{dates}{account==='demo'&&<button type="button" data-pop="account" className="demo-pill" onClick={popup('account')} title="当前为演示数据，点击可切换至「我的账本」">演示数据</button>}</div>
            <Profit all={ledger.rows} rows={rows} period={period} show={show} motion={motion} boost={boost} inspect={()=>dialog({type:'money'})}/>
            <div className="actions">
              {primaryAction('sale')}
              <button className="btn" onClick={()=>entry('buy')}><PackagePlus size={16}/>进货入库</button>
              <button className="btn" onClick={()=>entry('expense')}><Wallet size={15}/>记支出</button>
              <button className="btn" onClick={()=>dialog({type:'import'})}><FileSpreadsheet size={15}/>批量导入</button>
            </div>
          </div>
          <HeroCompanion theme={theme} profit={periodTotals.profit} margin={marginText} topProduct={topProductName}
            warnings={warnings} backupHint={heroBackupHint} boost={boost}
            onWarnings={()=>go('stock','',true)} onCopyReport={copyReport}/>
        </section>:<div className="page-head">
          <div className="heading">
            <h1>{heading}</h1>
            {cat&&<button className="icon-btn" onClick={()=>dialog({type:'cat',category})} title="编辑分类"><SquarePen size={18}/></button>}
            {eye}
          </div>
          <div className="actions">
            {page!=='stock'&&dates}
            {page==='stock'?<><button className="btn" onClick={addProduct}><Plus size={16}/>新增商品</button>{primaryAction('buy')}</>:
              kind?primaryAction(kind):<>
              {page==='all'&&<button className="btn" onClick={()=>entry('expense')}><Wallet size={15}/>记支出</button>}
              <button className="btn" onClick={()=>entry('buy')}><PackagePlus size={16}/>进货入库</button>
              {primaryAction('sale')}</>}
          </div>
        </div>}
        {home?<><Metrics all={ledger.rows} period={period} rows={rows} show={show} motion={motion} theme={theme} qty={quantity} onSelect={id=>{
          if(id==='costs')dialog({type:'money'})
          else go(id==='sales'?'sale':id==='fees'?'expense':'stock')
        }}/>
          <div className="charts"><Trend rows={rows} period={period} show={show} theme={theme} inspect={span=>{setTime(span);go('all')}}/>{breakdown}</div>
          <Transactions book={book} rows={rows} open={open} show={show} recent more={()=>go('all')}/>
        </>:page==='stock'?<>
          <div className="card summary-bar">库存总值 <b>{show?money(ledger.rows.at(-1)?.value||0,true):'••••'}</b><span/>在库数量 <b>{quantity} 件</b><span/>
            <button className="link warn" onClick={()=>go('stock','',!alertOnly)}>库存预警 {warnings} 项</button></div>
          {inventory}
        </>:page==='parties'?<Parties rows={rows} show={show} onSelectParty={openParty} allUnpaidCount={unpaid.count} onShowAll={()=>setTime('all')}/>:<>
          {category&&<div className="tabs">
            <Segmented size="md" value={tab} onChange={setTab} label="项目视图" options={[{id:'all',name:'项目流水'},{id:'stock',name:'商品与库存'}]}/>
            <div className="spacer"/><button className="link" onClick={()=>entry('expense')}><Plus size={15}/>记支出</button>
          </div>}
          {selected&&<button className="link focus-clear" onClick={()=>setFocus('')}><BookOpen size={16}/>{itemLabel(selected)}　× 清除筛选</button>}
          {focusParty&&<button className="link focus-clear" onClick={()=>setFocusParty('')}><Users size={16}/>往来方：{focusParty}　× 清除筛选</button>}
          {tab==='stock'?inventory:<>
            <Transactions key={alertOnly+':'+focus+':'+focusParty} book={book} rows={rows} open={open} show={show} cat={cat||filter} focusItem={focus} focusParty={focusParty} changeCat={cat||focus?undefined:setFilter} kind={kind} onImport={()=>dialog({type:'import'})}/>
          </>}
        </>}
      </main>
    </div>
    {modal?.type==='entry'&&<EntryForm {...shared} initial={modal}/>}
    {modal?.type==='item'&&<ProductForm {...shared} stock={modal.stock} cat={cat||filter||undefined}/>}
    {modal?.type==='adjust'&&<StockAdjustDialog {...shared} stock={modal.stock}/>}
    {modal?.type==='detail'&&<Detail {...shared} row={modal.row} allRows={ledger.rows}
      onSelectRow={row=>dialog({type:'detail',row})}
      edit={()=>dialog({type:'entry',existing:modal.row,kind:modal.row.kind})}
      duplicate={()=>dialog({type:'entry',prefill:modal.row,kind:modal.row.kind})}/>}
    {modal?.type==='cat'&&<CategoryForm {...shared} category={modal.category}/>}
    {modal?.type==='data'&&<DataDialog {...shared} activate={activate} account={account} backupMeta={backupMeta}
      syncState={syncState} onBindFile={handleBindFile} onSyncFileNow={handleSyncFileNow} onUnbindFile={handleUnbindFile}
      onBackedUp={()=>{setBackupMeta(markBackedUp(account));notify('JSON 备份已导出','ok')}}
      onOpenImport={()=>dialog({type:'import'})}/>}
    {modal?.type==='import'&&<ImportDialog {...shared} account={account}/>}
    {modal?.type==='money'&&<ProfitDialog rows={rows} period={period} book={book} close={close} onCopyReport={copyReport}/>}
    {modal?.type==='search'&&<SearchDialog book={book} rows={ledger.rows} stocks={stocks} open={open} history={history} close={close} show={show} onCommand={runCommand} account={account} motion={motion} theme={theme}/>}
    {modal?.type==='help'&&<Help close={close}/>}
    <CelebrationFX event={burst} theme={theme} motion={motion}/>
    {toast&&<div key={toast.id} role="status" className={'toast toast-'+toast.tone+(toast.leaving?' leaving':'')}>
      {toast.tone==='warn'?<CircleAlert size={16}/>:toast.tone==='info'?<Sparkles size={15}/>:<Check size={16}/>}
      <span>{toast.text}</span>
      {toast.undoBook&&<button type="button" className="toast-undo" onClick={undoDelete}><RotateCcw size={13}/>撤销</button>}
      <i className="toast-bar" style={{animationDuration:toast.duration+'ms'}} aria-hidden="true"/>
    </div>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
