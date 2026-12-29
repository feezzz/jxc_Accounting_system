import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyBook, calculate, summary, cents, replaceEntry} from '../src/ledger.ts'
import {example} from '../src/demo.ts'

function fixture(){
  const book=emptyBook()
  const item={id:'p1',name:'手机 A',cat:'phone',spec:'512GB',color:'蓝色',unit:'台',tracked:true,warning:1,price:400000}
  book.products.push(item)
  return book
}
function entry(id,kind,qty,price,props={}){
  return {id,kind,qty,price,cat:'phone',product:'p1',date:'2025-10-03',time:'10:10',
    title:'',cost:0,fees:0,note:'',party:'',...props}
}
test('同一规格分批入库，销售仅扣已售成本，整单费用只扣一次',()=>{
  const b=fixture()
  b.entries=[
    entry('a','buy',2,380000,{fees:3000}),entry('b','buy',1,410000),
    entry('c','sale',2,480000,{fees:8000}),entry('d','expense',1,12000,{product:'',cat:'',title:'仓储'})]
  const {rows,stocks:[s]}=calculate(b)
  assert.deepEqual(summary(rows),{buys:1170000,sales:960000,costs:780000,fees:23000,profit:157000,count:1})
  assert.equal(s.qty,1)
  assert.equal(s.value,390000)
  const edited=replaceEntry(b,{...b.entries[0],price:350000})
  assert.equal(summary(calculate(edited).rows).profit,197000)
  assert.throws(()=>calculate({...b,entries:b.entries.slice(1)}),/仅有 1台/)
})
test('不同颜色库存独立，补录也不能造成历史负库存',()=>{
  const b=fixture()
  b.products.push({...b.products[0],id:'p2',color:'黑色'})
  b.entries=[entry('a','buy',2,400000),entry('b','sale',1,450000,{product:'p2'})]
  assert.throws(()=>calculate(b),/仅有 0台/)
  b.entries.push(entry('c','buy',1,390000,{date:'2025-10-02',product:'p2'}))
  const l=calculate(b)
  assert.equal(l.byId.get('p1').qty,2)
  assert.equal(l.byId.get('p2').qty,0)
  assert.equal(summary(l.rows).profit,60000)
  assert.throws(()=>calculate(replaceEntry(b,{...b.entries[2],date:'2025-10-04'})),/仅有 0台/)
})
test('拆分销售的成本分摊到分，尾差不残留',()=>{
  const b=fixture()
  b.entries=[entry('a','buy',2,100),entry('b','buy',1,101),
    ...['c','d','e'].map(id=>entry(id,'sale',1,150))]
  const {rows,stocks:[s]}=calculate(b)
  assert.equal(summary(rows).costs,301)
  assert.equal(summary(rows).profit,149)
  assert.equal(s.value,0)
  assert.equal(rows.at(-1).value,0)
})
test('电子发票项目可直接登记服务收入和单位成本',()=>{
  const b=fixture()
  b.products.push({...b.products[0],id:'s',cat:'invoice',name:'技术服务',tracked:false})
  b.entries=[entry('a','sale',2,cents('259.99'),{cat:'invoice',product:'s',cost:cents('100.25'),fees:200})]
  const {rows,stocks}=calculate(b)
  assert.equal(summary(rows).profit,31748)
  assert.equal(stocks[1].qty,0)
  assert.equal(rows[0].value,0)
  assert.throws(()=>cents('0.001'))
  assert.throws(()=>calculate({...b,entries:[{...b.entries[0],qty:-1}]}))
})
test('演示账本跨年、跨月可用，序列化后利润与库存相符',()=>{
  const b=example('2025-01-02')
  const {stocks,rows}=calculate(JSON.parse(JSON.stringify(b)))
  assert.equal(stocks.filter(s=>s.item.tracked&&s.qty<=s.item.warning).length,3)
  const s=summary(rows)
  const value=stocks.reduce((sum,i)=>sum+i.value,0)
  const serviceCost=rows.filter(r=>r.item&&!r.item.tracked).reduce((sum,i)=>sum+i.cogs,0)
  assert.equal(s.buys-s.costs+serviceCost,value)
  assert.equal(s.sales-s.costs-s.fees,s.profit)
})

