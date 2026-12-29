import {emptyBook,shift,localDate, type Kind, type Entry, type Product} from './ledger.ts'

export function example(today=localDate()){
  const book=emptyBook()
  const product=(id:string,cat:string,name:string,spec:string,color:string,unit:string,price:number,warning:number,tracked=true)=>{
    book.products.push({id,cat,name,spec,color,unit,price:price*100,warning,tracked})
  }
  product('pro','phone','iPhone 16 Pro','256GB','原色钛金属','台',7999,3)
  product('mate','phone','华为 Mate 70 Pro','12GB + 512GB','曜石黑','台',6499,2)
  product('plus','phone','iPhone 16 Pro Max','512GB','沙漠色钛金属','台',9999,2)
  product('mi','phone','小米 15','12GB + 256GB','白色','台',4199,2)
  product('moutai','wine','飞天茅台 53°','500ml','酱香型','瓶',2499,5)
  product('wly','wine','五粮液 普五八代','52° · 500ml','浓香型','瓶',1099,6)
  product('inv','invoice','电子普通发票','技术服务','','笔',680,0,false)
  product('inv2','invoice','电子专用发票','咨询服务','','笔',880,0,false)
  product('pods','other','AirPods Pro 2','USB-C','白色','副',1499,3)
  product('care','other','设备维护服务','门店服务','','次',360,0,false)
  const costs:Record<string,number>={pro:6680,plus:8540,mate:5280,mi:3490,moutai:1970,wly:820,inv:260,inv2:360,pods:1090,care:80}
  const left:Record<string,number>={pro:6,plus:2,mate:4,mi:1,moutai:18,wly:25,pods:3}
  let seq=0
  const item=(id:string)=>book.products.find(p=>p.id===id)!
  const add=(day:number,kind:Kind,p:Product|undefined,qty:number,price:number,fees=0,title='',cat=''):Entry=>{
    const date=shift(today,day)
    const num=String(++seq).padStart(6,'0')
    const entry={id:'demo'+num,date,time:'',kind,product:p?.id??'',cat:p?.cat??cat,qty,price,cost:p&&!p.tracked?costs[p.id]*100:0,
      fees:fees*100,title,party:kind==='buy'?(p?.cat==='wine'?'恒通酒业':'明远数码'):'',note:''}
    book.entries.push(entry)
    return entry
  }
  const sold:Record<string,number>={}
  const sale=(d:number,id:string,qty:number,fees=0,discount=0)=>{
    const p=item(id)
    sold[id]=(sold[id]||0)+qty
    add(d,'sale',p,qty,p.price-discount*100,fees)
  }
  const expense=(d:number,title:string,amount:number,cat='')=>add(d,'expense',undefined,1,amount*100,0,title,cat)
  const buy=(d:number,id:string,n:number)=>add(d,'buy',item(id),n,costs[id]*100)
  const target=[5600,8100,7530,11400,14100,10000,8450,12600,17100,15800,10800,9200,12990,14300,18800,21400,15990,13300,14900,10200,7600,10800,17000,19000,16700,12500,13800,17900,21100]
  for(let d=-59;d<0;d++){
    const i=d+59
    let amount=d<-29?Math.round(target[(i*7+3)%29]*.79):target[d+29]
    const phone=['pro','mi','mate','plus','mate','mi','pro'][i%7]
    if(amount>item(phone).price/100+500 && i%6!==0){
      sale(d,phone,1,[75,25,40,120,60][i%5],(i%4)*50)
      amount-=item(phone).price/100
    }
    const wine=i%2?'moutai':'wly'
    const bottles=Math.floor(amount*(i%4===0?.42:.64)/(item(wine).price/100))
    if(bottles>0){
      sale(d,wine,bottles,10+(i*17)%55)
      amount-=bottles*item(wine).price/100
    }
    if(amount>2400&&i%3!==1){sale(d,'pods',1,15);amount-=1499}
    const service=i%3===0?'care':i%2?'inv':'inv2'
    sale(d,service,Math.max(1,Math.round(amount*100/item(service).price)))
    if(i%3===1)expense(d,'门店日常开支',100+(i*51)%380)
    if(i%5===3)expense(d,'物流运费',80+(i*23)%240,'wine')
    if(d===-53||d===-23)expense(d,'店铺租金',d===-53?2250:1800)
  }
  sale(0,'pods',1,20)
  expense(0,'快递运费',68,'phone')
  sale(0,'inv',4)
  sale(0,'moutai',5,80)
  buy(0,'mate',3)
  sale(0,'pro',1,50)
  for(const id in left){
    let remaining=sold[id]+left[id]-(id==='mate'?3:0)
    for(const d of [-7,-17,-26,-37,-47]){
      const n=book.entries.filter(e=>e.kind==='sale'&&e.product===id&&e.date>=shift(today,d)&&e.date<shift(today,d+7)).reduce((s,e)=>s+e.qty,0)
      if(n&&remaining>n){buy(d-1,id,n);remaining-=n}
    }
    if(remaining)buy(-62,id,remaining)
  }
  book.entries.sort((a,b)=>a.date.localeCompare(b.date)||(a.date===today?0:Number(b.kind==='buy')-Number(a.kind==='buy')))
  const times=new Map<string,number>()
  for(const e of book.entries){
    const i=times.get(e.date)??0
    const m=(e.date===today?460:515)+i*(e.date===today?34:60)+(i*13+9)%27
    e.time=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
    times.set(e.date,i+1)
  }
  return book
}

