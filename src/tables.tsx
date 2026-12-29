import {useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight,ArrowRight,Download,Search,Plus,SquarePen,TriangleAlert,ArrowLeftRight} from 'lucide-react'
import {type Book,type Stock,type Row,type Kind,type Period,summary,money,kinds,searchKey,low,itemLabel,catName} from './ledger'
import {Item,CategoryText,Picker,Empty,Modal} from './ui'
import {exportRows,exportStock} from './storage'

function Pager({count,offset,change}:{count:number,offset:number,change:(o:number)=>void}){
  return <div className="pager">共 {count} 条 <button className="icon-btn" aria-label="上一页" disabled={!offset} onClick={()=>change(offset-10)}><ChevronLeft size={16}/></button>
    {Math.floor(offset/10)+1} / {Math.max(1,Math.ceil(count/10))}
    <button className="icon-btn" aria-label="下一页" disabled={offset+10>=count} onClick={()=>change(offset+10)}><ChevronRight size={16}/></button></div>
}
function Query({q,set,placeholder,focus=false}:{q:string,set:(v:string)=>void,placeholder:string,focus?:boolean}){
  return <div className="input-search"><Search size={16}/><input data-focus={focus||undefined} type="search" placeholder={placeholder} value={q} onChange={e=>set(e.target.value)}/></div>
}
export function Stats({rows,show=true}:{rows:Row[],show?:boolean}){
  const totals=summary(rows)
  return <div className="card stats">{[['销售总额',totals.sales],['已售成本',totals.costs],['费用支出',totals.fees],['净利润',totals.profit]].map(([k,v])=>
    <div key={k}>{k}<b>{show?money(+v,true):'••••'}</b></div>)}</div>
}
export function ProfitDialog({rows,close,period,book}:{rows:Row[],close:()=>void,period:Period,book:Book}){
  const t=summary(rows)
  return <Modal title="利润明细" close={close} small>
    <div className="modal-body">
      <div className="muted">{period.from} 至 {period.to}</div>
      <dl className="detail">
        <div><dt>销售总额</dt><dd>{money(t.sales,true)}</dd></div>
        <div><dt>减去已售成本</dt><dd>{money(t.costs,true)}</dd></div>
        <div><dt>减去费用支出</dt><dd>{money(t.fees,true)}</dd></div>
      </dl>
      <div className="preview">净利润<b className={t.profit<0?'negative':'good'}>{money(t.profit,true)}</b></div>
      <h3>各项目利润</h3>
      <dl className="detail">{[...book.categories,{id:'',name:'公共费用'}].map(c=>{
        const profit=summary(rows.filter(r=>r.cat===c.id)).profit
        return <div key={c.id}><dt>{c.name}</dt><dd>{money(profit,true)}</dd></div>
      })}</dl>
      <div className="muted">商品售出时按移动加权平均价计入成本。服务按实际填写的成本计算。额外开支和独立费用均在发生时扣除。</div>
    </div>
  </Modal>
}
type TableProps={book:Book,rows:Row[],open:(r:Row)=>void,show:boolean,kind?:Kind,recent?:boolean,more?:()=>void,cat?:string,focusItem?:string,changeCat?:(id:string)=>void}
export function Transactions({book,rows,open,show,kind,recent=false,more,cat,focusItem,changeCat}:TableProps){
  const [q,setQ]=useState('')
  const [filter,setFilter]=useState('')
  const [page,setPage]=useState(0)
  const hasFee=kind==='expense'
  const sales=kind==='sale'
  const list=rows.filter(r=>(kind?hasFee?r.kind==='expense'||r.fees>0:r.kind===kind:!filter||r.kind===filter)&&(!cat||r.cat===cat)&&(!focusItem||r.product===focusItem)
    &&(!q||searchKey(r).includes(q.trim().toLowerCase()))).reverse()
  const amount=list.reduce((s,r)=>s+(hasFee&&r.kind!=='expense'?r.fees:r.total),0)
  const offset=page>=list.length?0:page
  const options=[{id:'',name:'全部类型'},{id:'sale',name:'销售'},{id:'buy',name:'进货'},{id:'expense',name:'支出'}]
  const total=summary(list)
  return <>
    {!recent&&!kind&&<Stats rows={list} show={show}/>}
    {!recent&&kind&&<div className="card summary-bar">{kinds[kind]}记录 <b>{list.length} 笔</b><span/>{kinds[kind]}合计 <b>{show?money(amount,true):'••••'}</b>
      {kind==='sale'&&<><span/>单据利润 <b className={total.profit<0?'negative':'good'}>{show?money(total.profit,true):'••••'}</b></>}
      {hasFee&&<small>含进货和销售单中的额外开支</small>}
    </div>}
    <section className="card transactions">
      {recent?<div className="card-head"><h2><ArrowLeftRight size={18}/>最近流水</h2>
        <div className="recent-filter">{options.map(o=><button key={o.id} aria-pressed={filter===o.id} onClick={()=>setFilter(o.id)}>{o.id?o.name:'全部'}</button>)}</div>
        <button className="link" onClick={more}>查看全部 <ArrowRight size={16}/></button></div>:
        <div className="filters">
          <Query q={q} set={v=>{setQ(v);setPage(0)}} placeholder="搜索商品、单号、往来方"/>
          {changeCat&&<Picker label="筛选项目" value={cat||''} options={[{id:'',name:'全部分类'},...book.categories]} onChange={c=>{changeCat(c);setPage(0)}}/>}
          {!kind&&<Picker label="筛选类型" value={filter} onChange={k=>{setFilter(k);setPage(0)}} options={options}/>}
          <button className="btn push" onClick={()=>exportRows(book,list,hasFee)} disabled={!list.length}><Download size={16}/>导出流水</button>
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
            return <tr key={r.id} onClick={()=>open(r)}>
              <td><Item p={r.item} name={r.title} sub={costOnly?'额外开支':r.kind==='expense'?r.note||r.party:undefined}/></td>
              {!sales&&<td><span className={'badge '+r.kind}>{kinds[r.kind]}</span></td>}
              <td className="desktop"><CategoryText c={book.categories.find(c=>c.id===r.cat)}/></td>
              <td className="desktop">{r.kind==='expense'?'—':r.qty+' '+r.item?.unit}</td>
              {sales&&<td className="num desktop">{show?money(r.price,true):'••••'}</td>}
              <td className="num bold">{show?money(costOnly?r.fees:r.total,true):'••••'}</td>
              {sales&&<><td className="num desktop">{show?money(r.cogs,true):'••••'}</td><td className="num desktop">{show?money(r.fees,true):'••••'}</td></>}
              <td className={'num bold '+(sales?'':'desktop ')+(profit<0?'negative':profit?'good':'muted')}>{!show?'••••':r.kind==='buy'&&!profit?'—':(profit>0?'+':'')+money(profit,true)}</td>
              <td className="time desktop">{r.date.slice(recent?5:0)} &nbsp;{r.time}</td>
              <td><button className="icon-btn" aria-label={'查看'+(r.item?.name||r.title)+'详情'}><ChevronRight size={17}/></button></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {!list.length&&<Empty>暂无符合条件的流水</Empty>}
      {!recent&&<Pager count={list.length} offset={offset} change={setPage}/>}
    </section>
  </>
}

export function Inventory({book,stocks,cat,changeCat,edit,buy,sell,initial,history,add,show}:{book:Book,stocks:Stock[],cat:string,changeCat?:(v:string)=>void,edit:(s:Stock)=>void,buy:(s:Stock)=>void,sell:(s:Stock)=>void,initial?:string,history:(s:Stock)=>void,add?:()=>void,show:boolean}){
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
      {add?<button className="btn push" onClick={add}><Plus size={16}/>新增商品</button>:<button className="btn push" onClick={()=>exportStock(book,list)} disabled={!list.length}><Download size={16}/>导出库存</button>}
    </div>
    <div className="scroll"><table><thead><tr><th>商品 / 服务</th><th>项目分类</th><th>现有库存</th><th className="num">平均成本</th><th className="num">库存总值</th><th className="num">最近 / 参考售价</th><th>操作</th></tr></thead>
      <tbody>{list.slice(offset,offset+10).map(s=>{
        const p=s.item
        return <tr key={p.id}>
          <td><button className="row-item" onClick={()=>history(s)} title="查看相关流水"><Item p={p}/></button></td>
          <td><CategoryText c={book.categories.find(c=>c.id===p.cat)}/></td>
          <td className={low(s)?'warn':''}>{p.tracked?s.qty+' '+p.unit:'服务'} {low(s)&&<span title={'预警值 '+p.warning+p.unit}><TriangleAlert size={15}/></span>}</td>
          <td className="num">{s.qty?show?money(s.value/s.qty,true):'••••':'—'}</td>
          <td className="num bold">{p.tracked?show?money(s.value,true):'••••':'—'}</td>
          <td className="num">{s.lastPrice?show?money(s.lastPrice,true):'••••':'—'}</td>
          <td><div className="row-actions">{p.tracked&&<button className="link" onClick={()=>buy(s)}>进货</button>}
            <button className="link" disabled={p.tracked&&!s.qty} onClick={()=>sell(s)}>销售</button>
            <button className="icon-btn" aria-label={'编辑'+p.name} onClick={()=>edit(s)}><SquarePen size={16}/></button>
          </div></td>
        </tr>
      })}</tbody></table></div>
    {!list.length&&<Empty>暂无符合条件的商品</Empty>}
    <Pager count={list.length} offset={offset} change={setPage}/>
  </section>
}

export function SearchDialog({book,stocks,rows,close,open,history,show}:{book:Book,stocks:Stock[],rows:Row[],close:()=>void,open:(r:Row)=>void,history:(s:Stock)=>void,show:boolean}){
  const [q,setQ]=useState('')
  const term=q.toLowerCase().trim()
  const goods=stocks.filter(s=>(itemLabel(s.item)+catName(book,s.item.cat)).toLowerCase().includes(term))
  const matches=rows.filter(r=>searchKey(r).includes(term)).reverse()
  const group=(title:string,content:ReactNode)=><><h3>{title}</h3><div className="results">{content}</div></>
  return <Modal title="全局搜索" close={close}>
    <div className="modal-body">
      <Query q={q} set={setQ} placeholder="搜索商品、型号、客户、单号或备注" focus/>
      {!!goods.length&&group('商品和服务',goods.slice(0,5).map(s=><button key={s.item.id} onClick={()=>history(s)}><Item p={s.item}/>{s.item.tracked?'库存 '+s.qty+s.item.unit:'服务'}<ChevronRight size={16}/></button>))}
      {!!matches.length&&group('交易流水',matches.slice(0,8).map(r=><button key={r.id} onClick={()=>open(r)}>
        <Item p={r.item} name={r.title} sub={r.date+' · '+kinds[r.kind]}/>{show?money(r.total):'••••'}<ChevronRight size={16}/></button>))}
      {!matches.length&&!goods.length&&<Empty>没有匹配的商品或流水</Empty>}
    </div>
  </Modal>
}

