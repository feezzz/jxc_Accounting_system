import {useEffect,useRef,useState} from 'react'
import {ArrowRight,CalendarDays,Check,ChevronDown,Download,Upload,HardDrive,TriangleAlert,BookOpen} from 'lucide-react'
import {type Account,accountNames,download} from './storage'
import {type Book,type Period,type Stock,calculate,localDate,shift,failure,low} from './ledger'
import {Choice,Modal,Item,AnimatedPop} from './ui'
import {ErrorText,type Commit} from './forms'
export function range(key:string,book:Book):Period{
  const today=localDate()
  const start=key==='all'?book.entries.reduce((a,b)=>a<b.date?a:b.date,today):
    key==='month'?today.slice(0,8)+'01':shift(today,1-Number(key))
  return {from:start,to:today}
}
const presets=[['1','今天'],['7','近7天'],['30','近30天'],['month','本月'],['90','近90天'],['all','全部时间']]
export function Dates({value,change,close,open,toggle}:{value:string|Period,change:(v:string|Period)=>void,close:()=>void,open:boolean,toggle:()=>void}){
  const [from,setFrom]=useState(typeof value==='string'?shift(localDate(),-29):value.from)
  const [to,setTo]=useState(typeof value==='string'?localDate():value.to)
  useEffect(()=>{
    if(typeof value!=='string'){setFrom(value.from);setTo(value.to)}
  },[value])
  const label=typeof value==='string'?presets.find(o=>o[0]===value)![1]:value.from.slice(5)+' 至 '+value.to.slice(5)
  function apply(v:string|Period){change(v);close()}
  return <div className="relative">
    <button type="button" className="btn date" onClick={toggle} aria-expanded={open}><CalendarDays size={17}/>{label}<ChevronDown size={15} className="chevron"/></button>
    <AnimatedPop open={open} className="date-pop">
      <div className="presets">{presets.map(([id,name])=><Choice key={id} name={name} active={value===id} action={()=>apply(id)}/>)}</div>
      <form onSubmit={e=>{e.preventDefault();apply({from,to})}}>
        <span>自定义时段</span>
        <input aria-label="开始时间" type="date" min="1900-01-01" value={from} max={to||localDate()} required onChange={e=>setFrom(e.target.value)}/>
        <input aria-label="结束时间" type="date" min={from} value={to} max={localDate()} required onChange={e=>setTo(e.target.value)}/>
        <button className="btn primary">应用</button>
      </form>
    </AnimatedPop>
  </div>
}
export function Books({account,activate}:{account:Account,activate:(v:Account)=>void}){
  return <div className="books">
    {(['mine','demo'] as Account[]).map(id=><button type="button" key={id} onClick={()=>activate(id)} className={account===id?'current':''}>
      <BookOpen size={18}/><span>{accountNames[id]}<small>{id==='demo'?'用示例数据体验功能':'记录自己的真实业务'}</small></span>{account===id?<Check size={17}/>:<ArrowRight size={16}/>}
    </button>)}
  </div>
}
export function Alerts({stocks,go,buy,open}:{stocks:Stock[],go:()=>void,buy:(s:Stock)=>void,open:boolean}){
  const list=stocks.filter(low)
  return <AnimatedPop open={open} className="alerts"><h3><TriangleAlert size={16}/>库存预警 <span>{list.length}</span></h3>
    <div className="results">{list.length?list.map(s=><button type="button" key={s.item.id} onClick={()=>buy(s)}><Item p={s.item}/><span className="warn">剩 {s.qty} {s.item.unit}</span></button>):<p className="muted">所有商品库存充足</p>}</div>
    <button type="button" className="link" onClick={go}>查看预警商品<ArrowRight size={15}/></button>
  </AnimatedPop>
}

export function DataDialog({book,account,commit,activate,close}:{book:Book,account:Account,commit:Commit,activate:(v:Account)=>void,close:()=>void}){
  const input=useRef<HTMLInputElement>(null)
  const [incoming,setIncoming]=useState<Book>()
  const [error,setError]=useState('')
  function backup(){download(JSON.stringify(book,null,2),accountNames[account]+'备份')}
  async function read(file?:File){
    if(!file)return
    setIncoming(undefined);setError('')
    try{
      const parsed=JSON.parse(await file.text())
      calculate(parsed)
      setIncoming(parsed)
    }catch{setError('无法读取这份备份，请选择盈记导出的有效 JSON 账本。')}
  }
  return <Modal title="账本与数据" close={close} small>
    <div className="modal-body data-body">
      <Books account={account} activate={activate}/>
      <p><HardDrive size={17}/>当前账本有 {book.products.length} 个商品或服务，{book.entries.length} 笔流水</p>
      <div className="muted">两个账本独立保存在当前浏览器。更换浏览器、电脑或移动文件前，请先导出备份。清除浏览器数据会移除本地账本。</div>
      <div className="data-buttons">
        <button className="btn primary" onClick={backup}><Download size={16}/>导出备份</button>
        <button className="btn" onClick={()=>input.current?.click()}><Upload size={16}/>导入备份</button>
        <input type="file" hidden ref={input} accept=".json,application/json" onChange={e=>{read(e.target.files?.[0]);e.target.value=''}}/>
      </div>
      {incoming&&<div className="restore">
        <p>导入的 {incoming.products.length} 个商品和 {incoming.entries.length} 笔流水将替换「{accountNames[account]}」的全部数据。请先备份当前账本。</p>
        <button className="btn danger" onClick={()=>{try{commit(incoming,'备份已恢复')}catch(e){setError(failure(e))}}}>确认替换当前账本</button>
      </div>}
      <ErrorText error={error}/>
    </div>
  </Modal>
}
export function Help({close}:{close:()=>void}){
  return <Modal title="使用说明" close={close} small><div className="modal-body guide">
    <h3>开始记账</h3><p>点击右上角账本名称，选择“我的账本”从空白开始。演示账本的数据独立保存。</p>
    <h3>进货和销售</h3><p>通过“进货入库”新增商品，填写型号、配置、颜色、数量和单价。期初库存也可以这样录入。同款补货请选已有商品。</p>
    <p>“销售开单”自动带出商品成本。电子发票等服务可直接在销售时新增，填写收入和单位成本，无需进货。</p>
    <h3>成本和利润</h3><p>净利润 = 销售总额 − 已售成本 − 费用支出。商品成本按移动加权平均法计算。每单的额外开支是整单费用，请勿再重复记为独立支出。</p>
    <p>时段对比采用此前同样天数。库存总值始终为当前货值。点击流水可修改或删除，后续库存和利润会按日期重新计算，同一天按录入先后排序。</p>
    <h3>快捷键与提示</h3><p>按 Ctrl+K（Mac 为 ⌘K）打开全局搜索与快捷指令面板，支持方向键选择和快速开单。首页右下角按钮可随时暂停或恢复星航动效。</p>
    <h3>保留数据</h3><p>请固定在同一浏览器和地址使用。通过“账本与数据”导出 JSON 备份，可以在新设备上恢复。</p>
  </div></Modal>
}
