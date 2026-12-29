import {createRoot} from 'react-dom/client'
import {useEffect,useMemo,useState} from 'react'
import {LayoutDashboard, PackagePlus, ShoppingCart, Boxes,Wallet,ScrollText,Plus,Database, CircleHelp, Maximize, Minimize, Layers3, Search, Bell, ChevronDown, Eye, EyeOff, Check, SquarePen, CircleAlert,Menu,BookOpen} from 'lucide-react'
import {type Book,type Kind,type Row,type Stock,type Period,type Category,calculate,inside,low,itemLabel,money} from './ledger'
import {load,persist,type Account,accountNames} from './storage'
import {Brand,Avatar,CatIcon,accent,Modal} from './ui'
import {Metrics,Trend,Breakdown,Profit} from './charts'
import {Flight} from './flight'
import orbit from './assets/orbit.png'
import {EntryForm,CategoryForm,ProductForm,Detail,actions} from './forms'
import {Transactions,Inventory,SearchDialog,ProfitDialog} from './tables'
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
  const [tab,setTab]=useState('all')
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
  function toggleMotion(){
    setMotion(!motion)
    try{localStorage.setItem('yingji.effects',motion?'off':'on')}catch{/* 此时仅本次生效 */}
  }
  async function toggleFull(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{setToast('当前窗口不支持全屏')}
  }
  useEffect(()=>{
    const update=()=>setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange',update)
    return ()=>document.removeEventListener('fullscreenchange',update)
  },[])
  const [mobile,setMobile]=useState(false)
  const [toast,setToast]=useState('')
  const [stale,setStale]=useState(false)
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
  function dialog(d:Dialog){setModal(d);setPop(null);setMobile(false)}
  function entry(k:Kind,s?:Stock){dialog({type:'entry',kind:k,product:s?.item.id,cat:s?.item.cat||cat||filter||undefined})}
  function open(row:Row){dialog({type:'detail',row})}
  function go(next:Page,category='',alerts=false){
    setPage(next);setFilter('');setFocus('');setAlertOnly(alerts);setCat(category);setTab('all')
    setPop(null);setMobile(false);close();window.scrollTo({top:0})
  }
  function history(s:Stock){go('all');setFocus(s.item.id);setTime('all')}
  function activate(a:Account){
    if(a===account){setPop(null);return}
    setState(load(a));setStale(false);setTime('30');setShow(true);go('home');setToast('已切换到'+accountNames[a])
  }
  function commit(next:Book,message:string){
    const updated=persist(account,state.raw,next)
    setState(updated)
    if(next.entries.length>book.entries.length)setBoost(b=>b+1)
    if(cat&&!next.categories.some(c=>c.id===cat))go('home')
    if(next.entries.length>book.entries.length&&!inside(next.entries.at(-1)!.date,period))setTime('all')
    close();setToast(message)
  }
  const shared={book,close,commit}
  const popup=(key:Pop)=>()=>setPop(pop===key?null:key)
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setPop(null);setMobile(false)}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault()
        if(!modal) dialog({type:'search'})
      }
    }
    const click=(e:MouseEvent)=>{if(!(e.target as HTMLElement).closest('.relative'))setPop(null)}
    const sync=(e:StorageEvent)=>{if(e.key===null||e.key==='yingji.v1.'+account)setStale(true)}
    window.addEventListener('keydown',handler);window.addEventListener('click',click);window.addEventListener('storage',sync)
    return ()=>{window.removeEventListener('keydown',handler);window.removeEventListener('click',click);window.removeEventListener('storage',sync)}
  },[modal,account])
  useEffect(()=>{
    if(!toast)return
    const timer=setTimeout(()=>setToast(''),2500)
    return ()=>clearTimeout(timer)
  },[toast])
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
    {mobile&&<><button className="shade" onClick={()=>setMobile(false)} aria-label="关闭导航"/>
      <aside>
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
        <nav>
          {nav.map(navItem)}
          <div className="relative">
            <button className={'nav-item '+(cat?'active':'')} onClick={popup('categories')} aria-expanded={pop==='categories'}><Layers3 size={17}/>项目分类<ChevronDown size={14}/></button>
            {pop==='categories'&&<div className="popover category-pop">{catList}{addCat}</div>}
          </div>
        </nav>
        <div className="spacer"/>
        <button className="icon-btn top-search" title="搜索商品、型号、单号 (Ctrl K)" aria-label="全局搜索" onClick={()=>dialog({type:'search'})}><Search size={19}/></button>
        {document.fullscreenEnabled&&<button className="icon-btn fullscreen" title={full?'退出全屏':'全屏显示'} onClick={toggleFull}>{full?<Minimize size={18}/>:<Maximize size={18}/>}</button>}
        <div className="relative">
          <button className="icon-btn bell" onClick={popup('alerts')} aria-label={'库存预警 '+warnings}><Bell size={20}/>{warnings>0&&<i/>}</button>
          {pop==='alerts'&&<Alerts stocks={stocks} buy={s=>entry('buy',s)} go={()=>go('stock','',true)}/>}
        </div>
        <div className="vline"/>
        <div className="relative">
          <button className="account" onClick={popup('account')}><Avatar/>{accountNames[account]}<ChevronDown size={15}/></button>
          {pop==='account'&&<div className="popover book-pop"><Books account={account} activate={activate}/>{settings}<div className="status"><i/>已保存到本地</div></div>}
        </div>
      </div></header>
      <main key={page+cat+focus+account}>
        {!home&&<img className="inner-sky" src={orbit} alt="" draggable={false}/>}
        {stale&&<div className="error-text"><CircleAlert size={16}/>其他窗口已更新账本 <button className="link" onClick={()=>location.reload()}>刷新页面</button></div>}
        {home?<section className="hero" aria-label="经营概览">
          <Flight motion={motion} boost={boost} toggle={toggleMotion}/>
          <div className="hero-copy">
            <div className="profit-head"><h1>本期净利润</h1>{eye}<i/>{dates}</div>
            <Profit all={ledger.rows} rows={rows} period={period} show={show} motion={motion} inspect={()=>dialog({type:'money'})}/>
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
        {home?<><Metrics all={ledger.rows} period={period} rows={rows} show={show} qty={quantity} onSelect={id=>{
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
          {category&&<div className="tabs">{[['all','项目流水'],['stock','商品与库存']].map(([id,name])=><button key={id} onClick={()=>setTab(id)} className={tab===id?'active':''}>{name}</button>)}
            <div className="spacer"/><button className="link" onClick={()=>entry('expense')}><Plus size={15}/>记支出</button></div>}
          {selected&&<button className="link" onClick={()=>setFocus('')}><BookOpen size={16}/>{itemLabel(selected)}　× 清除筛选</button>}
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
    {modal?.type==='search'&&<SearchDialog book={book} rows={ledger.rows} stocks={stocks} open={open} history={history} close={close} show={show}/>}
    {modal?.type==='help'&&<Help close={close}/>}
    {toast&&<div role="status" className="toast"><Check size={17}/>{toast}</div>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)

