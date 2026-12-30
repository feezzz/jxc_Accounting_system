import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {Check, Trash2, Pencil, PackageOpen, ShoppingCart, Wallet, Minus, Plus, Copy, CopyPlus, Printer, X, Layers} from 'lucide-react'
import {type Book,type Entry,type Kind,type Product,type Category,type Row,type Stock,catName,localDate,nowTime,uid,cents,money,docNo,failure,itemLabel,calculate,replaceEntry,appendBatchEntries,allocateBatchPaid,batchRows,batchSummary,batchDocNo,formatReceiptText,buildStockAdjustment,kinds,colors,allocatedCost} from './ledger'
import {Modal,Picker,Item,accent,Segmented,useModalClose} from './ui'
import type {BurstEvent} from './themes'

export type CommitOptions={undoBook?:Book, burst?:Omit<BurstEvent,'id'>, showAll?:boolean, isRestore?:boolean}
export type Commit=(book:Book,message:string,options?:CommitOptions)=>void
type Props={book:Book,commit:Commit,close:()=>void}
export const actions={buy:'进货入库',sale:'销售开单',expense:'新增支出'}
export const kindIcons={buy:PackageOpen,sale:ShoppingCart,expense:Wallet}
function Field({label,wide=false,children}:{label:string,wide?:boolean,children:ReactNode}){
  return <label className={wide?'field wide':'field'}><span>{label}</span>{children}</label>
}
function TextField({label,value,set,placeholder='',wide=false,max=60,list}:{label:string,value:string,set:(s:string)=>void,placeholder?:string,wide?:boolean,max?:number,list?:string}){
  return <Field label={label} wide={wide}><input value={value} maxLength={max} list={list} onChange={e=>set(e.target.value)} placeholder={placeholder}/></Field>
}
function MoneyField({label,value,set,wide=false}:{label:string,value:string,set:(v:string)=>void,wide?:boolean}){
  return <Field label={label} wide={wide}><div className="money-field"><span>¥</span><input inputMode="decimal" value={value} placeholder="0.00" onFocus={e=>e.target.select()} onChange={e=>set(e.target.value)}/></div></Field>
}
function Footer({close,text,disabled=false,children}:{close:()=>void,text:string,disabled?:boolean,children?:ReactNode}){
  const dismiss=useModalClose(close)
  return <div className="modal-foot">{children}<div className="spacer"/><button type="button" className="btn" onClick={dismiss}>取消</button><button className="btn primary" type="submit" disabled={disabled}>{text}</button></div>
}
export function ErrorText({error}:{error:string}){
  return error?<div role="alert" className="error-text">{error}</div>:null
}
const units:Record<string,string>={phone:'台',wine:'瓶',invoice:'笔'}
function blank(cat:string,tracked=cat!=='invoice'):Product{
  return {id:uid(),cat,tracked,name:'',color:'',spec:'',unit:units[cat]||(tracked?'件':'笔'),warning:3,price:0}
}
function tidy(p:Product):Product{
  return {...p,name:p.name.trim(),color:p.color.trim(),spec:p.spec.trim(),unit:p.unit.trim()}
}
function ProductFields({p,change,inline=false,refPrice='',setRefPrice}:{p:Product,change:(p:Product)=>void,inline?:boolean,refPrice?:string,setRefPrice?:(v:string)=>void}){
  const phone=p.cat==='phone',wine=p.cat==='wine'
  return <>
    <TextField label={phone?'手机型号':p.tracked?'商品名称':'项目名称'} value={p.name} set={name=>change({...p,name})}
      placeholder={phone?'如 iPhone 16 Pro':wine?'如 飞天茅台':'输入名称'}/>
    <TextField label="计量单位" value={p.unit} set={unit=>change({...p,unit})} placeholder="如 件、台、瓶" max={6}/>
    <TextField label={phone?'配置':'规格 / 说明'} value={p.spec} set={spec=>change({...p,spec})}
      placeholder={phone?'如 256GB':wine?'如 53° · 500ml':'选填'} wide={!p.tracked&&!phone&&!wine}/>
    {(p.tracked||phone||wine)&&<TextField label={wine?'香型 / 年份':'颜色'} value={p.color} set={color=>change({...p,color})} placeholder="选填"/>}
    {p.tracked&&<Field label="库存预警值"><input type="number" min="0" max="999999" required value={Number.isNaN(p.warning)?'':p.warning} onChange={e=>change({...p,warning:e.target.valueAsNumber})}/></Field>}
    {inline&&p.tracked&&setRefPrice&&<MoneyField label="参考售价（元）" value={refPrice} set={setRefPrice}/>}
  </>
}

type EntryOptions={kind:Kind,existing?:Entry,prefill?:Entry,cat?:string,product?:string}
type ExtraLine={key:string,cat:string,pid:string,qty:string,price:string,cost:string}
const moneyRe=/^\d+(\.\d{1,2})?$/

export function EntryForm({book,commit,close,initial}:{initial:EntryOptions}&Props){
  const old=initial.existing
  const seed=old||initial.prefill
  const [kind,setKind]=useState(initial.kind)
  const buy=kind==='buy', sale=kind==='sale', expense=kind==='expense'
  const [id]=useState(()=>old?.id||uid())
  const [date,setDate]=useState(old?.date||localDate())
  const [cat,setCat]=useState(seed?.cat??initial.cat??(expense?'':'phone'))
  const options=(k:Kind,c:string)=>book.products.filter(p=>p.cat===c&&(k!=='buy'||p.tracked))
  const products=options(kind,cat)
  const initialItem=initial.product||seed?.product||products[0]?.id||''
  const [pid,setPid]=useState(initialItem)
  const [fresh,setFresh]=useState(()=>blank(cat,buy))
  const [refPrice,setRefPrice]=useState('')
  const creating=!expense&&!pid
  const product=creating?fresh:products.find(p=>p.id===pid)
  const [qty,setQty]=useState(String(seed?.qty??1))
  const [fees,setFees]=useState(seed?.fees?String(seed.fees/100):'')
  const [title,setTitle]=useState(seed?.title||'')
  const [party,setParty]=useState(seed?.party||'')
  const [note,setNote]=useState(seed?.note||'')
  const initialCredit=!!(old&&old.paid!==undefined&&old.paid<old.qty*old.price)
  const [settled,setSettled]=useState<'settled'|'credit'>(initialCredit?'credit':'settled')
  const [paidText,setPaidText]=useState(initialCredit?String(old!.paid!/100):'0')
  const [extraLines,setExtraLines]=useState<ExtraLine[]>([])
  const [error,setError]=useState('')
  const [ledger]=useState(()=>calculate(book))
  const defaultPrice=(k:Kind,key:string)=>{
    const stock=ledger.byId.get(key)
    const price=stock&&(k==='buy'?stock.lastBuy:stock.lastPrice)
    return price?String(price/100):''
  }
  const defaultCost=(key:string)=>ledger.rows.findLast(r=>r.kind==='sale'&&r.product===key)?.cost||0
  const [price,setPrice]=useState(seed?String(seed.price/100):defaultPrice(kind,pid))
  const [cost,setCost]=useState(()=>String((seed?.cost??defaultCost(pid))/100))

  const allowMulti=!old&&!expense
  const multiMode=allowMulti&&extraLines.length>0
  const eligibleAll=useMemo(()=>book.products.filter(p=>!buy||p.tracked),[book.products,buy])

  // Historical party suggestions (most recent first, matching kind prioritized)
  const recentParties=useMemo(()=>{
    const seen=new Set<string>()
    const out:string[]=[]
    for(let i=book.entries.length-1;i>=0;i--){
      const e=book.entries[i]
      if(e.kind===kind&&e.party&&!seen.has(e.party)){seen.add(e.party);out.push(e.party)}
    }
    for(let i=book.entries.length-1;i>=0;i--){
      const e=book.entries[i]
      if(e.party&&!seen.has(e.party)){seen.add(e.party);out.push(e.party)}
    }
    return out.slice(0,12)
  },[book.entries,kind])

  function choose(k:Kind,c:string,key?:string){
    const chosen=key??options(k,c)[0]?.id??''
    setCat(c);setPid(chosen);setKind(k);setFresh(blank(c,k==='buy'));setRefPrice('')
    setPrice(k==='expense'?'':defaultPrice(k,chosen));setCost(String(defaultCost(chosen)/100))
    if(k!==kind){setSettled('settled');setPaidText('0');setExtraLines([]);setFees('')}
    else if(!extraLines.length)setFees('')
    setError('');setQty('1')
  }

  const pos=book.entries.findIndex(e=>e.id===id)
  const stockMap=useMemo(()=>{
    const out=new Map<string,{stock:number,value:number,maxSellable:number}>()
    const todayStr=localDate()
    let baseById:Map<string,Stock>|undefined=ledger.byId
    if(date&&(old||date!==todayStr)){
      try{
        const priorEntries=old
          ? book.entries.filter((r,i)=>r.product===pid&&i!==pos&&(r.date<date||(r.date===date&&i<pos)))
          : book.entries.filter(r=>r.date<=date)
        baseById=calculate({...book,entries:priorEntries}).byId
      }catch{baseById=undefined}
    }
    for(const p of book.products){
      const prior=baseById?.get(p.id)
      const s=prior?.qty??0
      const v=prior?.value??0
      let max=s
      if(sale&&p.tracked&&date){
        let running=s, minBal=s
        const after=book.entries
          .filter((r,i)=>r.product===p.id&&i!==pos&&(r.date>date||(r.date===date&&pos>=0&&i>pos)))
          .sort((a,b)=>a.date.localeCompare(b.date))
        for(const r of after){
          running+=r.kind==='buy'?r.qty:r.kind==='sale'?-r.qty:0
          if(running<minBal)minBal=running
        }
        max=Math.max(0,minBal)
      }
      out.set(p.id,{stock:s,value:v,maxSellable:max})
    }
    return out
  },[book,ledger,date,old,pos,pid,sale])

  const mainInfo=stockMap.get(pid)??{stock:0,value:0,maxSellable:0}
  const stock=mainInfo.stock, value=mainInfo.value, maxSellable=mainInfo.maxSellable
  const count=Number(qty)
  const validCount=/^\d+$/.test(qty)&&count>0
  const validFees=!fees.trim()||moneyRe.test(fees.trim())
  const validPaid=!paidText.trim()||moneyRe.test(paidText.trim())

  const requestedByPid=new Map<string,number>()
  const parsedLines=!expense?[
    {key:'main',cat,pid,product,qty,price,cost,creating},
    ...extraLines.map(l=>({
      key:l.key,cat:l.cat,pid:l.pid,
      product:book.products.find(p=>p.id===l.pid),
      qty:l.qty,price:l.price,cost:l.cost,creating:false
    }))
  ].map(spec=>{
    const n=Number(spec.qty)
    const okQty=/^\d+$/.test(spec.qty)&&n>0
    const okPrice=moneyRe.test(spec.price.trim())
    const okCost=!spec.cost.trim()||moneyRe.test(spec.cost.trim())
    const priceCents=okPrice?Math.round(Number(spec.price.trim())*100):NaN
    const costCents=okCost?(spec.cost.trim()?Math.round(Number(spec.cost.trim())*100):0):NaN
    const lineTotal=okQty&&Number.isSafeInteger(priceCents)?priceCents*n:NaN
    if(spec.product?.tracked&&spec.pid&&okQty){
      requestedByPid.set(spec.pid,(requestedByPid.get(spec.pid)??0)+n)
    }
    return {...spec,n,okQty,okPrice,okCost,priceCents,costCents,lineTotal}
  }):[]

  const oversoldPids=new Set<string>()
  let oversoldMessage=''
  if(sale){
    for(const [targetPid,reqQty] of requestedByPid.entries()){
      const p=book.products.find(x=>x.id===targetPid)
      const max=stockMap.get(targetPid)?.maxSellable??0
      if(p?.tracked&&reqQty>max){
        oversoldPids.add(targetPid)
        if(!oversoldMessage){
          oversoldMessage=multiMode
            ? `库存不足：${itemLabel(p)} 累计数量 ${reqQty} ${p.unit} 超过可售库存 ${max} ${p.unit}`
            : `库存不足，本单最多可售 ${max} ${p.unit}`
        }
      }
    }
  }
  const oversold=oversoldPids.size>0
  const extra=validFees?(fees.trim()?Math.round(Number(fees.trim())*100):0):NaN

  let amount=NaN
  let costSum=NaN
  if(expense){
    amount=moneyRe.test(price.trim())?Math.round(Number(price.trim())*100):NaN
  }else{
    let sumAmt=0, amtOk=true, sumCogs=0, cogsOk=true
    const sim=new Map<string,{qty:number,value:number}>()
    for(const l of parsedLines){
      if(!Number.isSafeInteger(l.lineTotal)) amtOk=false
      else sumAmt+=l.lineTotal
      if(!l.okQty){cogsOk=false;continue}
      if(l.product?.tracked){
        const info=stockMap.get(l.pid)??{stock:0,value:0,maxSellable:0}
        let cur=sim.get(l.pid)
        if(!cur){cur={qty:info.stock,value:info.value};sim.set(l.pid,cur)}
        if(l.n<=cur.qty){
          const c=allocatedCost(cur.value,l.n,cur.qty)
          cur.qty-=l.n
          cur.value-=c
          sumCogs+=c
        }else cogsOk=false
      }else{
        if(Number.isSafeInteger(l.costCents)) sumCogs+=l.costCents*l.n
        else cogsOk=false
      }
    }
    amount=amtOk&&Number.isSafeInteger(sumAmt)?sumAmt:NaN
    costSum=cogsOk&&Number.isSafeInteger(sumCogs)?sumCogs:NaN
  }

  const paidNum=validPaid?(paidText.trim()?Math.round(Number(paidText.trim())*100):0):NaN
  const unpaidPreview=Number.isSafeInteger(amount)&&Number.isSafeInteger(paidNum)?amount-paidNum:NaN
  const profit=sale&&!oversold&&Number.isSafeInteger(amount)&&Number.isSafeInteger(costSum)&&Number.isSafeInteger(extra)?amount-costSum-extra:NaN

  const mainOtherReq=pid&&product?.tracked?(requestedByPid.get(pid)??0)-(validCount?count:0):0
  const mainCeiling=sale&&product?.tracked?Math.max(0,maxSellable-mainOtherReq):999999
  const stepQty=(delta:number)=>{
    const cur=Math.max(1,Number.isFinite(count)&&count>0?Math.floor(count):1)
    const next=Math.max(1,Math.min(Math.max(1,mainCeiling),cur+delta))
    setQty(String(next))
  }

  function addExtraLine(){
    setError('')
    const hasStockLeft=(p:Product)=>!sale||!p.tracked||(stockMap.get(p.id)?.maxSellable??0)>(requestedByPid.get(p.id)??0)
    const unused=(p:Product)=>!requestedByPid.has(p.id)&&p.id!==pid&&!extraLines.some(l=>l.pid===p.id)
    const picked=
      eligibleAll.find(p=>p.cat===cat&&unused(p)&&hasStockLeft(p))||
      eligibleAll.find(p=>unused(p)&&hasStockLeft(p))||
      eligibleAll.find(p=>p.cat===cat&&hasStockLeft(p))||
      eligibleAll.find(p=>hasStockLeft(p))||
      eligibleAll.find(p=>p.cat===cat)||
      eligibleAll[0]
    const nextCat=picked?.cat??(cat||book.categories[0]?.id||'phone')
    const nextPid=picked?.id??''
    setExtraLines(prev=>[...prev,{
      key:uid(),cat:nextCat,pid:nextPid,qty:'1',
      price:nextPid?defaultPrice(kind,nextPid):'',
      cost:nextPid?String(defaultCost(nextPid)/100):'0'
    }])
  }
  function updateExtraLine(key:string,patch:Partial<ExtraLine>){
    setError('')
    setExtraLines(prev=>prev.map(l=>l.key===key?{...l,...patch}:l))
  }
  function changeExtraCat(key:string,nextCat:string){
    const nextPid=options(kind,nextCat)[0]?.id??''
    updateExtraLine(key,{
      cat:nextCat,pid:nextPid,qty:'1',
      price:nextPid?defaultPrice(kind,nextPid):'',
      cost:nextPid?String(defaultCost(nextPid)/100):'0'
    })
  }
  function changeExtraProduct(key:string,nextPid:string){
    updateExtraLine(key,{
      pid:nextPid,qty:'1',
      price:nextPid?defaultPrice(kind,nextPid):'',
      cost:nextPid?String(defaultCost(nextPid)/100):'0'
    })
  }
  function removeExtraLine(key:string){
    setError('')
    setExtraLines(prev=>prev.filter(l=>l.key!==key))
  }

  function save(){
    try{
      if(!date || date>localDate())throw Error('请选择有效的业务日期')
      if(multiMode){
        if(!product||!product.name.trim()) throw Error('请填写商品 #1 的名称')
        const feesCents=cents(fees||'0')
        const built:{cat:string,product:Product,qty:number,price:number,cost:number}[]=[]
        const rawItems=[
          {label:'商品 #1',cat,product,qty,price,cost},
          ...extraLines.map((l,i)=>({
            label:`商品 #${i+2}`,cat:l.cat,
            product:book.products.find(p=>p.id===l.pid),
            qty:l.qty,price:l.price,cost:l.cost
          }))
        ]
        for(const item of rawItems){
          if(!item.product||!item.product.name.trim()) throw Error(`请选择${item.label}`)
          if(!/^\d+$/.test(item.qty)||Number(item.qty)<=0) throw Error(`${item.label} 的数量必须为正整数`)
          const itemQty=Number(item.qty)
          const itemPrice=cents(item.price)
          const itemCost=sale&&!item.product.tracked?cents(item.cost||'0'):0
          built.push({cat:item.cat,product:item.product,qty:itemQty,price:itemPrice,cost:itemCost})
        }
        const totals=built.map(b=>b.qty*b.price)
        const paidAlloc=settled==='credit'
          ? allocateBatchPaid(totals,cents(paidText.trim()||'0'))
          : totals.map(()=>undefined)
        const batchId=uid()
        const time=nowTime()
        const entries:Entry[]=built.map((b,i)=>({
          id:i===0?id:uid(),batchId,kind,date,time,cat:b.cat,product:b.product.id,title:'',
          qty:b.qty,price:b.price,fees:i===0?feesCents:0,cost:b.cost,
          party:party.trim(),note:note.trim(),
          ...(paidAlloc[i]!==undefined?{paid:paidAlloc[i]}:{})
        }))
        const newProducts=creating?[tidy({...fresh,price:sale?entries[0].price:cents(refPrice||'0')})]:[]
        const next=appendBatchEntries(book,entries,newProducts)
        calculate(next)
        const stampText=sale?`成交 ${entries.length} 项 ✓`:`入库 ${entries.length} 项 ✓`
        commit(next,`${kinds[kind]}已记录（共 ${entries.length} 项）`,{burst:{label:stampText,tone:kind}})
        return
      }
      if(!expense&&(!product||!product.name.trim())) throw Error('请填写商品或项目名称')
      if(!expense&&!/^\d+$/.test(qty))throw Error('请输入正整数数量')
      const entryQty=expense?1:count
      const entryPrice=cents(price)
      const entryTotal=entryQty*entryPrice
      let paidValue:number|undefined
      if(settled==='credit'){
        const paidCents=cents(paidText.trim()||'0')
        if(paidCents>entryTotal)throw Error('已结金额不能大于单据金额')
        if(paidCents<entryTotal)paidValue=paidCents
      }
      const entry:Entry={id,kind,date,time:old?.time??nowTime(),cat,product:expense?'':product!.id,
        title:expense?title.trim():'',qty:entryQty,price:entryPrice,fees:expense?0:cents(fees||'0'),
        cost:sale&&!product?.tracked?cents(cost||'0'):0,party:party.trim(),note:note.trim(),
        ...(paidValue!==undefined?{paid:paidValue}:{}),
        ...(old?.batchId?{batchId:old.batchId}:{})}
      const next=replaceEntry(book,entry,creating?tidy({...fresh,price:sale?entry.price:cents(refPrice||'0')}):undefined)
      calculate(next)
      const stampText=sale?'成交 ✓':buy?'入库 ✓':'已记 ✓'
      commit(next,old?'单据已更新':kinds[kind]+'已记录',old?undefined:{burst:{label:stampText,tone:kind}})
    }catch(e){setError(failure(e))}
  }
  const previewTone=oversold||(Number.isSafeInteger(profit)&&profit<0)?'warn':Number.isSafeInteger(profit)&&profit>0?'good':'info'
  const lineCount=1+extraLines.length
  return <Modal title={old?'编辑'+kinds[kind]+'单':initial.prefill?'再记一笔 · '+kinds[kind]:actions[kind]} close={close}>
    <form onSubmit={e=>{e.preventDefault();save()}}>
      <div className="modal-body">
        {!old&&<Segmented size="lg" className="kind-switch" label="单据类型" value={kind}
          onChange={k=>{if(k!==kind)choose(k,k==='expense'?'':cat||'phone')}}
          options={(['buy','sale','expense'] as Kind[]).map(k=>{
            const Icon=kindIcons[k]
            return {id:k,name:<><Icon size={16}/>{kinds[k]}</>}
          })}/>}
        <div className="form-grid">
          <Field label={multiMode?'商品 #1 分类':'项目分类'}><Picker label="项目分类" options={expense?[{id:'',name:'公共费用'},...book.categories]:book.categories} value={cat} onChange={c=>choose(kind,c)}/></Field>
          <Field label="业务日期"><input type="date" required max={localDate()} value={date} onChange={e=>setDate(e.target.value)}/></Field>
          {expense?<><TextField label="支出项目" value={title} set={setTitle} placeholder="如 运费、房租、包装费"/><MoneyField label="支出金额" value={price} set={setPrice}/></>:<>
            <Field label={multiMode?'商品 #1':buy?'入库商品':'商品 / 服务'} wide>
              <Picker label="选择商品" value={pid} onChange={v=>choose(kind,cat,v)}
                options={[...products.map(p=>({id:p.id,name:itemLabel(p)+(p.tracked?' （现存 '+ledger.byId.get(p.id)!.qty+p.unit+'）':'')})),
                  {id:'',name:buy?'＋ 新增商品':'＋ 新增非库存项目（服务）'}]}/>
            </Field>
            {creating&&<div className="wide subform form-grid">
              {sale&&<div className="wide muted">此项不扣库存。需要管理库存的商品，请先在“进货”中入库。</div>}
              <ProductFields p={fresh} change={setFresh} inline refPrice={refPrice} setRefPrice={setRefPrice}/>
            </div>}
            {product?.tracked&&pid&&<div className="wide stock-line">
              <span>本单前库存 <b>{stock} {product.unit}</b>{sale&&<>　平均成本 <b>{stock?money(value/stock,true):'—'}</b> / {product.unit}</>}</span>
              {sale&&mainCeiling>1&&count!==mainCeiling&&<button type="button" className="quick-fill" onClick={()=>setQty(String(mainCeiling))}>全部可售 ({mainCeiling})</button>}
            </div>}
            <Field label={kinds[kind]+'数量'+(product?.unit?'（'+product.unit+'）':'')}>
              <div className="qty-stepper">
                <button type="button" className="step-btn" aria-label="减少数量" disabled={!validCount||count<=1} onClick={()=>stepQty(-1)}><Minus size={14}/></button>
                <input value={qty} inputMode="numeric" onFocus={e=>e.target.select()} onChange={e=>setQty(e.target.value)}/>
                <button type="button" className="step-btn" aria-label="增加数量" disabled={sale&&product?.tracked&&count>=mainCeiling} onClick={()=>stepQty(1)}><Plus size={14}/></button>
              </div>
            </Field>
            <MoneyField label={sale?'销售单价':'进货单价'} value={price} set={setPrice}/>
            {sale&&!product?.tracked&&<MoneyField label="单位成本" value={cost} set={setCost}/>}
            {multiMode&&<div className="wide extra-lines">{extraLines.map((line,idx)=>{
              const parsed=parsedLines[idx+1]
              const lineProducts=options(kind,line.cat)
              const lp=parsed?.product
              const info=stockMap.get(line.pid)??{stock:0,value:0,maxSellable:0}
              const totalReq=line.pid?(requestedByPid.get(line.pid)??0):0
              const otherReq=line.pid&&lp?.tracked?totalReq-(parsed?.okQty?parsed.n:0):0
              const ceiling=sale&&lp?.tracked?Math.max(0,info.maxSellable-otherReq):999999
              const lineOversold=sale&&!!lp?.tracked&&oversoldPids.has(line.pid)
              const remAfter=info.maxSellable-totalReq
              const stepLine=(delta:number)=>{
                const cur=Math.max(1,Number.isFinite(parsed?.n)&&parsed.n>0?Math.floor(parsed.n):1)
                const next=Math.max(1,Math.min(Math.max(1,ceiling),cur+delta))
                updateExtraLine(line.key,{qty:String(next)})
              }
              return <div key={line.key} className={'line-card'+(lineOversold?' is-oversold':'')}>
                <div className="line-card-head">
                  <span className="line-no">商品 #{idx+2}</span>
                  <span className="line-sub">
                    {lp?.tracked&&(sale
                      ? (remAfter<0
                        ? <span className="negative">超卖 {-remAfter} {lp.unit}（可售 {info.maxSellable}）</span>
                        : <span>售出后剩 <b>{remAfter} {lp.unit}</b></span>)
                      : <span>入库后 <b>{info.stock+totalReq} {lp.unit}</b></span>)}
                    <span>小计 <b>{parsed&&Number.isSafeInteger(parsed.lineTotal)?money(parsed.lineTotal,true):'—'}</b></span>
                  </span>
                  <button type="button" className="icon-btn line-del" aria-label={`删除商品 #${idx+2}`} title="移除此商品行" onClick={()=>removeExtraLine(line.key)}><X size={15}/></button>
                </div>
                <div className="form-grid line-card-grid">
                  <Field label="项目分类">
                    <Picker label={`商品 #${idx+2} 分类`} options={book.categories} value={line.cat} onChange={c=>changeExtraCat(line.key,c)}/>
                  </Field>
                  <Field label={buy?'入库商品':'商品 / 服务'}>
                    <Picker label={`选择商品 #${idx+2}`} value={line.pid} onChange={v=>changeExtraProduct(line.key,v)}
                      options={lineProducts.length
                        ? lineProducts.map(p=>({id:p.id,name:itemLabel(p)+(p.tracked?' （现存 '+(stockMap.get(p.id)?.stock??0)+p.unit+'）':'')}))
                        : [{id:'',name:'该分类暂无可选商品'}]}/>
                  </Field>
                  <Field label={'数量'+(lp?.unit?'（'+lp.unit+'）':'')}>
                    <div className="qty-stepper">
                      <button type="button" className="step-btn" aria-label="减少数量" disabled={!parsed?.okQty||parsed.n<=1} onClick={()=>stepLine(-1)}><Minus size={14}/></button>
                      <input value={line.qty} inputMode="numeric" onFocus={e=>e.target.select()} onChange={e=>updateExtraLine(line.key,{qty:e.target.value})}/>
                      <button type="button" className="step-btn" aria-label="增加数量" disabled={sale&&lp?.tracked&&parsed.n>=ceiling} onClick={()=>stepLine(1)}><Plus size={14}/></button>
                    </div>
                  </Field>
                  <MoneyField label={sale?'销售单价':'进货单价'} value={line.price} set={v=>updateExtraLine(line.key,{price:v})}/>
                  {sale&&lp&&!lp.tracked&&<MoneyField label="单位成本" value={line.cost} set={v=>updateExtraLine(line.key,{cost:v})} wide/>}
                </div>
              </div>
            })}</div>}
            {allowMulti&&<button type="button" className="add-line-btn wide" disabled={!eligibleAll.length}
              title={eligibleAll.length?'在同一笔单据中追加多个商品':'请先新增或入库至少一个商品'}
              onClick={addExtraLine}>
              <Plus size={15}/>添加商品行（一单多品）
            </button>}
            <MoneyField label="额外开支（整单）" value={fees} set={setFees}/>
          </>}
          <div className="field">
            <span>{expense?'收款方':sale?'客户':'供应商'}</span>
            <input value={party} maxLength={60} list="party-history" onChange={e=>setParty(e.target.value)} placeholder="选填，支持历史联想"/>
            <datalist id="party-history">{recentParties.map(p=><option key={p} value={p}/>)}</datalist>
            {recentParties.length>0&&!party&&<div className="party-chips">{recentParties.slice(0,4).map(p=><button key={p} type="button" onClick={()=>setParty(p)}>{p}</button>)}</div>}
          </div>
          <TextField label="备注" value={note} set={setNote} wide placeholder="选填" max={250}/>
        </div>
        <div className="settle-panel">
          <div className="settle-head">
            <span>结算状态{multiMode?'（整单）':''}</span>
            <Segmented value={settled} onChange={v=>{setSettled(v);if(v==='credit'&&!paidText.trim())setPaidText('0');setError('')}} label="结算状态" options={[
              {id:'settled',name:'已结清'},
              {id:'credit',name:sale?'待收款':'待付款'}
            ]}/>
          </div>
          {settled==='credit'&&<div className="settle-fields">
            <MoneyField label={sale?'已收金额':'已付金额'} value={paidText} set={setPaidText}/>
            <div className="settle-rest">
              <span>{sale?'剩余待收':'剩余待付'}</span>
              {!Number.isSafeInteger(unpaidPreview)?<b>—</b>:
                unpaidPreview<0?<b className="negative">超出单据金额</b>:
                unpaidPreview===0?<b className="good">¥0.00（即结清）</b>:
                <b className="warn">{money(unpaidPreview,true)}</b>}
            </div>
          </div>}
        </div>
        {!expense&&<div className="preview" data-tone={previewTone}>
          <span>{sale?'销售金额':'进货金额'}{multiMode?`（共 ${lineCount} 项）`:''} <b>{Number.isSafeInteger(amount)?money(amount,true):'—'}</b></span>
          {sale
            ? <span>预计利润 <b className={Number.isSafeInteger(profit)?profit<0?'negative':'good':undefined}>{Number.isSafeInteger(profit)?money(profit,true):'—'}</b></span>
            : multiMode
              ? <span>共入库 <b>{parsedLines.every(l=>l.okQty)?`${parsedLines.reduce((s,l)=>s+l.n,0)} 件`:'—'}</b></span>
              : <span>入库后 <b>{validCount?`${stock+count} ${product?.unit||''}`:'—'}</b></span>}
          {sale&&Number.isSafeInteger(profit)&&amount>0&&<div className="profit-meter">
            <div className="meter-track" aria-hidden="true">
              <i style={{flexGrow:costSum}}/><i style={{flexGrow:extra}}/><i style={{flexGrow:Math.max(0,profit)}}/>
            </div>
            <div className="meter-key">
              <span>成本 {money(costSum)}</span><span>开支 {money(extra)}</span>
              <strong className={profit<0?'negative':'good'}>利润率 {(profit/amount*100).toFixed(2)}%</strong>
            </div>
          </div>}
        </div>}
        <ErrorText error={oversold?oversoldMessage:error}/>
      </div>
      <Footer close={close} disabled={!!oversold} text={old?'保存修改':multiMode?(sale?`确认销售（${lineCount} 项）`:`确认入库（${lineCount} 项）`):buy?'确认入库':sale?'确认销售':'保存支出'}/>
    </form>
  </Modal>
}

export function ProductForm({book,commit,close,stock,cat}:{stock?:Stock,cat?:string}&Props){
  const [p,setP]=useState(()=>stock?.item||blank(cat||'phone'))
  const [price,setPrice]=useState(p.price?String(p.price/100):'')
  const [error,setError]=useState('')
  const used=book.entries.some(r=>r.product===p.id)
  const [ask,setAsk]=useState(false)
  function save(remove=false){
    try{
      const item=tidy({...p,warning:p.tracked?p.warning:0,price:remove?0:cents(price||'0')})
      const products=stock?remove?book.products.filter(i=>i.id!==p.id):book.products.map(i=>i.id===p.id?item:i):[...book.products,item]
      commit({...book,products},remove?'已删除':stock?'商品已更新':'商品已添加')
    }catch(e){setError(failure(e))}
  }
  return <Modal title={stock?'编辑商品 / 服务':'新增商品 / 服务'} close={close}>
    <form onSubmit={e=>{e.preventDefault();save()}}>
      <div className="modal-body">
        <div className="form-grid">
          <Field label="项目分类">{used?<input disabled value={catName(book,p.cat)}/>:<Picker label="分类" value={p.cat} onChange={cat=>setP({...p,cat,unit:units[cat]||'件',tracked:cat!=='invoice',warning:cat==='invoice'?0:p.warning})} options={book.categories}/>}</Field>
          <Field label="库存管理">{used?<input disabled value={p.tracked?'实物商品':'服务项目'}/>:<Picker label="库存管理" value={p.tracked?'yes':'no'} onChange={v=>{const tracked=v==='yes';setP({...p,tracked,unit:tracked?units[p.cat]||'件':'笔',warning:tracked?p.warning:0})}} options={[{id:'yes',name:'实物商品'},{id:'no',name:'服务项目'}]}/>}</Field>
          <ProductFields p={p} change={setP}/>
          <MoneyField label="参考售价" value={price} set={setPrice}/>
          <div className="wide muted">{used?'有流水的商品不可删除。修改名称和规格会同步更新历史单据。':p.tracked?'保存后通过进货入库增加库存。':'服务不跟踪库存，销售时可填写实际成本。'}</div>
        </div><ErrorText error={error}/>
      </div>
      <Footer close={close} text="保存">{stock&&!used&&<button type="button" className="btn danger" onClick={()=>ask?save(true):setAsk(true)}>{ask?'确认删除':'删除商品'}</button>}</Footer>
    </form>
  </Modal>
}

export function StockAdjustDialog({book,commit,close,stock}:{stock:Stock}&Props){
  const p=stock.item
  const today=localDate()
  const [date,setDate]=useState(today)
  const [qtyText,setQtyText]=useState(String(stock.qty))
  const [edited,setEdited]=useState(false)
  const [note,setNote]=useState('')
  const [error,setError]=useState('')

  const stockOn=(day:string)=>{
    if(!day||day>=today)return stock
    try{
      return calculate({...book,entries:book.entries.filter(e=>e.date<=day)},today).byId.get(p.id)
    }catch{
      return stock
    }
  }
  const stockAtDate=useMemo(()=>stockOn(date),[book,date,p.id,stock,today])

  const bookQty=stockAtDate?.qty??0
  const bookValue=stockAtDate?.value??0
  const fallbackCost=stock.lastBuy||p.price||0
  const avgCost=bookQty>0?Math.round(bookValue/bookQty):fallbackCost

  const trimmed=qtyText.trim()
  const validInput=/^\d+$/.test(trimmed)&&Number(trimmed)<=999999
  const parsedQty=validInput?Number(trimmed):NaN
  const delta=validInput?parsedQty-bookQty:NaN
  const lossCost=validInput&&delta<0?allocatedCost(bookValue,-delta,bookQty):0
  const previewTone=!validInput||delta===0?'info':delta>0?'good':'warn'

  function handleDate(nextDate:string){
    setDate(nextDate)
    setError('')
    if(!edited)setQtyText(String(stockOn(nextDate)?.qty??0))
  }

  function step(d:number){
    const cur=validInput?parsedQty:bookQty
    const next=Math.max(0,Math.min(999999,cur+d))
    setQtyText(String(next))
    setEdited(true)
    setError('')
  }

  function save(){
    setError('')
    try{
      if(!validInput)throw Error('实盘数量必须为 0 至 999999 的整数')
      const res=buildStockAdjustment(book,p.id,parsedQty,date,note)
      commit(
        res.book,
        res.delta>0?`盘点盘盈 +${res.delta} ${p.unit}`:`盘点损耗 ${res.delta} ${p.unit}`,
        {burst:{label:res.delta>0?`盘盈 +${res.delta}`:`损耗 ${res.delta}`,tone:res.delta>0?'buy':'expense'}}
      )
    }catch(e){setError(failure(e))}
  }

  return <Modal title="库存盘点校准" close={close} small>
    <form onSubmit={e=>{e.preventDefault();save()}}>
      <div className="modal-body stocktake-body">
        <div className="detail-banner">
          <Item p={p}/>
        </div>
        <div className="stock-line">
          <span>账面库存 <b>{bookQty} {p.unit}</b></span>
          <span>平均成本 <b>{bookQty?money(bookValue/bookQty,true):'—'}</b></span>
        </div>
        <div className="form-grid">
          <Field label={'实盘数量（'+p.unit+'）'}>
            <div className="qty-stepper">
              <button type="button" className="step-btn" aria-label="减少数量" disabled={!validInput||parsedQty<=0} onClick={()=>step(-1)}><Minus size={14}/></button>
              <input data-focus value={qtyText} inputMode="numeric" onFocus={e=>e.target.select()} onChange={e=>{setQtyText(e.target.value);setEdited(true);setError('')}}/>
              <button type="button" className="step-btn" aria-label="增加数量" disabled={validInput&&parsedQty>=999999} onClick={()=>step(1)}><Plus size={14}/></button>
            </div>
          </Field>
          <Field label="盘点日期">
            <input type="date" required max={today} value={date} onChange={e=>handleDate(e.target.value)}/>
          </Field>
          <TextField label="盘点说明" wide value={note} set={v=>{setNote(v);setError('')}} placeholder="如 月底实盘、破损损耗、漏记补入" max={230}/>
        </div>
        <div className="preview stocktake-preview" data-tone={previewTone}>
          {!validInput
            ? <span className="muted">请输入 0 至 999999 的整数实盘数量</span>
            : delta===0
              ? <span className="muted">账面与实盘一致，无需校准</span>
              : delta>0
                ? <><span>盘盈 <b className="good">+{delta} {p.unit}</b></span><span className="stocktake-detail">按均价 <strong>{money(avgCost,true)}</strong> 校准入库</span></>
                : <><span>盘亏 <b className="negative">{delta} {p.unit}</b></span><span className="stocktake-detail">核销损耗成本 <strong>{money(lossCost,true)}</strong>（计入利润扣减）</span></>}
        </div>
        <ErrorText error={error}/>
      </div>
      <Footer close={close} disabled={!validInput||!date||date>today||delta===0} text="确认校准"/>
    </form>
  </Modal>
}

export function CategoryForm({book,commit,close,category}:{category?:Category}&Props){
  const [name,setName]=useState(category?.name??'')
  const [color,setColor]=useState(category?.color??colors[book.categories.length%colors.length])
  const [error,setError]=useState('')
  const [ask,setAsk]=useState(false)
  const removable=category&&!['phone','wine','invoice','other'].includes(category.id)&&!book.entries.some(e=>e.cat===category.id)&&!book.products.some(p=>p.cat===category.id)
  function save(remove=false){
    try{
      const c={id:category?.id??uid(),name:name.trim(),color}
      if(!remove&&!c.name)throw Error('请填写项目名称')
      const categories=category?remove?book.categories.filter(i=>i.id!==c.id):book.categories.map(i=>i.id===c.id?c:i):[...book.categories,c]
      commit({...book,categories},remove?'分类已删除':'分类已保存')
    }catch(e){setError(failure(e))}
  }
  return <Modal title={category?'编辑项目分类':'新增项目分类'} close={close} small>
    <form onSubmit={e=>{e.preventDefault();save()}}>
      <div className="modal-body">
        <TextField label="分类名称" value={name} set={setName} max={16} placeholder="如 数码配件"/>
        <div className="swatches">{colors.map(c=><button key={c} style={accent(c)} className={color===c?'picked':''} type="button" aria-label={'颜色 '+c} onClick={()=>setColor(c)}>{color===c&&<Check size={17}/>}</button>)}</div>
        <ErrorText error={error}/>
      </div>
      <Footer close={close} text="保存">{removable&&<button type="button" className="btn danger" onClick={()=>ask?save(true):setAsk(true)}>{ask?'确认删除':'删除分类'}</button>}</Footer>
    </form>
  </Modal>
}

export function Detail({book,commit,close,row:r,allRows,onSelectRow,edit,duplicate}:{
  row:Row, allRows?:Row[], onSelectRow?:(row:Row)=>void, edit:()=>void, duplicate:()=>void
}&Props){
  const [confirm,setConfirm]=useState(false)
  const [error,setError]=useState('')
  const [copied,setCopied]=useState(false)
  const [copiedReceipt,setCopiedReceipt]=useState(false)
  const [payText,setPayText]=useState('')
  const copyTimers=useRef<{no:number,receipt:number}>({no:0,receipt:0})
  useEffect(()=>{
    clearTimeout(copyTimers.current.no)
    clearTimeout(copyTimers.current.receipt)
    setConfirm(false)
    setError('')
    setPayText('')
    setCopied(false)
    setCopiedReceipt(false)
    return ()=>{
      clearTimeout(copyTimers.current.no)
      clearTimeout(copyTimers.current.receipt)
    }
  },[r.id])
  const sale=r.kind==='sale',expense=r.kind==='expense'
  const group=useMemo(()=>batchRows(allRows??[r],r),[allRows,r])
  const isBatch=group.length>1
  const totals=useMemo(()=>batchSummary(group),[group])
  const receiptDoc=batchDocNo(group)
  const groupParty=group.map(x=>x.party.trim()).find(Boolean)||''
  const groupNotes=[...new Set(group.map(x=>x.note.trim()).filter(Boolean))]
  const paidAmount=r.paid===undefined?r.total:r.paid
  const settleText=r.unpaid>0
    ? `${sale?'待收':'待付'} ${money(r.unpaid,true)}（${sale?'已收':'已付'} ${money(paidAmount,true)}）`
    : '已结清'
  const no=docNo(r)
  async function copyNo(){
    try{
      await navigator.clipboard.writeText(no)
      clearTimeout(copyTimers.current.no)
      setCopied(true)
      copyTimers.current.no=window.setTimeout(()=>setCopied(false),1800)
    }catch{/* 无剪贴板权限时忽略 */}
  }
  async function copyReceipt(){
    setError('')
    try{
      if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable')
      await navigator.clipboard.writeText(formatReceiptText(book,group))
      clearTimeout(copyTimers.current.receipt)
      setCopiedReceipt(true)
      copyTimers.current.receipt=window.setTimeout(()=>setCopiedReceipt(false),1800)
    }catch{
      setCopiedReceipt(false)
      setError('当前浏览器不支持自动复制，请使用「打印小票」或检查剪贴板权限')
    }
  }
  function printReceipt(){
    setError('')
    window.print()
  }
  function settleAllBatch(){
    setError('')
    try{
      const ids=new Set(group.filter(x=>x.unpaid>0).map(x=>x.id))
      if(!ids.size)return
      const entries=book.entries.map(e=>{
        if(!ids.has(e.id))return e
        const {paid:_old,...rest}=e
        return rest
      })
      commit({...book,entries},`合单 ${group.length} 项已全部结清`)
    }catch(e){setError(failure(e))}
  }
  function applyPayment(addCents:number){
    setError('')
    try{
      if(addCents<=0)throw Error('结算金额必须大于 0')
      if(addCents>r.unpaid)throw Error(`结算金额不能大于剩余未结金额（${money(r.unpaid,true)}）`)
      const raw=book.entries.find(e=>e.id===r.id)
      if(!raw)throw Error('单据不存在')
      const nextPaid=paidAmount+addCents
      const {paid:_old,...rest}=raw
      const updated:Entry=nextPaid>=r.total?rest:{...rest,paid:nextPaid}
      const done=nextPaid>=r.total
      commit(replaceEntry(book,updated),done?'单据已结清':`${sale?'已登记回款':'已登记付款'} ${money(addCents,true)}`)
    }catch(e){setError(failure(e))}
  }
  function submitPartial(){
    setError('')
    try{
      if(!payText.trim())throw Error(sale?'请输入本次回款金额':'请输入本次付款金额')
      applyPayment(cents(payText))
    }catch(e){setError(failure(e))}
  }
  const pairs=[
    ['业务时间',r.date+' '+r.time],['项目分类',catName(book,r.cat)],
    ...(!expense?[[sale?'销售单价':'进货单价',money(r.price,true)],['数量',r.qty+' '+r.item?.unit]]:[]),
    [kinds[r.kind]+'金额',money(r.total,true)],
    ['结算状态',settleText],
    ...(sale?[['已售成本',money(r.cogs,true)],['单位成本',money(r.cogs/r.qty,true)]]:[]),
    ...(!expense?[['额外开支',money(r.fees,true)]]:[]),
    ...(r.item?.tracked?[['交易后库存',r.balance+' '+r.item.unit]]:[]),
    [expense?'收款方':sale?'客户':'供应商',r.party||'—'],['备注',r.note||'—']
  ]
  return <Modal title={kinds[r.kind]+'详情'} close={close} small>
    <div className="modal-body">
      <div className="detail-banner">
        <Item p={r.item} name={r.title}/>
        <div className="detail-meta">
          <span className={'badge '+r.kind}>{kinds[r.kind]}</span>
          {isBatch&&<span className="batch-pill"><Layers size={12}/>合单 · {group.length} 项</span>}
          <button type="button" className={'doc-chip'+(copied?' copied':'')} onClick={copyNo} title="点击复制单据编号">
            <span>{no}</span>{copied?<Check size={13}/>:<Copy size={13}/>}
          </button>
        </div>
      </div>
      <div className="detail-tools">
        <button type="button" className={'btn detail-tool'+(copiedReceipt?' copied':'')} onClick={copyReceipt}>
          {copiedReceipt?<><Check size={15}/>已复制</>:<><Copy size={15}/>复制清单</>}
        </button>
        <button type="button" className="btn detail-tool" onClick={printReceipt}>
          <Printer size={15}/>打印小票
        </button>
      </div>
      {isBatch&&<div className="batch-manifest">
        <div className="batch-manifest-head">
          <span><Layers size={14}/>合单清单 · {receiptDoc}</span>
          <strong>整单 {money(totals.total,true)}</strong>
        </div>
        <div className="batch-list">{group.map((item,i)=><button key={item.id} type="button"
          className={'batch-item'+(item.id===r.id?' current':'')}
          aria-current={item.id===r.id?'true':undefined}
          onClick={()=>{if(item.id!==r.id)onSelectRow?.(item)}}>
          <span className="batch-idx">{i+1}</span>
          <span className="batch-name">
            <b>{item.item?itemLabel(item.item):item.title}</b>
            <small>{item.qty}{item.item?.unit||''} × {money(item.price,true)}</small>
          </span>
          <span className="batch-right">
            <b>{money(item.total,true)}</b>
            {item.unpaid>0&&<em className="warn">欠 {money(item.unpaid)}</em>}
          </span>
        </button>)}</div>
        <div className="batch-foot">
          <div className="batch-foot-stats">
            {sale&&<span>整单利润 <b className={totals.profit<0?'negative':'good'}>{money(totals.profit,true)}</b></span>}
            {totals.fees>0&&<span>额外开支 <b>{money(totals.fees,true)}</b></span>}
            {totals.unpaid>0&&<span>整单{sale?'待收':'待付'} <b className="warn">{money(totals.unpaid,true)}</b></span>}
          </div>
          {totals.unpaid>0&&<button type="button" className="btn primary batch-settle-btn" onClick={settleAllBatch}>
            <Check size={14}/>整单结清
          </button>}
        </div>
      </div>}
      <dl className="detail">{pairs.map(([k,v])=><div key={k}><dt>{k}</dt><dd className={k==='结算状态'?(r.unpaid>0?'warn':'good'):undefined}>{v}</dd></div>)}</dl>
      <div className="preview" data-tone={r.profit<0?'warn':r.profit>0?'good':'info'}>
        <span>{sale?'本单利润':'对利润的影响'}</span>
        <b className={r.profit<0?'negative':'good'}>{money(r.profit,true)}</b>
        {sale&&r.total>0&&<div className="profit-meter">
          <div className="meter-track" aria-hidden="true">
            <i style={{flexGrow:r.cogs}}/><i style={{flexGrow:r.fees}}/><i style={{flexGrow:Math.max(0,r.profit)}}/>
          </div>
          <div className="meter-key">
            <span>成本 {money(r.cogs)}</span><span>开支 {money(r.fees)}</span>
            <strong className={r.profit<0?'negative':'good'}>利润率 {(r.profit/r.total*100).toFixed(2)}%</strong>
          </div>
        </div>}
      </div>
      {r.unpaid>0&&<div className="settle-box">
        <div className="settle-box-head">
          <span>{sale?'尚有待收款':'尚有待付款'} <b className="warn">{money(r.unpaid,true)}</b></span>
          <button type="button" className="btn primary settle-all" onClick={()=>applyPayment(r.unpaid)}><Check size={15}/>全额结清</button>
        </div>
        <div className="settle-partial">
          <div className="money-field">
            <span>¥</span>
            <input inputMode="decimal" value={payText} placeholder={sale?'本次回款金额':'本次付款金额'}
              onFocus={e=>e.target.select()} onChange={e=>setPayText(e.target.value)}
              onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();submitPartial()}}}/>
          </div>
          <button type="button" className="btn" onClick={submitPartial}>记入</button>
        </div>
      </div>}
      {confirm&&<p className="negative">删除后将重新计算库存和利润（删除后 5 秒内可撤销），确定删除吗？</p>}
      <ErrorText error={error}/>
    </div>
    <div className="modal-foot">
      {confirm?<><button className="btn" onClick={()=>{setConfirm(false);setError('')}}>取消</button><button className="btn danger" onClick={()=>{
        try{commit({...book,entries:book.entries.filter(e=>e.id!==r.id)},'流水已删除',{undoBook:book})}catch(e){setError(failure(e))}
      }}>确认删除</button></>:<><button className="btn danger" onClick={()=>setConfirm(true)}><Trash2 size={15}/>删除</button><div className="spacer"/>
        <button className="btn" onClick={duplicate} title="复制此单据信息快速再记一笔"><CopyPlus size={15}/>再记一笔</button>
        <button className="btn primary" onClick={edit}><Pencil size={15}/>编辑</button></>}
    </div>
    {typeof document!=='undefined'&&createPortal(<section className="print-receipt">
      <div className="pr-head">
        <h1>盈记进销存</h1>
        <p>{sale?'销售清单':r.kind==='buy'?'进货单':'支出凭单'}</p>
      </div>
      <div className="pr-meta">
        <div><span>单号</span><b>{receiptDoc}</b></div>
        <div><span>时间</span><b>{group[0].date} {group[0].time}</b></div>
        {groupParty&&<div><span>{expense?'收款方':sale?'客户':'供应商'}</span><b>{groupParty}</b></div>}
      </div>
      <table className="pr-table">
        <thead><tr>
          <th>{expense?'支出项目':'商品 / 项目'}</th>
          {expense?<th>分类</th>:<>
            <th className="num">数量</th>
            <th className="num">单价</th>
          </>}
          <th className="num">金额</th>
        </tr></thead>
        <tbody>{group.map((item,i)=><tr key={item.id}>
          <td>{i+1}. {item.item?itemLabel(item.item):item.title}</td>
          {expense?<td>{catName(book,item.cat)}</td>:<>
            <td className="num">{item.qty}{item.item?.unit||''}</td>
            <td className="num">{money(item.price,true)}</td>
          </>}
          <td className="num">{money(item.total,true)}</td>
        </tr>)}</tbody>
      </table>
      <div className="pr-totals">
        {totals.fees>0&&<div><span>额外开支</span><b>{money(totals.fees,true)}</b></div>}
        <div className="pr-grand"><span>单据总额{isBatch?`（共 ${totals.count} 项）`:''}</span><b>{money(totals.total,true)}</b></div>
        <div><span>结算状态</span><b>{totals.unpaid<=0?'已结清':`已结 ${money(totals.paid,true)} / ${sale?'待收':'待付'} ${money(totals.unpaid,true)}`}</b></div>
        {groupNotes.length>0&&<div className="pr-note"><span>备注</span><b>{groupNotes.join('；')}</b></div>}
      </div>
      <div className="pr-foot">盈记进销存 · 离线本地手账</div>
    </section>,document.body)}
  </Modal>
}
