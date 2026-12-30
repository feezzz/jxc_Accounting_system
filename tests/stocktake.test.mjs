import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyBook, calculate, summary, buildStockAdjustment} from '../src/ledger.ts'

function fixture(){
  const book = emptyBook()
  book.products.push(
    {
      id: 'p1', cat: 'phone', name: 'iPhone 16 Pro', spec: '256GB', color: '原色',
      unit: '台', tracked: true, warning: 2, price: 800000
    },
    {
      id: 'p2', cat: 'wine', name: '飞天茅台 53°', spec: '500ml', color: '酱香型',
      unit: '瓶', tracked: true, warning: 3, price: 249900
    },
    {
      id: 'svc1', cat: 'invoice', name: '技术服务', spec: '', color: '',
      unit: '笔', tracked: false, warning: 0, price: 50000
    }
  )
  return book
}

function makeEntry(id, kind, product, cat, qty, price, extra = {}){
  return {
    id, kind, product, cat, qty, price,
    date: '2026-03-01', time: '10:00', title: '', cost: 0, fees: 0, party: '', note: '',
    ...extra
  }
}

test('盘盈 (+delta) 保持移动加权平均成本、更新库存数量、不影响利润并标记 [盘点盘盈]', () => {
  const today = '2026-03-20'
  const book = fixture()
  // 2 台 @ 6000 + 2 台 @ 6400 => 4 台，总值 24800 元，均价 6200 元 (620000 分)
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 2, 600000, {date: '2026-03-01', time: '09:00'}),
    makeEntry('b2', 'buy', 'p1', 'phone', 2, 640000, {date: '2026-03-05', time: '11:00'})
  ]
  const origEntryCount = book.entries.length
  const beforeProfit = summary(calculate(book, today).rows).profit

  const res = buildStockAdjustment(book, 'p1', 6, '2026-03-10', '仓库复核多出2台', '18:00', today)

  // 不可变性与 version=1、summary 6 键保持不变
  assert.equal(book.entries.length, origEntryCount)
  assert.equal(res.book.version, 1)
  assert.equal(res.delta, 2)
  assert.equal(res.unitCost, 620000)
  assert.equal(res.profitImpact, 0)
  assert.equal(res.entry.kind, 'buy')
  assert.equal(res.entry.qty, 2)
  assert.equal(res.entry.price, 620000)
  assert.equal(res.entry.party, '库存盘点')
  assert.equal(res.entry.note, '[盘点盘盈] 仓库复核多出2台')

  const nextLedger = calculate(res.book, today)
  const stock = nextLedger.byId.get('p1')
  assert.equal(stock.qty, 6)
  assert.equal(stock.value, 6 * 620000)
  assert.equal(Math.round(stock.value / stock.qty), 620000)

  const sum = summary(nextLedger.rows)
  assert.deepEqual(Object.keys(sum).sort(), ['buys', 'costs', 'count', 'fees', 'profit', 'sales'])
  assert.equal(sum.profit, beforeProfit)

  // 留空备注使用默认 [盘点盘盈] 说明
  const defaultNoteRes = buildStockAdjustment(res.book, 'p1', 7, '2026-03-11', '   ', '18:30', today)
  assert.equal(defaultNoteRes.entry.note, '[盘点盘盈] 实盘校准入库')
})

test('零库存盘盈时依次回退至最近进价 lastBuy 或参考售价 item.price', () => {
  const today = '2026-03-20'
  const book = fixture()
  // p1 有进货并已售空（lastBuy = 580000）；p2 从未进货（fallback 到 item.price = 249900）
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 1, 580000, {date: '2026-03-01'}),
    makeEntry('s1', 'sale', 'p1', 'phone', 1, 799900, {date: '2026-03-02'})
  ]

  const resFromLastBuy = buildStockAdjustment(book, 'p1', 2, '2026-03-10', '', '10:00', today)
  assert.equal(resFromLastBuy.delta, 2)
  assert.equal(resFromLastBuy.unitCost, 580000)
  assert.equal(resFromLastBuy.entry.price, 580000)
  assert.equal(resFromLastBuy.profitImpact, 0)
  assert.equal(calculate(resFromLastBuy.book, today).byId.get('p1').value, 1160000)

  const resFromItemPrice = buildStockAdjustment(book, 'p2', 3, '2026-03-10', '期初漏记', '10:05', today)
  assert.equal(resFromItemPrice.delta, 3)
  assert.equal(resFromItemPrice.unitCost, 249900)
  assert.equal(resFromItemPrice.entry.price, 249900)
  assert.equal(resFromItemPrice.entry.note, '[盘点盘盈] 期初漏记')
  assert.equal(calculate(resFromItemPrice.book, today).byId.get('p2').value, 3 * 249900)
})

test('盘亏 (-delta) 按移动加权平均核销成本计入利润扣减、保持剩余均价并保留最近售价', () => {
  const today = '2026-03-20'
  const book = fixture()
  // 2 台 @ 6000 + 3 台 @ 6500 => 5 台，总值 31500 元，均价 6300 元 (630000 分)
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 2, 600000, {date: '2026-03-01'}),
    makeEntry('b2', 'buy', 'p1', 'phone', 3, 650000, {date: '2026-03-03'}),
    makeEntry('s1', 'sale', 'p1', 'phone', 1, 820000, {date: '2026-03-05'}) // 剩 4 台 @ 630000，lastPrice = 820000
  ]
  const beforeLedger = calculate(book, today)
  const beforeProfit = summary(beforeLedger.rows).profit // 820000 - 630000 = 190000

  const res = buildStockAdjustment(book, 'p1', 2, '2026-03-10', '展示机摔损2台', '15:00', today)
  assert.equal(res.delta, -2)
  assert.equal(res.unitCost, 630000)
  assert.equal(res.entry.kind, 'sale')
  assert.equal(res.entry.qty, 2)
  assert.equal(res.entry.price, 0)
  assert.equal(res.entry.party, '库存盘点')
  assert.equal(res.entry.note, '[盘点损耗] 展示机摔损2台')
  assert.equal(res.row.cogs, 1260000)
  assert.equal(res.profitImpact, -1260000)

  const nextLedger = calculate(res.book, today)
  const stock = nextLedger.byId.get('p1')
  assert.equal(stock.qty, 2)
  assert.equal(stock.value, 1260000)
  assert.equal(stock.value / stock.qty, 630000)
  assert.equal(stock.lastPrice, 820000, '零元损耗出库不应覆盖商品最近售价')
  assert.equal(summary(nextLedger.rows).profit, beforeProfit - 1260000)
})

test('全额核销 (actualQty = 0) 清零库存数量与库存总值且零尾差残留', () => {
  const today = '2026-03-20'
  const book = fixture()
  // 2 瓶 @ 100 分 + 1 瓶 @ 101 分 => 3 瓶总值 301 分（不能整除 3，用于校验尾差）
  book.entries = [
    makeEntry('b1', 'buy', 'p2', 'wine', 2, 100, {date: '2026-03-01'}),
    makeEntry('b2', 'buy', 'p2', 'wine', 1, 101, {date: '2026-03-02'})
  ]

  const res = buildStockAdjustment(book, 'p2', 0, '2026-03-10', '', '19:00', today)
  assert.equal(res.delta, -3)
  assert.equal(res.entry.note, '[盘点损耗] 实盘损耗出库')
  assert.equal(res.row.cogs, 301)
  assert.equal(res.profitImpact, -301)

  const nextLedger = calculate(res.book, today)
  const stock = nextLedger.byId.get('p2')
  assert.equal(stock.qty, 0)
  assert.equal(stock.value, 0)
  assert.equal(nextLedger.rows.at(-1).value, 0)
})

test('回溯日期盘亏若会导致后续销售出现负库存则精准拒绝，合法回溯盘点则正常生效', () => {
  const today = '2026-03-20'
  const book = fixture()
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 5, 600000, {date: '2026-03-01'}),
    makeEntry('s1', 'sale', 'p1', 'phone', 4, 800000, {date: '2026-03-10'})
  ]

  // 3月5日账面5台，若盘点为2台（损耗3台），则3月10日销售4台时仅剩2台 -> 必须拦截
  assert.throws(
    () => buildStockAdjustment(book, 'p1', 2, '2026-03-05', '回溯损耗过多', '10:00', today),
    /仅有 2台 可售/
  )

  // 3月5日盘点为4台（损耗1台），3月10日销售4台后剩余0台 -> 合法通过
  const okRes = buildStockAdjustment(book, 'p1', 4, '2026-03-05', '回溯损耗1台', '10:00', today)
  assert.equal(okRes.delta, -1)
  assert.equal(okRes.profitImpact, -600000)
  const nextLedger = calculate(okRes.book, today)
  assert.equal(nextLedger.byId.get('p1').qty, 0)
  assert.equal(nextLedger.byId.get('p1').value, 0)
})

test('校验拦截：账实相符、负数/小数数量、服务项目、未知商品与未来日期均抛友好错误', () => {
  const today = '2026-03-20'
  const book = fixture()
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 3, 600000, {date: '2026-03-01'})
  ]

  assert.throws(
    () => buildStockAdjustment(book, 'p1', 3, '2026-03-10', '', '10:00', today),
    /实盘数量与账面库存一致，无需校准/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'p1', -1, '2026-03-10', '', '10:00', today),
    /实盘数量/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'p1', 2.5, '2026-03-10', '', '10:00', today),
    /实盘数量/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'p1', 1000000, '2026-03-10', '', '10:00', today),
    /实盘数量/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'svc1', 1, '2026-03-10', '', '10:00', today),
    /服务项目/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'missing-id', 1, '2026-03-10', '', '10:00', today),
    /商品不存在/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'p1', 2, '2026-03-21', '', '10:00', today),
    /盘点日期/
  )
  assert.throws(
    () => buildStockAdjustment(book, 'p1', 2, '2026-02-30', '', '10:00', today),
    /盘点日期/
  )
})
