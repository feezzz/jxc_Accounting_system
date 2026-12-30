import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight,ArrowRight,Download,Search,Plus,SquarePen,TriangleAlert,ArrowLeftRight,ShoppingCart,PackagePlus,Wallet,Sparkles,BookOpen,FileSpreadsheet,Palette,Copy,Check,Users} from 'lucide-react'
import {type Book,type Stock,type Row,type Kind,type Period,type PartyRole,summary,unpaidSummary,partyStatements,money,kinds,searchKey,low,itemLabel,catName} from './ledger'
import {Item,CategoryText,Picker,Empty,Modal,Segmented} from './ui'
import {exportRows,exportStock,exportParties} from './storage'
import {themeOptions,type Theme} from './themes'

function Pager({count,offset,change}:{count:number,offset:number,change:(o:number)=>void}){
  return <div className="pager">共 {count} 条 <button className="icon-btn" aria-label="上一页" disabled={!offset} onClick={()=>change(offset-10)}><ChevronLeft size={16}/></button>
    {Math.floor(offset/10)+1} / {Math.max(1,Math.ceil(count/10))}
    <button className="icon-btn" aria-label="下一页" disabled={offset+10>=count} onClick={()=>change(offset+10)}><ChevronRight size={16}/></button></div>
}
function Query({q,set,placeholder,focus=false,onKeyDown}:{q:string,set:(v:string)=>void,placeholder:string,focus?:boolean,onKeyDown?:(e:React.KeyboardEvent<HTMLInputElement>)=>void}){
  return <div className="input-search"><Search size={16}/><input data-focus={focus||undefined} type="search" placeholder={placeholder} value={q} onChange={e=>set(e.target.value)} onKeyDown={onKeyDown}/></div>
}
export function Stats({rows,show=true}:{rows:Row[],show?:boolean}){
  const totals=summary(rows)
  return <div className="card stats">{[['销售总额',totals.sales],['已售成本',totals.costs],['费用支出',totals.fees],['净利润',totals.profit]].map(([k,v])=>
    <div key={k}>{k}<b>{show?money(+v,true):'••••'}</b></div>)}</div>
}
export function ProfitDialog({rows,close,period,book,onCopyReport}:{rows:Row[],close:()=>void,period:Period,book:Book,onCopyReport:()=>Promise<boolean>|boolean}){
  const t=summary(rows)
  const [copied,setCopied]=useState(false)
  async function copy(){if(await onCopyReport()){setCopied(true);setTimeout(()=>setCopied(false),1800)}}
  return <Modal title="利润明细" close={close} small>
    <div className="modal-body">
      <div className="profit-dialog-top">
        <span className="muted">{period.from} 至 {period.to}</span>
        <button type="button" className={'doc-chip'+(copied?' copied':'')} onClick={copy}>
          {copied?<><Check size={13}/>已复制简报</>:<><Copy size={13}/>复制经营简报</>}
        </button>
      </div>
      <dl className="detail">
        <div><dt>销售总额</dt><dd>{money(t.sales,true)}</dd></div>
        <div><dt>减去已售成本</dt><dd>{money(t.costs,true)}</dd></div>
        <div><dt>减去费用支出</dt><dd>{money(t.fees,true)}</dd></div>
      </dl>
      <div className="preview" data-tone={t.profit<0?'warn':t.profit>0?'good':'info'}>
        <span>净利润</span><b className={t.profit<0?'negative':'good'}>{money(t.profit,true)}</b>
        {t.sales>0&&<div className="profit-meter">
          <div className="meter-track" aria-hidden="true">
            <i style={{flexGrow:t.costs}}/><i style={{flexGrow:t.fees}}/><i style={{flexGrow:Math.max(0,t.profit)}}/>
          </div>
          <div className="meter-key">
            <span>成本 {money(t.costs)}</span><span>开支 {money(t.fees)}</span>
            <strong className={t.profit<0?'negative':'good'}>净利率 {(t.profit/t.sales*100).toFixed(2)}%</strong>
          </div>
        </div>}
      </div>
      <h3>各项目利润</h3>
      <dl className="detail">{[...book.categories,{id:'',name:'公共费用'}].map(c=>{
        const profit=summary(rows.filter(r=>r.cat===c.id)).profit
        return <div key={c.id}><dt>{c.name}</dt><dd className={profit<0?'negative':profit>0?'good':''}>{money(profit,true)}</dd></div>
      })}</dl>
      <div className="muted">商品售出时按移动加权平均价计入成本。服务按实际填写的成本计算。额外开支和独立费用均在发生时扣除。</div>
    </div>
  </Modal>
}
type TableProps={book:Book,rows:Row[],open:(r:Row)=>void,show:boolean,kind?:Kind,recent?:boolean,more?:()=>void,onImport?:()=>void,cat?:string,focusItem?:string,focusParty?:string,changeCat?:(id:string)=>void}
export function Transactions({book,rows,open,show,kind,recent=false,more,onImport,cat,focusItem,focusParty,changeCat}:TableProps){
  const [q,setQ]=useState('')
  const [filter,setFilter]=useState('')
  const [page,setPage]=useState(0)
  const hasFee=kind==='expense'
  const sales=kind==='sale'
  const list=rows.filter(r=>(kind?hasFee?r.kind==='expense'||r.fees>0:r.kind===kind:!filter||(filter==='unpaid'?r.unpaid>0:r.kind===filter))&&(!cat||r.cat===cat)&&(!focusItem||r.product===focusItem)&&(!focusParty||r.party.trim()===focusParty)
    &&(!q||searchKey(r).includes(q.trim().toLowerCase()))).reverse()
  const amount=list.reduce((s,r)=>s+(hasFee&&r.kind!=='expense'?r.fees:r.total),0)
  const offset=page>=list.length?0:page
  const recentOptions=[{id:'',name:'全部'},{id:'sale',name:'销售'},{id:'buy',name:'进货'},{id:'expense',name:'支出'}]
  const filterOptions=[{id:'',name:'全部类型'},{id:'sale',name:'销售'},{id:'buy',name:'进货'},{id:'expense',name:'支出'},{id:'unpaid',name:'未结清'}]
  const total=summary(list)
  return <>
    {!recent&&!kind&&<Stats rows={list} show={show}/>}
    {!recent&&kind&&<div className="card summary-bar">{kinds[kind]}记录 <b>{list.length} 笔</b><span/>{kinds[kind]}合计 <b>{show?money(amount,true):'••••'}</b>
      {kind==='sale'&&<><span/>单据利润 <b className={total.profit<0?'negative':'good'}>{show?money(total.profit,true):'••••'}</b></>}
      {hasFee&&<small>含进货和销售单中的额外开支</small>}
    </div>}
    <section className="card transactions">
      {recent?<div className="card-head"><h2><ArrowLeftRight size={18}/>最近流水</h2>
        <Segmented value={filter} onChange={setFilter} label="筛选流水类型" className="recent-filter"
          options={recentOptions}/>
        <button className="link" onClick={more}>查看全部 <ArrowRight size={16}/></button></div>:
        <div className="filters">
          <Query q={q} set={v=>{setQ(v);setPage(0)}} placeholder="搜索商品、单号、往来方"/>
          {changeCat&&<Picker label="筛选项目" value={cat||''} options={[{id:'',name:'全部分类'},...book.categories]} onChange={c=>{changeCat(c);setPage(0)}}/>}
          {!kind&&<Picker label="筛选类型" value={filter} onChange={k=>{setFilter(k);setPage(0)}} options={filterOptions}/>}
          {onImport&&<button className="btn push" onClick={onImport}><FileSpreadsheet size={15}/>批量导入</button>}
          <button className={'btn'+(onImport?'':' push')} onClick={()=>exportRows(book,list,hasFee)} disabled={!list.length}><Download size={15}/>导出流水</button>
        </div>}
      <div className="scroll">
        <table className={sales?'sales-list':''}><thead><tr>
          <th>商品 / 项目</th>{!sales&&<th>交易类型</th>}<th className="desktop">分类</th><th className="desktop">数量</th>
          {sales&&<th className="num desktop">销售单价</th>}
          <th className="num">{hasFee?'费用金额':'交易金额'}</th>
          {sales&&<><th className="num desktop">已售成本</th><th className="num desktop">额外开支</th></>}
          <th className={'num '+(sales?'':'desktop')}>{sales?'单据利润':'利润影响'}</th>
          <th className="desktop">交易时间</th><th aria-label="操作"/></tr></thead>
          <tbody>{list.slice(offset,offset+(recent?6:10)).map(r=>{
            const costOnly=hasFee&&r.kind!=='expense'
            const profit=costOnly?-r.fees:r.profit
            return <tr key={r.id} tabIndex={0} onClick={()=>open(r)}
              onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(r)}}}>
              <td><div className="item-wrap"><Item p={r.item} name={r.title} sub={costOnly?'额外开支':r.kind==='expense'?r.note||r.party:undefined}/>{r.batchId&&<span className="batch-tag" title="一单多品合单">合单</span>}</div></td>
              {!sales&&<td><span className={'badge '+r.kind}>{kinds[r.kind]}</span></td>}
              <td className="desktop"><CategoryText c={book.categories.find(c=>c.id===r.cat)}/></td>
              <td className="desktop">{r.kind==='expense'?'—':r.qty+' '+r.item?.unit}</td>
              {sales&&<td className="num desktop">{show?money(r.price,true):'••••'}</td>}
              <td className="num bold"><span className="amount-cell">
                <span>{show?money(costOnly?r.fees:r.total,true):'••••'}</span>
                {!costOnly&&r.unpaid>0&&<span className="unpaid-pill" title={r.kind==='sale'?'待收款':'待付款'}>欠 {show?money(r.unpaid):'••'}</span>}
              </span></td>
              {sales&&<><td className="num desktop">{show?money(r.cogs,true):'••••'}</td><td className="num desktop">{show?money(r.fees,true):'••••'}</td></>}
              <td className={'num bold '+(sales?'':'desktop ')+(profit<0?'negative':profit?'good':'muted')}>{!show?'••••':r.kind==='buy'&&!profit?'—':(profit>0?'+':'')+money(profit,true)}</td>
              <td className="time desktop">{r.date.slice(recent?5:0)} &nbsp;{r.time}</td>
              <td><button type="button" tabIndex={-1} className="icon-btn row-chevron" aria-label={'查看'+(r.item?.name||r.title)+'详情'}><ChevronRight size={17}/></button></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {!list.length&&<Empty>暂无符合条件的流水</Empty>}
      {!recent&&<Pager count={list.length} offset={offset} change={setPage}/>}
    </section>
  </>
}

const partyRoleMeta:Record<PartyRole,{name:string,cls:string}>={
  customer:{name:'客户',cls:'sale'},
  supplier:{name:'供应商',cls:'buy'},
  mixed:{name:'双向',cls:'mixed'}
}

export function Parties({rows,show,onSelectParty,allUnpaidCount=0,onShowAll}:{rows:Row[],show:boolean,onSelectParty:(party:string)=>void,allUnpaidCount?:number,onShowAll?:()=>void}){
  const [q,setQ]=useState('')
  const [filter,setFilter]=useState('')
  const [page,setPage]=useState(0)
  const allParties=useMemo(()=>partyStatements(rows),[rows])
  const unpaid=useMemo(()=>unpaidSummary(rows),[rows])
  const hiddenUnpaid=Math.max(0,allUnpaidCount-unpaid.count)
  const customerCount=useMemo(()=>allParties.filter(p=>p.role==='customer'||p.role==='mixed').length,[allParties])
  const supplierCount=useMemo(()=>allParties.filter(p=>p.role==='supplier'||p.role==='mixed').length,[allParties])
  const filtered=useMemo(()=>{
    const term=q.trim().toLowerCase()
    return allParties.filter(p=>{
      if(term&&!p.party.toLowerCase().includes(term))return false
      if(filter==='unpaid')return p.receivable>0||p.payable>0
      if(filter==='customer')return p.role==='customer'||p.role==='mixed'
      if(filter==='supplier')return p.role==='supplier'||p.role==='mixed'
      return true
    })
  },[allParties,q,filter])
  const offset=page>=filtered.length?0:page
  return <>
    {hiddenUnpaid>0&&onShowAll&&<div className="backup-banner">
      <span>当前时段外还有 {hiddenUnpaid} 笔未结清单据，避免漏收漏付建议切换查看全部时段</span>
      <button type="button" className="link" onClick={onShowAll}>查看全部时段 →</button>
    </div>}
    <div className="card stats party-stats">
      <div>应收欠款<b className={unpaid.receivable>0?'warn':''}>{show?money(unpaid.receivable,true):'••••'}</b></div>
      <div>应付欠款<b className={unpaid.payable>0?'negative':''}>{show?money(unpaid.payable,true):'••••'}</b></div>
      <div>往来客户<b>{customerCount} 家</b></div>
      <div>往来供应商<b>{supplierCount} 家</b></div>
    </div>
    <section className="card parties">
      <div className="filters">
        <Query q={q} set={v=>{setQ(v);setPage(0)}} placeholder="搜索客户、供应商或收款方"/>
        <Picker label="筛选往来方" value={filter} onChange={v=>{setFilter(v);setPage(0)}} options={[
          {id:'',name:'全部往来'},
          {id:'unpaid',name:'仅看欠款'},
          {id:'customer',name:'客户'},
          {id:'supplier',name:'供应商'}
        ]}/>
        <button className="btn push" onClick={()=>exportParties(filtered)} disabled={!filtered.length}><Download size={15}/>导出对账单</button>
      </div>
      <div className="scroll">
        <table>
          <thead><tr>
            <th>往来方</th><th>角色</th><th className="num">交易笔数</th><th className="num">销售额</th>
            <th className="num">采购 / 支出</th><th className="num">贡献利润</th>
            <th className="num">应收欠款</th><th className="num">应付欠款</th>
            <th>最近交易</th><th>操作</th>
          </tr></thead>
          <tbody>{filtered.slice(offset,offset+10).map(p=>{
            const role=partyRoleMeta[p.role]
            const outflow=p.buys+p.expenses
            return <tr key={p.party} tabIndex={0} onClick={()=>onSelectParty(p.party)}
              onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelectParty(p.party)}}}>
              <td className="party-name"><b>{p.party}</b></td>
              <td><span className={'badge '+role.cls}>{role.name}</span></td>
              <td className="num">{p.orderCount} 笔</td>
              <td className="num">{p.sales?(show?money(p.sales,true):'••••'):<span className="muted">—</span>}</td>
              <td className="num">{outflow?(show?money(outflow,true):'••••'):<span className="muted">—</span>}</td>
              <td className={'num bold '+(p.profit<0?'negative':p.profit>0?'good':'muted')}>{!show?'••••':(p.profit>0?'+':'')+money(p.profit,true)}</td>
              <td className="num">{p.receivable?<b className="warn">{show?money(p.receivable,true):'••••'}</b>:<span className="muted">—</span>}</td>
              <td className="num">{p.payable?<b className="negative">{show?money(p.payable,true):'••••'}</b>:<span className="muted">—</span>}</td>
              <td className="time">{p.lastDate}</td>
              <td><button type="button" className="link" onClick={e=>{e.stopPropagation();onSelectParty(p.party)}}>查看流水 <ChevronRight size={14}/></button></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {!filtered.length&&<Empty>{allParties.length?'暂无符合筛选条件的往来方':'当前时段暂无往来方记录（记账时填写客户、供应商或收款方即可自动对账）'}</Empty>}
      <Pager count={filtered.length} offset={offset} change={setPage}/>
    </section>
  </>
}

export function Inventory({book,stocks,cat,changeCat,edit,buy,sell,adjust,initial,history,add,onImport,show}:{book:Book,stocks:Stock[],cat:string,changeCat?:(v:string)=>void,edit:(s:Stock)=>void,buy:(s:Stock)=>void,sell:(s:Stock)=>void,adjust?:(s:Stock)=>void,initial?:string,history:(s:Stock)=>void,add?:()=>void,onImport?:()=>void,show:boolean}){
  const [q,setQ]=useState('')
  const [filter,setFilter]=useState(initial||'')
  const [page,setPage]=useState(0)
  const list=stocks.filter(s=>(!cat||s.item.cat===cat)&&(!filter||(filter==='low'?low(s):filter==='stock'?s.item.tracked:!s.item.tracked))&&
    itemLabel(s.item).toLowerCase().includes(q.toLowerCase().trim()))
  const offset=page>=list.length?0:page
  return <section className="card inventory">
    <div className="filters">
      <Query q={q} set={v=>{setQ(v);setPage(0)}} placeholder="搜索商品、配置、颜色"/>
      {changeCat&&<Picker label="筛选项目" value={cat} options={[{id:'',name:'全部分类'},...book.categories]} onChange={c=>{changeCat(c);setPage(0)}}/>}
      <Picker label="筛选库存" value={filter} onChange={v=>{setFilter(v);setPage(0)}} options={[{id:'',name:'全部状态'},{id:'low',name:'库存预警'},{id:'stock',name:'实物商品'},{id:'service',name:'服务项目'}]}/>
      {onImport&&<button className="btn push" onClick={onImport}><FileSpreadsheet size={15}/>批量导入</button>}
      {add?<button className={'btn'+(onImport?'':' push')} onClick={add}><Plus size={16}/>新增商品</button>:<button className={'btn'+(onImport?'':' push')} onClick={()=>exportStock(book,list)} disabled={!list.length}><Download size={15}/>导出库存</button>}
    </div>
    <div className="scroll"><table><thead><tr><th>商品 / 服务</th><th>项目分类</th><th>现有库存</th><th className="num">平均成本</th><th className="num">库存总值</th><th className="num">最近 / 参考售价</th><th>操作</th></tr></thead>
      <tbody>{list.slice(offset,offset+10).map(s=>{
        const p=s.item
        const isLow=low(s)
        const ratio=p.tracked?(p.warning>0?Math.min(1,s.qty/(p.warning*3)):s.qty>0?1:0):0
        return <tr key={p.id}>
          <td><button className="row-item" onClick={()=>history(s)} title="查看相关流水"><Item p={p}/></button></td>
          <td><CategoryText c={book.categories.find(c=>c.id===p.cat)}/></td>
          <td>
            {p.tracked?<div className="stock-cell">
              <div className="stock-top">
                <b className={isLow?'warn':''}>{s.qty} {p.unit}</b>
                {isLow&&<span className="low-pill" title={'预警值 '+p.warning+p.unit}><TriangleAlert size={12}/>低库存</span>}
              </div>
              <div className="stock-bar" aria-hidden="true"><i className={s.qty===0?'out':isLow?'low':'ok'} style={{width:(s.qty===0?100:Math.max(12,Math.round(ratio*100)))+'%'}}/></div>
            </div>:<span className="service-tag">服务项目</span>}
          </td>
          <td className="num">{s.qty?show?money(s.value/s.qty,true):'••••':'—'}</td>
          <td className="num bold">{p.tracked?show?money(s.value,true):'••••':'—'}</td>
          <td className="num">{s.lastPrice?show?money(s.lastPrice,true):'••••':'—'}</td>
          <td><div className="row-actions">{p.tracked&&<button className="link" onClick={()=>buy(s)}>进货</button>}
            <button className="link" disabled={p.tracked&&!s.qty} onClick={()=>sell(s)}>销售</button>
            {p.tracked&&adjust&&<button className="link" onClick={()=>adjust(s)}>盘点</button>}
            <button className="icon-btn" aria-label={'编辑'+p.name} onClick={()=>edit(s)}><SquarePen size={16}/></button>
          </div></td>
        </tr>
      })}</tbody></table></div>
    {!list.length&&<Empty>暂无符合条件的商品</Empty>}
    <Pager count={list.length} offset={offset} change={setPage}/>
  </section>
}

export type QuickCommand='sale'|'buy'|'expense'|'parties'|'import'|'switch'|'motion'|'theme:doodle'|'theme:cartoon'|'theme:japanese'
type CommandItem={key:string,group:'cmd'|'goods'|'rows',run:()=>void,node:ReactNode}

export function SearchDialog({book,stocks,rows,close,open,history,show,onCommand,account,motion,theme}:{
  book:Book,stocks:Stock[],rows:Row[],close:()=>void,open:(r:Row)=>void,history:(s:Stock)=>void,show:boolean,
  onCommand?:(cmd:QuickCommand)=>void,account?:string,motion?:boolean,theme?:Theme
}){
  const [q,setQ]=useState('')
  const [cursor,setCursor]=useState(0)
  const bodyRef=useRef<HTMLDivElement>(null)
  const term=q.toLowerCase().trim()

  const items=useMemo(()=>{
    const out:CommandItem[]=[]
    if(onCommand){
      const cmds=[
        {id:'sale' as const,label:'新建销售开单',keys:'销售 开单 sale s',Icon:ShoppingCart,badge:'S'},
        {id:'buy' as const,label:'登记进货入库',keys:'进货 入库 buy b',Icon:PackagePlus,badge:'B'},
        {id:'expense' as const,label:'记一笔费用支出',keys:'支出 费用 expense e',Icon:Wallet,badge:'E'},
        {id:'parties' as const,label:'往来对账中心',keys:'往来 对账 欠款 应收 应付 客户 供应商 parties',Icon:Users,badge:'对账'},
        {id:'import' as const,label:'批量导入历史表格（Excel / CSV）',keys:'导入 excel csv 表格 模板 import i',Icon:FileSpreadsheet,badge:'I'},
        {id:'switch' as const,label:account==='demo'?'切换到「我的账本」':'切换到「演示账本」',keys:'切换 账本 演示 我的 switch',Icon:BookOpen,badge:'账本'},
        ...themeOptions.filter(t=>t.id!==theme).map(t=>({
          id:('theme:'+t.id) as QuickCommand,
          label:`切换皮肤：${t.name}`,
          keys:`皮肤 主题 换肤 ${t.name} ${t.id} theme`,
          Icon:Palette,
          badge:'换肤'
        })),
        {id:'motion' as const,label:motion?'关闭交互特效':'开启交互特效',keys:'动效 特效 motion',Icon:Sparkles,badge:'设置'}
      ].filter(c=>!term||c.label.toLowerCase().includes(term)||c.keys.includes(term))
      for(const c of cmds){
        const Icon=c.Icon
        out.push({key:'cmd-'+c.id,group:'cmd',run:()=>onCommand(c.id),node:<>
          <span className="cmd-icon"><Icon size={15}/></span>
          <span className="cmd-label">{c.label}</span>
          <span className="cmd-tag">{c.badge}</span>
          <ChevronRight size={15}/>
        </>})
      }
    }
    const goods=stocks.filter(s=>(itemLabel(s.item)+catName(book,s.item.cat)).toLowerCase().includes(term)).slice(0,5)
    for(const s of goods){
      out.push({key:'g-'+s.item.id,group:'goods',run:()=>history(s),node:<>
        <Item p={s.item}/><span className={low(s)?'warn':''}>{s.item.tracked?'库存 '+s.qty+s.item.unit:'服务'}</span><ChevronRight size={16}/>
      </>})
    }
    const matches=rows.filter(r=>searchKey(r).includes(term)).reverse().slice(0,8)
    for(const r of matches){
      out.push({key:'r-'+r.id,group:'rows',run:()=>open(r),node:<>
        <Item p={r.item} name={r.title} sub={r.date+' · '+kinds[r.kind]}/><b>{show?money(r.total):'••••'}</b><ChevronRight size={16}/>
      </>})
    }
    return out
  },[book,stocks,rows,term,show,onCommand,account,motion,theme])

  useEffect(()=>{setCursor(0)},[term])
  useEffect(()=>{
    bodyRef.current?.querySelector<HTMLElement>(`[data-ci="${cursor}"]`)?.scrollIntoView({block:'nearest'})
  },[cursor])

  function onKey(e:React.KeyboardEvent<HTMLInputElement>){
    if(e.nativeEvent.isComposing)return
    if(!items.length)return
    if(e.key==='ArrowDown'){e.preventDefault();setCursor(c=>(c+1)%items.length)}
    else if(e.key==='ArrowUp'){e.preventDefault();setCursor(c=>(c-1+items.length)%items.length)}
    else if(e.key==='Enter'){e.preventDefault();items[cursor]?.run()}
  }

  let runningIndex=0
  const renderGroup=(group:'cmd'|'goods'|'rows',title:string)=>{
    const slice=items.filter(i=>i.group===group)
    if(!slice.length)return null
    return <><h3>{title}</h3><div className="results">{slice.map(it=>{
      const idx=runningIndex++
      return <button key={it.key} type="button" data-ci={idx} className={cursor===idx?'active-cmd':''}
        onMouseEnter={()=>setCursor(idx)} onClick={it.run}>{it.node}</button>
    })}</div></>
  }

  return <Modal title="全局搜索与快捷指令" close={close} className="cmd-modal">
    <div className="modal-body" ref={bodyRef}>
      <Query q={q} set={setQ} placeholder="搜索商品、单号、往来方，或输入指令（导入 / 换肤 / 销售）" focus onKeyDown={onKey}/>
      {renderGroup('cmd','快捷操作')}
      {renderGroup('goods','商品和服务')}
      {renderGroup('rows','交易流水')}
      {!items.length&&<Empty>没有匹配的指令、商品或流水</Empty>}
    </div>
    <div className="cmd-foot" aria-hidden="true">
      <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
      <span><kbd>↵</kbd> 执行</span>
      <span><kbd>Esc</kbd> 关闭</span>
    </div>
  </Modal>
}
