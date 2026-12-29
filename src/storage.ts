import {calculate,catName,emptyBook,docNo,kinds,localDate,type Book,type Row,type Stock} from './ledger'
import {example} from './demo'

export type Account='demo'|'mine'
export const accountNames={demo:'演示账本',mine:'我的账本'}
const prefix='yingji.v1.'
export function load(account?:Account){
  try{
    account=account??(localStorage.getItem(prefix+'active')==='mine'?'mine':'demo')
    const key=prefix+account
    const source=localStorage.getItem(key)
    const book:Book=source?JSON.parse(source):account==='demo'?example():emptyBook()
    calculate(book)
    const raw=source||JSON.stringify(book)
    if(!source)localStorage.setItem(key,raw)
    localStorage.setItem(prefix+'active',account)
    return {book,raw,account,blocked:false}
  }catch{
    return {book:emptyBook(),account:account??'demo',raw:'',blocked:true}
  }
}
export function persist(account:Account,raw:string,book:Book){
  calculate(book)
  const key=prefix+account
  if(localStorage.getItem(key)!==raw)throw Error('账本已在其他窗口更新，请刷新页面后重新操作')
  const next=JSON.stringify(book)
  try{localStorage.setItem(key,next)}
  catch{throw Error('本地保存失败，请先导出备份并检查浏览器存储空间')}
  return {book,raw:next,account,blocked:false}
}

export function download(content:string,name:string,csv=false){
  const url=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='盈记-'+name+'-'+localDate()+(csv?'.csv':'.json')
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function csv(lines:(string|number)[][],name:string){
  const quote=(value:string|number)=>{
    let s=String(value)
    if(typeof value==='string'&&/^[\s]*[=+@-]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  download('\uFEFF'+lines.map(l=>l.map(quote).join(',')).join('\r\n'),name,true)
}
export function exportRows(book:Book,rows:Row[],feesOnly=false){
  if(feesOnly)return csv([['单据编号','日期','时间','来源','分类','项目或型号','费用金额','往来方','备注'],
    ...rows.map(r=>[docNo(r),r.date,r.time,r.kind==='expense'?'独立支出':kinds[r.kind]+'额外开支',
      catName(book,r.cat),r.item?.name||r.title,(r.kind==='expense'?r.total:r.fees)/100,r.party,r.note])],'费用支出')
  csv([['单据编号','日期','时间','类型','分类','项目或型号','配置或规格','颜色或香型','单位','数量','单价','交易金额','已售成本','额外开支','利润影响','往来方','备注'],
    ...rows.map(r=>[docNo(r),r.date,r.time,kinds[r.kind],catName(book,r.cat),r.item?.name||r.title,r.item?.spec||'',r.item?.color||'',r.item?.unit||'',r.qty,r.price/100,r.total/100,r.cogs/100,r.fees/100,r.profit/100,r.party,r.note])],'交易流水')
}
export function exportStock(book:Book,stocks:Stock[]){
  csv([['项目分类','商品名称','配置或规格','颜色或香型','单位','当前库存','预警值','平均成本','库存总值','最近售价或参考售价'],
    ...stocks.map(s=>[catName(book,s.item.cat),s.item.name,s.item.spec,s.item.color,s.item.unit,s.item.tracked?s.qty:'服务',s.item.tracked?s.item.warning:'',s.qty?(s.value/s.qty/100).toFixed(2):'',s.value/100,s.lastPrice/100])],'库存明细')
}

