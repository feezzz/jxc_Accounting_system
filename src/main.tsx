import {createRoot} from 'react-dom/client'
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {LayoutDashboard, PackagePlus, ShoppingCart, Boxes,Wallet,ScrollText,Plus,Database, CircleHelp, Maximize, Minimize, Layers3, Search, Bell, ChevronDown, Eye, EyeOff, Check, SquarePen, CircleAlert,Menu,BookOpen,Sparkles} from 'lucide-react'
import {type Book,type Kind,type Row,type Stock,type Period,type Category,calculate,inside,low,itemLabel,money} from './ledger'
import {load,persist,type Account,accountNames} from './storage'
import {Brand,Avatar,CatIcon,accent,Modal,AnimatedPop,Segmented,useSpotlight} from './ui'
import {Metrics,Trend,Breakdown,Profit} from './charts'
import {Flight,InnerSky} from './flight'
import {EntryForm,CategoryForm,ProductForm,Detail,actions} from './forms'
import {Transactions,Inventory,SearchDialog,ProfitDialog,type QuickCommand} from './tables'
import {Dates,DataDialog,Books,Alerts,Help,range} from './controls'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/sora'
import './style.css'
import './responsive.css'

type Page='home'|Kind|'stock'|'all'|'category'
type Dialog={type:'entry',kind:Kind,existing?:Row,cat?:string,product?:string}|
  {type:'item',stock?:Stock}|{type:'detail',row:Row}|{type:'cat',category?:Category}|
  {type:'search'|'money'|'data'|'help'}
type Pop='account'|'dates'|'alerts'|'categories'|null
type ToastState={id:number,text:string,tone:'ok'|'info'|'warn',leaving:boolean}
const nav=[
  {key:'home',name:'经营概览',Icon:LayoutDashboard},
  {key:'buy',name:'进货管理',Icon:PackagePlus},
  {key:'sale',name:'销售管理',Icon:ShoppingCart},
  {key:'stock',name:'库存管理',Icon:Boxes},
  {key:'expense',name:'费用支出',Icon:Wallet},
  {key:'all',name:'交易流水',Icon:ScrollText},
] as const

function App(){
  const [state,setState]=useState(()=>load())
  const {book,account}=state
  const ledger=useMemo(()=>calculate(book),[book])
  const [page,setPage]=useState<Page>('home')
  const [filter,setFilter]=useState('')
  const [focus,setFocus]=useState('')
  const [alertOnly,setAlertOnly]=useState(false)
  const [cat,setCat]=useState('')
  const [tab,setTab]=useState<'all'|'stock'>('all')
  const [show,setShow]=useState(true)
  const [time,setTime]=useState<string|Period>('30')
  const [pop,setPop]=useState<Pop>(null)
  const [modal,setModal]=useState<Dialog>()
  const [full,setFull]=useState(!!document.fullscreenElement)
  const [motion,setMotion]=useState(()=>{
    try{return localStorage.getItem('yingji.effects')!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
    catch{return false}
  })
  const [boost,setBoost]=useState(0)
  const [mobile,setMobile]=useState(false)
  const [mobileClosing,setMobileClosing]=useState(false)
  const [toast,setToast]=useState<ToastState|null>(null)
  const [stale,setStale]=useState(false)
  const toastTimers=useRef<{a:number,b:number}>({a:0,b:0})
  const navRef=useRef<HTMLElement>(null)
  const [beam,setBeam]=useState<{left:number,width:number,ready:boolean}>({left:0,width:0,ready:false})

  useSpotlight(motion)

  function notify(text:string,tone:'ok'|'info'|'warn'='ok'){
    clearTimeout(toastTimers.current.a)
    clearTimeout(toastTimers.current.b)
    const id=Date.now()+Math.random()
    setToast({id,text,tone,leaving:false})
    toastTimers.current.a=window.setTimeout(()=>{
      setToast(cur=>cur&&cur.id===id?{...cur,leaving:true}:cur)
      toastTimers.current.b=window.setTimeout(()=>{
        setToast(cur=>cur&&cur.id===id?null:cur)
      },240)
    },2500)
  }

  function closeMobile(){
    if(!mobile)return
    if(!motion){setMobile(false);return}
    setMobileClosing(true)
    window.setTimeout(()=>{setMobile(false);setMobileClosing(false)},220)
  }

  function toggleMotion(){
    const next=!motion
    setMotion(next)
    try{localStorage.setItem('yingji.effects',next?'on':'off')}catch{/* 此时仅本次生效 */}
    notify(next?'星航动效已启用':'已切换至静谧低动效模式','info')
  }
  async function toggleFull(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{notify('当前窗口不支持全屏','warn')}
  }
  useEffect(()=>{
    const update=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',update)
    return ()=>{
      document.removeEventListener('fullscreenchange',update)
      clearTimeout(toastTimers.current.a)
      clearTimeout(toastTimers.current.b)
    }
  },[])

  const period=typeof time==='string'?range(time,book):time
  const rows=ledger.rows.filter(r=>inside(r.date,period))
  const stocks=ledger.stocks
  const warnings=stocks.filter(low).length
  const quantity=stocks.reduce((n,s)=>n+s.qty,0)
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
    setPage(next);setFilter('');setFocus('');setAlertOnly(alerts);setCat(category);setTab('all')
    setPop(null);setMobile(false);setMobileClosing(false);close();window.scrollTo({top:0})
  }
  function history(s:Stock){go('all');setFocus(s.item.id);setTime('all')}
  function activate(a:Account){
    if(a===account){setPop(null);return}
    setState(load(a));setStale(false);setTime('30');setShow(true);go('home');notify('已切换到'+accountNames[a],'info')
  }
  function commit(next:Book,message:string){
    const updated=persist(account,state.raw,next)
    setState(updated)
    if(next.entries.length>book.entries.length)setBoost(b=>b+1)
    if(cat&&!next.categories.some(c=>c.id===cat))go('home')
    if(next.entries.length>book.entries.length&&!inside(next.entries.at(-1)!.date,period))setTime('all')
    close();notify(message,'ok')
  }
  function runCommand(cmd:QuickCommand){
    if(cmd==='sale'||cmd==='buy'||cmd==='expense')entry(cmd)
    else if(cmd==='switch')activate(account==='demo'?'mine':'demo')
    else if(cmd==='motion'){close();toggleMotion()}
  }

  // Fluid sliding plasma indicator for top navigation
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
  },[page,cat,warnings])

  const shared={book,close,commit}
  const popup=(key:Pop)=>()=>setPop(pop===key?null:key)
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setPop(null);closeMobile()}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault()
        if(!modal) dialog({type:'search'})
      }
    }
    const click=(e:MouseEvent)=>{if(!(e.target as HTMLElement).closest('.relative'))setPop(null)}
    const sync=(e:StorageEvent)=>{if(e.key===null||e.key==='yingji.v1.'+account)setStale(true)}
    window.addEventListener('keydown',handler);window.addEventListener('click',click);window.addEventListener('storage',sync)
    return ()=>{window.removeEventListener('keydown',handler);window.removeEventListener('click',click);window.removeEventListener('storage',sync)}
  },[modal,account,mobile,motion])

  if(state.blocked)return <Modal title="本地账本暂时无法读取" close={()=>location.reload()} small><div className="modal-body guide">
    <p>请确认当前浏览器允许本地存储。原有账本未被覆盖。</p><button className="btn" onClick={()=>location.reload()}>重试</button>
    <button className="btn primary" onClick={()=>activate(account==='mine'?'demo':'mine')}>切换账本</button>
  </div></Modal>
  const addProduct=()=>dialog({type:'item'})
  const dates=<Dates value={time} change={setTime} open={pop==='dates'} close={()=>setPop(null)} toggle={popup('dates')}/>
  const eye=<button className="icon-btn" title={show?'隐藏金额':'显示金额'} onClick={()=>setShow(!show)}>{show?<Eye size={18}/>:<EyeOff size={18}/>}</button>
  const navItem=({key,name,Icon}:typeof nav[number])=><button key={key} className={'nav-item '+(page===key?'active':'')} aria-current={page===key?'page':undefined} title={name} onClick={()=>go(key)}>
    <Icon size={17}/><span>{name}</span>{key==='stock'&&warnings>0&&<b className="nav-count">{warnings}</b>}</button>
  const primaryAction=(k:Kind)=><button className="btn primary" onClick={()=>entry(k)}><Plus size={18}/>{actions[k]}</button>
  const inventory=<Inventory book={book} stocks={stocks} cat={cat||filter} initial={alertOnly?'low':''} key={'inventory'+String(alertOnly)+cat}
    changeCat={cat?undefined:setFilter} history={history} edit={stock=>dialog({type:'item',stock})}
    buy={s=>entry('buy',s)} sell={s=>entry('sale',s)} add={cat?addProduct:undefined} show={show}/>
  const breakdown=<Breakdown add={()=>dialog({type:'cat'})} show={show} rows={rows} categories={book.categories} select={id=>go('category',id)}/>
  const catList=book.categories.map(c=><button key={c.id} title={c.name} className={'category '+(cat===c.id?'active':'')} style={accent(c.color)} onClick={()=>go('category',c.id)}>
    <CatIcon id={c.id}/><span>{c.name}</span></button>)
  const addCat=<button className="add-cat" onClick={()=>dialog({type:'cat'})}><Plus size={16}/>新增项目分类</button>
  const settings=<><button className="manage" onClick={()=>dialog({type:'data'})}><Database size={16}/>账本与数据</button>
    <button className="manage" onClick={()=>dialog({type:'help'})}><CircleHelp size={16}/>使用说明</button></>
  return <div className={'layout'+(motion?'':' calm')+(mobile?' mobile':'')+(home?' home':' inside')}>
    {mobile&&<><button className={'shade'+(mobileClosing?' closing':'')} onClick={closeMobile} aria-label="关闭导航"/>
      <aside className={mobileClosing?'closing':''}>
        <Brand/>
        {nav.map(navItem)}
        <h3>项目分类</h3>
        {catList}{addCat}
        <div className="spacer"/>{settings}
      </aside>
    </>}
    <div className="workspace">
      <header><div className="bar">
        <button className="icon-btn menu" onClick={()=>setMobile(true)} aria-label="导航菜单"><Menu size={22}/></button>
        <button className="home-link" onClick={()=>go('home')} aria-label="盈记首页"><Brand/></button>
        <nav ref={navRef}>
          {beam.ready&&<span className="nav-beam" aria-hidden="true" style={{transform:`translateX(${beam.left}px)`,width:beam.width}}/>}
          {nav.map(navItem)}
          <div className="relative">
            <button className={'nav-item '+(cat?'active':'')} onClick={popup('categories')} aria-expanded={pop==='categories'}><Layers3 size={17}/><span>项目分类</span><ChevronDown size={14} className="chevron"/></button>
            <AnimatedPop open={pop==='categories'} className="category-pop">{catList}{addCat}</AnimatedPop>
          </div>
        </nav>
        <div className="spacer"/>
        <button className="top-search" title="搜索商品、型号、单号与快捷指令 (Ctrl K)" aria-label="全局搜索" onClick={()=>dialog({type:'search'})}>
          <Search size={16}/><span className="search-text">搜索</span><kbd className="kbd-hint">Ctrl K</kbd>
        </button>
        {document.fullscreenEnabled&&<button className="icon-btn fullscreen" title={full?'退出全屏':'全屏显示'} onClick={toggleFull}>{full?<Minimize size={18}/>:<Maximize size={18}/>}</button>}
        <div className="relative">
          <button className="icon-btn bell" onClick={popup('alerts')} aria-expanded={pop==='alerts'} aria-label={'库存预警 '+warnings}><Bell size={20}/>{warnings>0&&<i/>}</button>
          <Alerts open={pop==='alerts'} stocks={stocks} buy={s=>entry('buy',s)} go={()=>go('stock','',true)}/>
        </div>
        <div className="vline"/>
        <div className="relative">
          <button className={'account account-'+account} onClick={popup('account')} aria-expanded={pop==='account'}>
            <Avatar/>
            <span className="account-name"><i className="account-dot" aria-hidden="true"/>{accountNames[account]}</span>
            <ChevronDown size={15} className="chevron"/>
          </button>
          <AnimatedPop open={pop==='account'} className="book-pop"><Books account={account} activate={activate}/>{settings}<div className="status"><i/>已保存到本地</div></AnimatedPop>
        </div>
      </div></header>
      <main key={page+cat+focus+account}>
        {!home&&<InnerSky motion={motion}/>}
        {stale&&<div className="error-text"><CircleAlert size={16}/>其他窗口已更新账本 <button className="link" onClick={()=>location.reload()}>刷新页面</button></div>}
        {home?<section className="hero" aria-label="经营概览">
          <Flight motion={motion} boost={boost} toggle={toggleMotion}/>
          <div className="hero-copy">
            <div className="profit-head"><h1>本期净利润</h1>{eye}<i/>{dates}{account==='demo'&&<button type="button" className="demo-pill" onClick={popup('account')} title="当前为演示数据，点击可切换至「我的账本」">演示模式</button>}</div>
            <Profit all={ledger.rows} rows={rows} period={period} show={show} motion={motion} boost={boost} inspect={()=>dialog({type:'money'})}/>
            <div className="actions">
              {primaryAction('sale')}
              <button className="btn" onClick={()=>entry('buy')}><PackagePlus size={17}/>进货入库</button>
              <button className="btn" onClick={()=>entry('expense')}><Wallet size={16}/>记支出</button>
            </div>
          </div>
        </section>:<div className="page-head">
          <div className="heading">
            <h1>{heading}</h1>
            {cat&&<button className="icon-btn" onClick={()=>dialog({type:'cat',category})} title="编辑分类"><SquarePen size={18}/></button>}
            {eye}
          </div>
          <div className="actions">
            {page!=='stock'&&dates}
            {page==='stock'?<><button className="btn" onClick={addProduct}><Plus size={17}/>新增商品</button>{primaryAction('buy')}</>:
              kind?primaryAction(kind):<>
              {page==='all'&&<button className="btn" onClick={()=>entry('expense')}><Wallet size={16}/>记支出</button>}
              <button className="btn" onClick={()=>entry('buy')}><PackagePlus size={17}/>进货入库</button>
              {primaryAction('sale')}</>}
          </div>
        </div>}
        {home?<><Metrics all={ledger.rows} period={period} rows={rows} show={show} motion={motion} qty={quantity} onSelect={id=>{
          if(id==='costs')dialog({type:'money'})
          else go(id==='sales'?'sale':id==='fees'?'expense':'stock')
        }}/>
          <div className="charts"><Trend rows={rows} period={period} show={show} inspect={span=>{setTime(span);go('all')}}/>{breakdown}</div>
          <Transactions book={book} rows={rows} open={open} show={show} recent more={()=>go('all')}/>
        </>:page==='stock'?<>
          <div className="card summary-bar">库存总值 <b>{show?money(ledger.rows.at(-1)?.value||0,true):'••••'}</b><span/>在库数量 <b>{quantity} 件</b><span/>
            <button className="link warn" onClick={()=>go('stock','',!alertOnly)}>库存预警 {warnings} 项</button></div>
          {inventory}
        </>:<>
          {category&&<div className="tabs">
            <Segmented size="md" value={tab} onChange={setTab} label="项目视图" options={[{id:'all',name:'项目流水'},{id:'stock',name:'商品与库存'}]}/>
            <div className="spacer"/><button className="link" onClick={()=>entry('expense')}><Plus size={15}/>记支出</button>
          </div>}
          {selected&&<button className="link focus-clear" onClick={()=>setFocus('')}><BookOpen size={16}/>{itemLabel(selected)}　× 清除筛选</button>}
          {tab==='stock'?inventory:<>
            <Transactions key={alertOnly+':'+focus} book={book} rows={rows} open={open} show={show} cat={cat||filter} focusItem={focus} changeCat={cat||focus?undefined:setFilter} kind={kind}/>
          </>}
        </>}
      </main>
    </div>
    {modal?.type==='entry'&&<EntryForm {...shared} initial={modal}/>}
    {modal?.type==='item'&&<ProductForm {...shared} stock={modal.stock} cat={cat||filter||undefined}/>}
    {modal?.type==='detail'&&<Detail {...shared} row={modal.row} edit={()=>dialog({type:'entry',existing:modal.row,kind:modal.row.kind})}/>}
    {modal?.type==='cat'&&<CategoryForm {...shared} category={modal.category}/>}
    {modal?.type==='data'&&<DataDialog {...shared} activate={activate} account={account}/>}
    {modal?.type==='money'&&<ProfitDialog rows={rows} period={period} book={book} close={close}/>}
    {modal?.type==='search'&&<SearchDialog book={book} rows={ledger.rows} stocks={stocks} open={open} history={history} close={close} show={show} onCommand={runCommand} account={account} motion={motion}/>}
    {modal?.type==='help'&&<Help close={close}/>}
    {toast&&<div key={toast.id} role="status" className={'toast toast-'+toast.tone+(toast.leaving?' leaving':'')}>
      {toast.tone==='warn'?<CircleAlert size={17}/>:toast.tone==='info'?<Sparkles size={16}/>:<Check size={17}/>}
      <span>{toast.text}</span>
      <i className="toast-bar" aria-hidden="true"/>
    </div>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
