export type Kind = 'buy' | 'sale' | 'expense'
export type Category = {id:string, name:string, color:string}
export type Product = {
  id:string, cat:string, name:string, spec:string, color:string, unit:string,
  tracked:boolean, warning:number, price:number
}
export type Entry = {
  id:string, kind:Kind, date:string, time:string, product:string, cat:string,
  title:string, qty:number, price:number, cost:number, fees:number, party:string, note:string,
  paid?:number, batchId?:string
}
export type Book = {version:1, categories:Category[], products:Product[], entries:Entry[]}
export type Row = Entry & {item?:Product, total:number, cogs:number, profit:number, balance:number, value:number, unpaid:number}
export type Stock = {item:Product, qty:number, value:number, lastPrice:number, lastBuy:number}
export type Ledger = {rows:Row[], stocks:Stock[], byId:Map<string,Stock>}
export type Period = {from:string,to:string}
export type PartyRole = 'customer' | 'supplier' | 'mixed'
export type PartyStatement = {
  party:string, role:PartyRole, orderCount:number,
  sales:number, buys:number, expenses:number, profit:number,
  receivable:number, payable:number, lastDate:string
}
export const kinds = {sale:'销售', buy:'进货', expense:'支出'}
export const colors = ['#3867f7','#11bda8','#ffab45','#8d78f6','#ed7196','#22a6ef','#a2c044','#ed7846']
export const emptyBook = ():Book => ({
  version:1, products:[], entries:[],
  categories:['手机','酒水','电子发票','其他项目'].map((name,i)=>({id:['phone','wine','invoice','other'][i],name,color:colors[i]}))
})

const two = (v:number) => String(v).padStart(2,'0')
export function localDate(d=new Date()){
  return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())
}
export function shift(day:string, delta:number){
  const d = new Date(day+'T12:00:00')
  d.setDate(d.getDate()+delta)
  return localDate(d)
}
export function monthEnd(ym:string):string{
  const [y,m]=ym.split('-').map(Number)
  const last=new Date(Date.UTC(y,m,0)).getUTCDate()
  return `${y}-${two(m)}-${two(last)}`
}
export function monthRange(from:string,to:string):string[]{
  if(from>to)return []
  let [y,m]=from.slice(0,7).split('-').map(Number)
  const [ey,em]=to.slice(0,7).split('-').map(Number)
  const out:string[]=[]
  while(y<ey||(y===ey&&m<=em)){
    out.push(`${y}-${two(m)}`)
    m++
    if(m>12){m=1;y++}
  }
  return out
}
export const dayCount = (p:Period) => Math.round((Date.parse(p.to)-Date.parse(p.from))/86400000)+1
export const inside = (date:string,p:Period) => date>=p.from && date<=p.to
export const nowTime = () => new Date().toTimeString().slice(0,5)
export const uid = () => crypto.randomUUID()
export const fmt = (c:number, fixed=false) => (c/100).toLocaleString('en-US',{minimumFractionDigits:fixed?2:0, maximumFractionDigits:2})
export const money = (c:number, fixed=false) => (c<0?'−':'')+'¥'+fmt(Math.abs(c),fixed)
export const details = (p:Product) => [p.spec,p.color].filter(Boolean).join(' · ')
export const itemLabel = (p:Product) => [p.name,details(p)].filter(Boolean).join(' / ')
export const catName = (book:Book,id:string) => book.categories.find(c=>c.id===id)?.name || '公共费用'
export const low = (s:Stock) => s.item.tracked && s.qty<=s.item.warning
export const docNo = (r:Entry) => ({sale:'XS',buy:'JH',expense:'FY'}[r.kind])+r.date.replaceAll('-','').slice(2)+'-'+r.id.slice(-6).toUpperCase()
export const searchKey = (r:Row) => [r.item && itemLabel(r.item),r.title,r.party,r.note,docNo(r),r.batchId?'ZH-'+r.batchId.slice(0,6).toUpperCase():'',r.batchId||''].join(' ').toLowerCase()
export const failure = (e:unknown) => e instanceof Error ? e.message : '操作失败，请检查输入'
export function cents(s:string){
  if(!/^\d+(\.\d{1,2})?$/.test(s.trim())) throw Error('金额应为非负数，最多保留两位小数')
  const n = Math.round(Number(s)*100)
  if(!validAmount(n)) throw Error('金额超出范围')
  return n
}
const validAmount = (v:number)=> Number.isSafeInteger(v) && v>=0 && v<=999999999999
export function allocatedCost(value:number,sold:number,stock:number){
  if(!validQty(sold)||sold>stock||!stock)return 0
  return Number((BigInt(value)*BigInt(sold)+BigInt(Math.floor(stock/2)))/BigInt(stock))
}
const validQty = (v:number)=> Number.isInteger(v) && v>0 && v<=999999
const checkText = (x:unknown)=> typeof x==='string' && x.length<=500
const checkId = (x:string)=> checkText(x) && /^[a-zA-Z0-9_-]{1,80}$/.test(x)
function validDay(day:string){
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && localDate(new Date(day+'T12:00:00'))===day
}

// 按业务日期重算。同日保持录入顺序，补录及改单也要检查后续的可售数量。
export function calculate(book:Book, today=localDate()):Ledger {
  if(book?.version!==1 || !Array.isArray(book.products) || !Array.isArray(book.categories) || !Array.isArray(book.entries)) throw Error('不支持的账本格式')
  const cats=new Set<string>(), names=new Set<string>()
  for(const c of book.categories){
    if(!checkId(c.id)||cats.has(c.id)||!checkText(c.name)||!c.name.trim()||names.has(c.name.trim())||!/^#[0-9a-f]{6}$/i.test(c.color)) throw Error('分类信息不完整或重复')
    cats.add(c.id)
    names.add(c.name.trim())
  }
  if(!['phone','wine','invoice','other'].every(c=>cats.has(c))) throw Error('缺少默认项目分类')
  const byId=new Map<string,Stock>()
  const products=new Set<string>()
  for(const item of book.products){
    const p=item
    if(!checkId(p.id)||byId.has(p.id)||!cats.has(p.cat)||![p.name,p.spec,p.color,p.unit].every(checkText)||!p.name.trim()||!p.unit.trim()||typeof p.tracked!=='boolean'||!validAmount(p.price)||!(p.warning===0||validQty(p.warning))) throw Error('请检查商品名称、单位、预警值和参考售价')
    const key=JSON.stringify([p.cat,p.name,p.spec,p.color].map(s=>s.toLowerCase().trim()))
    if(products.has(key)) throw Error('该型号和规格已存在，请选择已有商品')
    products.add(key)
    byId.set(p.id,{item,qty:0,value:0,lastPrice:p.price,lastBuy:0})
  }
  let value=0, turnover=0
  const ids=new Set<string>()
  const rows:Row[] = [...book.entries].sort((a,b)=>a.date.localeCompare(b.date)).map(e=>{
    if(!checkId(e.id)||ids.has(e.id)||!validDay(e.date)||e.date>today||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)||![e.title,e.note,e.party,e.cat,e.product].every(checkText)) throw Error('单据编号、日期或内容无效')
    if(e.batchId!==undefined && !checkId(e.batchId)) throw Error('组合单号无效')
    ids.add(e.id)
    if(!validQty(e.qty)||![e.price,e.fees,e.cost].every(validAmount)) throw Error('数量必须为正整数，请检查价格和费用')
    const s=byId.get(e.product)
    const total=e.qty*e.price
    if(e.paid!==undefined&&(!validAmount(e.paid)||e.paid>total)) throw Error('已结金额不能大于单据金额')
    let cogs=0
    if(e.kind==='expense'){
      if(e.product||!e.title.trim()||e.qty!==1||!total||e.fees||e.cost||(e.cat&&!cats.has(e.cat))) throw Error('请填写支出项目和大于零的金额')
    } else if(s && s.item.cat===e.cat && (e.kind==='sale'||e.kind==='buy')){
      if(e.kind==='buy'){
        if(!s.item.tracked) throw Error('服务项目无需入库')
        s.qty+=e.qty
        s.value+=total
        value+=total
        if(e.price>0) s.lastBuy=e.price
      }else{
        if(s.item.tracked){
          if(s.qty<e.qty) throw Error(itemLabel(s.item)+' 在 '+e.date+' 仅有 '+s.qty+s.item.unit+' 可售，请检查进货或后续销售记录')
          // 移动加权平均成本，按分四舍五入，售罄时带走全部尾差。
          cogs=allocatedCost(s.value,e.qty,s.qty)
          s.qty-=e.qty
          s.value-=cogs
          value-=cogs
        }else cogs=e.cost*e.qty
        if(e.price>0) s.lastPrice=e.price
      }
    }else throw Error('单据和商品分类不匹配')
    turnover+=total+e.fees+cogs
    if(!Number.isSafeInteger(turnover)) throw Error('账本金额超出精确计算范围')
    const profit=e.kind==='sale'?total-cogs-e.fees:e.kind==='expense'?-total:e.fees?-e.fees:0
    const unpaid=e.paid===undefined?0:Math.max(0,total-e.paid)
    return {...e,item:s?.item,total,cogs,profit,balance:s?.qty??0,value,unpaid}
  })
  return {rows,stocks:[...byId.values()],byId}
}

export function summary(rows:Row[]){
  let sales=0, costs=0, fees=0, buys=0, count=0, profit=0
  for(const r of rows){
    if(r.kind==='sale'){ sales+=r.total;count++ }
    if(r.kind==='buy') buys+=r.total
    costs+=r.cogs
    fees+=r.fees+(r.kind==='expense'?r.total:0)
    profit+=r.profit
  }
  return {sales,costs,fees,buys,count,profit}
}

export function unpaidSummary(rows:Row[]){
  let receivable=0, payable=0, count=0
  for(const r of rows){
    if(r.unpaid<=0)continue
    count++
    if(r.kind==='sale') receivable+=r.unpaid
    else payable+=r.unpaid
  }
  return {receivable,payable,count}
}

export function partyStatements(rows:Row[]):PartyStatement[]{
  const map=new Map<string,PartyStatement>()
  for(const r of rows){
    const party=r.party.trim()
    if(!party)continue
    let cur=map.get(party)
    if(!cur){
      cur={party,role:'supplier',orderCount:0,sales:0,buys:0,expenses:0,profit:0,receivable:0,payable:0,lastDate:r.date}
      map.set(party,cur)
    }
    cur.orderCount++
    if(r.kind==='sale'){
      cur.sales+=r.total
      cur.receivable+=r.unpaid
    }else if(r.kind==='buy'){
      cur.buys+=r.total
      cur.payable+=r.unpaid
    }else{
      cur.expenses+=r.total
      cur.payable+=r.unpaid
    }
    cur.profit+=r.profit
    if(r.date>cur.lastDate) cur.lastDate=r.date
  }
  const list=[...map.values()]
  for(const s of list){
    const outflow=s.buys+s.expenses
    s.role=s.sales>0&&outflow>0?'mixed':s.sales>0?'customer':'supplier'
  }
  return list.sort((a,b)=>{
    const unpaidDiff=(b.receivable+b.payable)-(a.receivable+a.payable)
    if(unpaidDiff!==0)return unpaidDiff
    const turnDiff=(b.sales+b.buys+b.expenses)-(a.sales+a.buys+a.expenses)
    if(turnDiff!==0)return turnDiff
    return a.party.localeCompare(b.party)
  })
}

export function replaceEntry(book:Book,entry:Entry,item?:Product):Book{
  const exists=book.entries.some(r=>r.id===entry.id)
  return {...book, products:item?[...book.products,item]:book.products,
    entries:exists?book.entries.map(r=>r.id===entry.id?entry:r):[...book.entries,entry]}
}

export function appendBatchEntries(book:Book, entries:Entry[], newProducts:Product[]=[]):Book{
  return {
    ...book,
    products:newProducts.length?[...book.products,...newProducts]:book.products,
    entries:[...book.entries,...entries]
  }
}

export function batchRows(rows:Row[], row:Row):Row[]{
  if(!row.batchId)return [row]
  const group=rows.filter(r=>r.batchId===row.batchId)
  return group.length?group:[row]
}

export function batchSummary(group:Row[]){
  let total=0, cogs=0, fees=0, profit=0, paid=0, unpaid=0, qty=0
  for(const r of group){
    total+=r.total
    cogs+=r.cogs
    fees+=r.fees
    profit+=r.profit
    paid+=r.paid===undefined?r.total:r.paid
    unpaid+=r.unpaid
    qty+=r.qty
  }
  return {total,cogs,fees,profit,paid,unpaid,qty,count:group.length}
}

export function allocateBatchPaid(totals:number[], paidCents:number):(number|undefined)[]{
  let grand=0
  for(const t of totals){
    if(!validAmount(t)) throw Error('单据金额无效')
    grand+=t
    if(!Number.isSafeInteger(grand)) throw Error('单据总额超出范围')
  }
  if(!Number.isSafeInteger(paidCents)||paidCents<0) throw Error('已结金额必须为非负整数')
  if(paidCents>grand) throw Error('已结金额不能大于单据总额')
  if(paidCents===grand) return totals.map(()=>undefined)
  let rem=paidCents
  return totals.map(t=>{
    if(rem>=t){
      rem-=t
      return undefined
    }
    const take=rem
    rem=0
    return take
  })
}

export function batchDocNo(group:Row[]):string{
  const first=group[0]
  if(!first)return ''
  if(group.length>1 && first.batchId) return 'ZH-'+first.batchId.slice(0,6).toUpperCase()
  return docNo(first)
}

const receiptTitles:Record<Kind,string>={sale:'销售清单',buy:'进货单',expense:'支出凭单'}
const partyLabels:Record<Kind,string>={sale:'客户',buy:'供应商',expense:'收款方'}

export function formatReceiptText(book:Book, group:Row[]):string{
  const first=group[0]
  if(!first)return ''
  const kind=first.kind
  const sum=batchSummary(group)
  const party=group.map(r=>r.party.trim()).find(Boolean)||''
  const notes=[...new Set(group.map(r=>r.note.trim()).filter(Boolean))]
  const lines=[
    `【盈记进销存 · ${receiptTitles[kind]}】`,
    `单号：${batchDocNo(group)}`,
    `日期：${first.date} ${first.time}`,
    ...(party?[`${partyLabels[kind]}：${party}`]:[]),
    '----------------',
    ...group.map((r,i)=>{
      if(r.kind==='expense'){
        return `${i+1}. ${r.title}（${catName(book,r.cat)}） = ${money(r.total,true)}`
      }
      const name=r.item?itemLabel(r.item):r.title
      const unit=r.item?.unit||''
      return `${i+1}. ${name} × ${r.qty}${unit} @ ${money(r.price,true)} = ${money(r.total,true)}`
    }),
    '----------------',
    `单据总额：${money(sum.total,true)}${group.length>1?`（共 ${sum.count} 项）`:''}`,
    ...(sum.fees>0?[`额外开支：${money(sum.fees,true)}`]:[]),
    sum.unpaid<=0
      ? '结算状态：已结清'
      : `结算状态：已结 ${money(sum.paid,true)} / ${kind==='sale'?'待收':'待付'} ${money(sum.unpaid,true)}`,
    ...(notes.length?[`备注：${notes.join('；')}`]:[])
  ]
  return lines.join('\n')
}

export type StockAdjustment = {
  book:Book, entry:Entry, row:Row, delta:number, unitCost:number, profitImpact:number
}

export function buildStockAdjustment(
  book:Book, productId:string, actualQty:number, date:string,
  note='', time=nowTime(), today=localDate()
):StockAdjustment{
  const fullLedger=calculate(book,today)
  const fullStock=fullLedger.byId.get(productId)
  if(!fullStock) throw Error('商品不存在')
  const item=fullStock.item
  if(!item.tracked) throw Error('服务项目不跟踪库存，无需盘点校准')
  if(!Number.isInteger(actualQty)||actualQty<0||actualQty>999999) throw Error('实盘数量必须为 0 至 999999 的整数')
  if(!validDay(date)||date>today) throw Error('盘点日期无效，不能晚于今天')
  const stockAtDate=date<today
    ? calculate({...book,entries:book.entries.filter(e=>e.date<=date)},today).byId.get(productId)
    : fullStock
  const currentQty=stockAtDate?.qty??0
  const currentValue=stockAtDate?.value??0
  const fallbackCost=fullStock.lastBuy||item.price||0
  const delta=actualQty-currentQty
  if(delta===0) throw Error('实盘数量与账面库存一致，无需校准')
  const cleanNote=note.trim()
  const entry:Entry=delta>0
    ? {
        id:uid(), kind:'buy', date, time, cat:item.cat, product:item.id, title:'',
        qty:delta, price:currentQty>0?Math.round(currentValue/currentQty):fallbackCost,
        fees:0, cost:0, party:'库存盘点',
        note:(cleanNote?`[盘点盘盈] ${cleanNote}`:'[盘点盘盈] 实盘校准入库').slice(0,250)
      }
    : {
        id:uid(), kind:'sale', date, time, cat:item.cat, product:item.id, title:'',
        qty:-delta, price:0, fees:0, cost:0, party:'库存盘点',
        note:(cleanNote?`[盘点损耗] ${cleanNote}`:'[盘点损耗] 实盘损耗出库').slice(0,250)
      }
  const nextBook:Book={...book,entries:[...book.entries,entry]}
  const nextLedger=calculate(nextBook,today)
  const row=nextLedger.rows.find(r=>r.id===entry.id)!
  return {
    book:nextBook,
    entry,
    row,
    delta,
    unitCost:delta>0?entry.price:Math.round(row.cogs/row.qty),
    profitImpact:row.profit
  }
}

