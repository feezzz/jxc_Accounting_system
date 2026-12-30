import {useMemo,useState,type ReactNode} from 'react'
import {Check, Trash2, Pencil, PackageOpen, ShoppingCart, Wallet, Minus, Plus, Copy, CopyPlus} from 'lucide-react'
import {type Book,type Entry,type Kind,type Product,type Category,type Row,type Stock,catName,localDate,nowTime,uid,cents,money,docNo,failure,itemLabel,calculate,replaceEntry,kinds,colors,allocatedCost} from './ledger'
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
    if(k!==kind){setSettled('settled');setPaidText('0')}
    setError('');setQty('1');setFees('')
  }

  const pos=book.entries.findIndex(e=>e.id===id)
  let prior=ledger.byId.get(pid)
  if(pid&&date&&(old||date!==localDate())){
    try {
      const entries=book.entries.filter((r,i)=>r.product===pid&&i!==pos&&
        (r.date<date||(r.date===date&&(pos<0||i<pos))))
      prior=calculate({...book,entries}).byId.get(pid)
    } catch { prior=undefined }
  }
  const stock=prior?.qty??0, value=prior?.value??0
  let maxSellable=stock
  if(sale&&product?.tracked&&pid&&date){
    let running=stock, minBal=stock
    const after=book.entries
      .filter((r,i)=>r.product===pid&&i!==pos&&(r.date>date||(r.date===date&&pos>=0&&i>pos)))
      .sort((a,b)=>a.date.localeCompare(b.date))
    for(const r of after){
      running+=r.kind==='buy'?r.qty:r.kind==='sale'?-r.qty:0
      if(running<minBal)minBal=running
    }
    maxSellable=Math.max(0,minBal)
  }
  const count=Number(qty)
  const validCount=/^\d+$/.test(qty)&&count>0
  const validPrice=/^\d+(\.\d{1,2})?$/.test(price.trim())
  const validFees=!fees.trim()||/^\d+(\.\d{1,2})?$/.test(fees.trim())
  const validCost=!cost.trim()||/^\d+(\.\d{1,2})?$/.test(cost.trim())
  const validPaid=!paidText.trim()||/^\d+(\.\d{1,2})?$/.test(paidText.trim())
  const oversold=sale&&product?.tracked&&validCount&&count>maxSellable
  const amount=validPrice&&(expense||validCount)?Math.round(Number(price.trim())*100)*(expense?1:count):NaN
  const paidNum=validPaid?(paidText.trim()?Math.round(Number(paidText.trim())*100):0):NaN
  const unpaidPreview=Number.isSafeInteger(amount)&&Number.isSafeInteger(paidNum)?amount-paidNum:NaN
  const costSum=!validCount?NaN:product?.tracked?(count<=stock?allocatedCost(value,count,stock):NaN):validCost?(cost.trim()?Math.round(Number(cost.trim())*100):0)*count:NaN
  const extra=validFees?(fees.trim()?Math.round(Number(fees.trim())*100):0):NaN
  const profit=sale&&!oversold&&Number.isSafeInteger(amount)&&Number.isSafeInteger(costSum)&&Number.isSafeInteger(extra)?amount-costSum-extra:NaN
  const maxStep=sale&&product?.tracked?Math.max(1,maxSellable):999999
  const stepQty=(delta:number)=>{
    const cur=Math.max(1,Number.isFinite(count)&&count>0?Math.floor(count):1)
    const next=Math.max(1,Math.min(maxStep,cur+delta))
    setQty(String(next))
  }
  function save(){
    try{
      if(!date ||date>localDate())throw Error('请选择有效的业务日期')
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
        ...(paidValue!==undefined?{paid:paidValue}:{})}
      const next=replaceEntry(book,entry,creating?tidy({...fresh,price:sale?entry.price:cents(refPrice||'0')}):undefined)
      const stampText=sale?'成交 ✓':buy?'入库 ✓':'已记 ✓'
      commit(next,old?'单据已更新':kinds[kind]+'已记录',old?undefined:{burst:{label:stampText,tone:kind}})
    }catch(e){setError(failure(e))}
  }
  const previewTone=oversold||(Number.isSafeInteger(profit)&&profit<0)?'warn':Number.isSafeInteger(profit)&&profit>0?'good':'info'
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
          <Field label="项目分类"><Picker label="项目分类" options={expense?[{id:'',name:'公共费用'},...book.categories]:book.categories} value={cat} onChange={c=>choose(kind,c)}/></Field>
          <Field label="业务日期"><input type="date" required max={localDate()} value={date} onChange={e=>setDate(e.target.value)}/></Field>
          {expense?<><TextField label="支出项目" value={title} set={setTitle} placeholder="如 运费、房租、包装费"/><MoneyField label="支出金额" value={price} set={setPrice}/></>:<>
            <Field label={buy?'入库商品':'商品 / 服务'} wide>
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
              {sale&&maxSellable>1&&count!==maxSellable&&<button type="button" className="quick-fill" onClick={()=>setQty(String(maxSellable))}>全部可售 ({maxSellable})</button>}
            </div>}
            <Field label={kinds[kind]+'数量'+(product?.unit?'（'+product.unit+'）':'')}>
              <div className="qty-stepper">
                <button type="button" className="step-btn" aria-label="减少数量" disabled={!validCount||count<=1} onClick={()=>stepQty(-1)}><Minus size={14}/></button>
                <input value={qty} inputMode="numeric" onFocus={e=>e.target.select()} onChange={e=>setQty(e.target.value)}/>
                <button type="button" className="step-btn" aria-label="增加数量" disabled={sale&&product?.tracked&&count>=maxSellable} onClick={()=>stepQty(1)}><Plus size={14}/></button>
              </div>
            </Field>
            <MoneyField label={sale?'销售单价':'进货单价'} value={price} set={setPrice}/>
            {sale&&!product?.tracked&&<MoneyField label="单位成本" value={cost} set={setCost}/>}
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
            <span>结算状态</span>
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
        {!expense&&<div className="preview" data-tone={previewTone}><span>{sale?'销售金额':'进货金额'} <b>{Number.isSafeInteger(amount)?money(amount,true):'—'}</b></span>
          {sale?<span>预计利润 <b className={Number.isSafeInteger(profit)?profit<0?'negative':'good':undefined}>{Number.isSafeInteger(profit)?money(profit,true):'—'}</b></span>:<span>入库后 <b>{validCount?`${stock+count} ${product?.unit||''}`:'—'}</b></span>}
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
        <ErrorText error={oversold?'库存不足，本单最多可售 '+maxSellable+' '+product?.unit:error}/>
      </div>
      <Footer close={close} disabled={!!oversold} text={old?'保存修改':buy?'确认入库':sale?'确认销售':'保存支出'}/>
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

export function Detail({book,commit,close,row:r,edit,duplicate}:{row:Row,edit:()=>void,duplicate:()=>void}&Props){
  const [confirm,setConfirm]=useState(false)
  const [error,setError]=useState('')
  const [copied,setCopied]=useState(false)
  const [payText,setPayText]=useState('')
  const sale=r.kind==='sale',expense=r.kind==='expense'
  const paidAmount=r.paid===undefined?r.total:r.paid
  const settleText=r.unpaid>0
    ? `${sale?'待收':'待付'} ${money(r.unpaid,true)}（${sale?'已收':'已付'} ${money(paidAmount,true)}）`
    : '已结清'
  const no=docNo(r)
  async function copyNo(){
    try{
      await navigator.clipboard.writeText(no)
      setCopied(true)
      setTimeout(()=>setCopied(false),1800)
    }catch{/* 无剪贴板权限时忽略 */}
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
          <button type="button" className={'doc-chip'+(copied?' copied':'')} onClick={copyNo} title="点击复制单据编号">
            <span>{no}</span>{copied?<Check size={13}/>:<Copy size={13}/>}
          </button>
        </div>
      </div>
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
  </Modal>
}
