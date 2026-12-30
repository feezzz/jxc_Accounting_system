import {calculate,catName,emptyBook,docNo,kinds,localDate,type Book,type PartyStatement,type Row,type Stock} from './ledger.ts'
import {example} from './demo.ts'
import {buildTemplateCsv} from './importer.ts'

export type Account='demo'|'mine'
export const accountNames={demo:'演示账本',mine:'我的账本'}
const prefix='yingji.v1.'

export type BackupMeta={lastBackupAt:number, changesSinceBackup:number}
const metaKey=(account:Account)=>prefix+'meta.'+account

export function loadBackupMeta(account:Account):BackupMeta{
  try{
    const raw=localStorage.getItem(metaKey(account))
    if(!raw)return {lastBackupAt:0,changesSinceBackup:0}
    const parsed=JSON.parse(raw)
    return {
      lastBackupAt:Number(parsed.lastBackupAt)||0,
      changesSinceBackup:Number(parsed.changesSinceBackup)||0
    }
  }catch{return {lastBackupAt:0,changesSinceBackup:0}}
}
export function saveBackupMeta(account:Account,meta:BackupMeta):BackupMeta{
  const next={
    lastBackupAt:Number(meta.lastBackupAt)||0,
    changesSinceBackup:Math.max(0,Number(meta.changesSinceBackup)||0)
  }
  try{localStorage.setItem(metaKey(account),JSON.stringify(next))}catch{}
  return next
}
export function recordBackupChange(account:Account,delta=1):BackupMeta{
  const cur=loadBackupMeta(account)
  return saveBackupMeta(account,{...cur,changesSinceBackup:cur.changesSinceBackup+delta})
}
export function markBackedUp(account:Account):BackupMeta{
  return saveBackupMeta(account,{lastBackupAt:Date.now(),changesSinceBackup:0})
}
export function backupReminder(account:Account,meta:BackupMeta,entryCount:number){
  if(account!=='mine'||entryCount===0)return ''
  if(meta.changesSinceBackup>=15)return `已有 ${meta.changesSinceBackup} 笔变动未备份`
  if(!meta.lastBackupAt&&entryCount>=5)return `已有 ${entryCount} 笔账目尚未备份`
  if(meta.lastBackupAt){
    const days=Math.floor((Date.now()-meta.lastBackupAt)/86400000)
    if(days>=7&&meta.changesSinceBackup>0)return `距上次备份已过 ${days} 天`
  }
  return ''
}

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
export function downloadImportTemplate(){
  download(buildTemplateCsv(),'历史数据导入示例表',true)
}
function formatCsv(lines:(string|number)[][]){
  const quote=(value:string|number)=>{
    let s=String(value)
    if(typeof value==='string'&&/^[\s]*[=+@-]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  return '\uFEFF'+lines.map(l=>l.map(quote).join(',')).join('\r\n')
}
function csv(lines:(string|number)[][],name:string){
  download(formatCsv(lines),name,true)
}
export function formatRowsCsv(book:Book,rows:Row[],feesOnly=false):string{
  if(feesOnly)return formatCsv([['单据编号','日期','时间','来源','分类','项目或型号','费用金额','往来方','备注'],
    ...rows.map(r=>[docNo(r),r.date,r.time,r.kind==='expense'?'独立支出':kinds[r.kind]+'额外开支',
      catName(book,r.cat),r.item?.name||r.title,(r.kind==='expense'?r.total:r.fees)/100,r.party,r.note])])
  return formatCsv([['单据编号','日期','时间','类型','分类','库存管理','项目或型号','配置或规格','颜色或香型','单位','数量','单价','单位成本','交易金额','已售成本','额外开支','利润影响','已结金额','组合单号','往来方','备注'],
    ...rows.map(r=>[docNo(r),r.date,r.time,kinds[r.kind],catName(book,r.cat),r.kind==='expense'?'':r.item?.tracked?'实物':'服务',r.item?.name||r.title,r.item?.spec||'',r.item?.color||'',r.item?.unit||'',r.qty,r.price/100,r.kind==='sale'&&r.item&&!r.item.tracked?r.cost/100:'',r.total/100,r.cogs/100,r.fees/100,r.profit/100,r.paid===undefined?'':r.paid/100,r.batchId||'',r.party,r.note])])
}
export function exportRows(book:Book,rows:Row[],feesOnly=false){
  download(formatRowsCsv(book,rows,feesOnly),feesOnly?'费用支出':'交易流水',true)
}
const partyRoles={customer:'客户',supplier:'供应商',mixed:'双向往来'} as const
export function formatPartiesCsv(list:PartyStatement[]):string{
  return formatCsv([['往来方','角色','交易笔数','销售额','采购额','独立支出','贡献利润','应收欠款','应付欠款','最近交易'],
    ...list.map(p=>[p.party,partyRoles[p.role],p.orderCount,p.sales/100,p.buys/100,p.expenses/100,p.profit/100,p.receivable/100,p.payable/100,p.lastDate])])
}
export function exportParties(list:PartyStatement[]){
  download(formatPartiesCsv(list),'往来对账单',true)
}
export function exportStock(book:Book,stocks:Stock[]){
  csv([['项目分类','商品名称','配置或规格','颜色或香型','单位','当前库存','预警值','平均成本','库存总值','最近售价或参考售价'],
    ...stocks.map(s=>[catName(book,s.item.cat),s.item.name,s.item.spec,s.item.color,s.item.unit,s.item.tracked?s.qty:'服务',s.item.tracked?s.item.warning:'',s.qty?(s.value/s.qty/100).toFixed(2):'',s.value/100,s.lastPrice/100])],'库存明细')
}
