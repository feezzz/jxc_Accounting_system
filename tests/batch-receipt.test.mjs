import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyBook,
  calculate,
  summary,
  unpaidSummary,
  docNo,
  searchKey,
  appendBatchEntries,
  allocateBatchPaid,
  batchRows,
  batchSummary,
  batchDocNo,
  formatReceiptText
} from '../src/ledger.ts'
import {formatRowsCsv} from '../src/storage.ts'
import {parseCsvImport} from '../src/importer.ts'

function fixture(){
  const book = emptyBook()
  book.products.push(
    {
      id: 'p1', cat: 'phone', name: 'iPhone 16 Pro', spec: '256GB', color: '原色',
      unit: '台', tracked: true, warning: 2, price: 800000
    },
    {
      id: 'p2', cat: 'other', name: 'AirPods Pro', spec: 'USB-C', color: '白色',
      unit: '盒', tracked: true, warning: 3, price: 150000
    },
    {
      id: 'svc1', cat: 'invoice', name: '延保服务', spec: '1年', color: '',
      unit: '项', tracked: false, warning: 0, price: 30000
    }
  )
  return book
}

function makeEntry(id, kind, product, cat, qty, price, extra = {}){
  return {
    id, kind, product, cat, qty, price,
    date: '2026-03-10', time: '10:00', title: '', cost: 0, fees: 0, party: '', note: '',
    ...extra
  }
}

test('appendBatchEntries + calculate 支持跨品与同品分拆合单、精确移动加权成本，并拦截同品累计超卖及非法组合单号', () => {
  const base = fixture()
  base.entries = [
    // p1 分批入库：2 台 @ 100 分 + 1 台 @ 101 分 = 3 台总值 301 分（检验尾差不残留）
    makeEntry('b1', 'buy', 'p1', 'phone', 2, 100, {date: '2026-03-01'}),
    makeEntry('b2', 'buy', 'p1', 'phone', 1, 101, {date: '2026-03-02'}),
    makeEntry('b3', 'buy', 'p2', 'other', 4, 100000, {date: '2026-03-02'})
  ]

  const batchId = 'ab12cd34-5678-90ef-1234-567890abcdef'
  const newService = {
    id: 'svc2', cat: 'invoice', name: '贴膜服务', spec: '', color: '',
    unit: '次', tracked: false, warning: 0, price: 5000
  }
  const batchEntries = [
    // 同一商品 p1 分两行卖完（1 + 2 = 3），不同单价，费用仅记首行
    makeEntry('s1', 'sale', 'p1', 'phone', 1, 200, {batchId, fees: 15, party: '张先生', note: '合单测试'}),
    makeEntry('s2', 'sale', 'p1', 'phone', 2, 180, {batchId, party: '张先生', note: '合单测试'}),
    // 跨品 AirPods Pro + 新增服务
    makeEntry('s3', 'sale', 'p2', 'other', 2, 150000, {batchId, party: '张先生', note: '合单测试'}),
    makeEntry('s4', 'sale', 'svc2', 'invoice', 1, 5000, {batchId, cost: 1000, party: '张先生', note: '合单测试'})
  ]

  const origEntryCount = base.entries.length
  const origProdCount = base.products.length
  const next = appendBatchEntries(base, batchEntries, [newService])

  // 不可变性 & version=1 保持不变
  assert.equal(base.entries.length, origEntryCount)
  assert.equal(base.products.length, origProdCount)
  assert.equal(next.version, 1)

  const ledger = calculate(next, '2026-03-31')
  const byId = new Map(ledger.rows.map(r => [r.id, r]))

  // p1 分拆销售移动加权平均：首行 1 台成本 100 分，次行 2 台带走全部剩余 201 分
  assert.equal(byId.get('s1').cogs, 100)
  assert.equal(byId.get('s2').cogs, 201)
  assert.equal(ledger.byId.get('p1').qty, 0)
  assert.equal(ledger.byId.get('p1').value, 0)
  assert.equal(ledger.byId.get('p2').qty, 2)
  assert.equal(ledger.byId.get('p2').value, 200000)

  const group = batchRows(ledger.rows, byId.get('s2'))
  assert.equal(group.length, 4)
  const bSum = batchSummary(group)
  // total = 200 + 360 + 300000 + 5000 = 305560
  // cogs  = 100 + 201 + 200000 + 1000 = 201301
  // fees  = 15
  // profit = 305560 - 201301 - 15 = 104244
  assert.deepEqual(bSum, {
    total: 305560,
    cogs: 201301,
    fees: 15,
    profit: 104244,
    paid: 305560,
    unpaid: 0,
    qty: 6,
    count: 4
  })

  // summary(rows) 保持既有 6 键返回结构不变
  const s = summary(ledger.rows)
  assert.deepEqual(Object.keys(s).sort(), ['buys', 'costs', 'count', 'fees', 'profit', 'sales'])
  assert.equal(s.sales, 305560)
  assert.equal(s.costs, 201301)
  assert.equal(s.fees, 15)
  assert.equal(s.profit, 104244)

  // 同品跨行累计超卖必须被拦截（现存 3 台，两行分别卖 2 + 2 = 4）
  const oversoldBook = appendBatchEntries(base, [
    makeEntry('o1', 'sale', 'p1', 'phone', 2, 200, {batchId: 'over-001'}),
    makeEntry('o2', 'sale', 'p1', 'phone', 2, 200, {batchId: 'over-001'})
  ])
  assert.throws(() => calculate(oversoldBook, '2026-03-31'), /仅有 1台/)

  // 非法 batchId 必须被 calculate 拦截
  for(const badId of ['', 'bad/id', 'has space', 'x'.repeat(81)]){
    const badBook = appendBatchEntries(base, [
      makeEntry('bad', 'sale', 'p1', 'phone', 1, 200, {batchId: badId})
    ])
    assert.throws(() => calculate(badBook, '2026-03-31'), /组合单号无效/)
  }
})

test('allocateBatchPaid 全额、部分瀑布分摊、零付款及非法入参校验均精确无尾差', () => {
  // 全额结清 -> 全 undefined
  assert.deepEqual(allocateBatchPaid([1000, 2000, 500], 3500), [undefined, undefined, undefined])

  // 零付款 -> 正金额行全 0；0 元行视为已覆盖(undefined)
  assert.deepEqual(allocateBatchPaid([1000, 2000], 0), [0, 0])
  assert.deepEqual(allocateBatchPaid([0, 1000], 0), [undefined, 0])

  // 部分付款瀑布分摊 & 不变量 sum(unpaid) === sum(totals) - paidCents
  const totals = [1000, 2000, 500]
  const cases = [1, 999, 1000, 1500, 2999, 3000, 3499]
  for(const paid of cases){
    const alloc = allocateBatchPaid(totals, paid)
    let unpaidSum = 0
    alloc.forEach((p, i) => {
      if(p === undefined) return
      assert.equal(Number.isSafeInteger(p), true)
      assert.ok(p >= 0 && p < totals[i], `line ${i} paid=${p} out of [0, ${totals[i]})`)
      unpaidSum += totals[i] - p
    })
    assert.equal(unpaidSum, 3500 - paid)
  }
  assert.deepEqual(allocateBatchPaid([1000, 2000, 500], 1500), [undefined, 500, 0])
  assert.deepEqual(allocateBatchPaid([1000, 2000, 500], 1000), [undefined, 0, 0])

  // 非法/超额已结金额必须抛错
  assert.throws(() => allocateBatchPaid([1000, 2000], -1), /非负整数/)
  assert.throws(() => allocateBatchPaid([1000, 2000], 100.5), /非负整数/)
  assert.throws(() => allocateBatchPaid([1000, 2000], Number.NaN), /非负整数/)
  assert.throws(() => allocateBatchPaid([1000, 2000], 3001), /不能大于单据总额/)
  assert.throws(() => allocateBatchPaid([-100, 200], 50), /单据金额无效/)
})

test('batchRows、batchSummary、batchDocNo 与 formatReceiptText 覆盖单品、合单赊账与支出凭单', () => {
  const book = fixture()
  const batchId = 'a1b2c3d4-0000-0000-0000-000000000001'
  const paidAlloc = allocateBatchPaid([800000, 300000], 500000) // [500000, 0]
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 2, 600000, {date: '2026-03-01', time: '09:00', party: '明远数码'}),
    makeEntry('b2', 'buy', 'p2', 'other', 5, 100000, {date: '2026-03-01', time: '09:05', party: '明远数码'}),
    makeEntry('s1', 'sale', 'p1', 'phone', 1, 800000, {
      date: '2026-03-10', time: '14:30', batchId, fees: 5000, paid: paidAlloc[0], party: '张先生', note: '顺丰包邮'
    }),
    makeEntry('s2', 'sale', 'p2', 'other', 2, 150000, {
      date: '2026-03-10', time: '14:30', batchId, paid: paidAlloc[1], party: '张先生', note: '顺丰包邮'
    }),
    makeEntry('e1', 'expense', '', '', 1, 200000, {
      date: '2026-03-12', time: '18:00', title: '店铺月租', party: '物业公司'
    })
  ]

  const {rows} = calculate(book, '2026-03-31')
  const byId = new Map(rows.map(r => [r.id, r]))

  // 1. 单品进货单
  const buyRow = byId.get('b1')
  assert.deepEqual(batchRows(rows, buyRow).map(r => r.id), ['b1'])
  assert.equal(batchDocNo([buyRow]), docNo(buyRow))
  const buyReceipt = formatReceiptText(book, [buyRow])
  assert.match(buyReceipt, /【盈记进销存 · 进货单】/)
  assert.ok(buyReceipt.includes(`单号：${docNo(buyRow)}`))
  assert.ok(buyReceipt.includes('日期：2026-03-01 09:00'))
  assert.ok(buyReceipt.includes('供应商：明远数码'))
  assert.ok(buyReceipt.includes('1. iPhone 16 Pro / 256GB · 原色 × 2台 @ ¥6,000.00 = ¥12,000.00'))
  assert.ok(buyReceipt.includes('单据总额：¥12,000.00'))
  assert.ok(buyReceipt.includes('结算状态：已结清'))
  assert.ok(!buyReceipt.includes('额外开支：'))
  assert.ok(!buyReceipt.includes('备注：'))

  // 2. 合单赊账销售（带费用、客户、备注）
  const saleGroup = batchRows(rows, byId.get('s1'))
  assert.deepEqual(saleGroup.map(r => r.id), ['s1', 's2'])
  assert.equal(batchDocNo(saleGroup), 'ZH-A1B2C3')
  // 当 rows 中缺少其他兄弟行时优雅降级为单行且使用单行编号
  assert.deepEqual(batchRows([], byId.get('s1')).map(r => r.id), ['s1'])
  assert.equal(batchDocNo([byId.get('s1')]), docNo(byId.get('s1')))
  // searchKey 支持通过合单号检索
  assert.ok(searchKey(byId.get('s1')).includes('zh-a1b2c3'))

  const sum = batchSummary(saleGroup)
  assert.deepEqual(sum, {
    total: 1100000,
    cogs: 800000,
    fees: 5000,
    profit: 295000,
    paid: 500000,
    unpaid: 600000,
    qty: 3,
    count: 2
  })

  const saleReceipt = formatReceiptText(book, saleGroup)
  assert.match(saleReceipt, /【盈记进销存 · 销售清单】/)
  assert.ok(saleReceipt.includes('单号：ZH-A1B2C3'))
  assert.ok(saleReceipt.includes('日期：2026-03-10 14:30'))
  assert.ok(saleReceipt.includes('客户：张先生'))
  assert.ok(saleReceipt.includes('1. iPhone 16 Pro / 256GB · 原色 × 1台 @ ¥8,000.00 = ¥8,000.00'))
  assert.ok(saleReceipt.includes('2. AirPods Pro / USB-C · 白色 × 2盒 @ ¥1,500.00 = ¥3,000.00'))
  assert.ok(saleReceipt.includes('单据总额：¥11,000.00（共 2 项）'))
  assert.ok(saleReceipt.includes('额外开支：¥50.00'))
  assert.ok(saleReceipt.includes('结算状态：已结 ¥5,000.00 / 待收 ¥6,000.00'))
  assert.ok(saleReceipt.includes('备注：顺丰包邮'))

  // 3. 支出凭单
  const expRow = byId.get('e1')
  const expReceipt = formatReceiptText(book, [expRow])
  assert.match(expReceipt, /【盈记进销存 · 支出凭单】/)
  assert.ok(expReceipt.includes(`单号：${docNo(expRow)}`))
  assert.ok(expReceipt.includes('收款方：物业公司'))
  assert.ok(expReceipt.includes('1. 店铺月租（公共费用） = ¥2,000.00'))
  assert.ok(expReceipt.includes('单据总额：¥2,000.00'))
  assert.ok(expReceipt.includes('结算状态：已结清'))
})

test('formatRowsCsv -> parseCsvImport 无损回环保留 batchId、paid、summary 与 unpaidSummary，并支持别名与非法校验', () => {
  const today = '2026-03-31'
  const book = fixture()
  const batchId = 'f0e1d2c3-4444-5555-6666-777788889999'
  const alloc = allocateBatchPaid([800000, 300000], 950000) // [undefined, 150000]
  book.entries = [
    makeEntry('b1', 'buy', 'p1', 'phone', 3, 600000, {date: '2026-03-01', time: '09:00', party: '明远数码'}),
    makeEntry('b2', 'buy', 'p2', 'other', 5, 100000, {date: '2026-03-01', time: '09:10', party: '明远数码'}),
    makeEntry('s1', 'sale', 'p1', 'phone', 1, 800000, {
      date: '2026-03-05', time: '14:00', batchId, fees: 3000, party: '李总', note: '合单导出测试',
      ...(alloc[0] !== undefined ? {paid: alloc[0]} : {})
    }),
    makeEntry('s2', 'sale', 'p2', 'other', 2, 150000, {
      date: '2026-03-05', time: '14:00', batchId, party: '李总', note: '合单导出测试',
      ...(alloc[1] !== undefined ? {paid: alloc[1]} : {})
    }),
    makeEntry('s3', 'sale', 'p1', 'phone', 1, 790000, {
      date: '2026-03-08', time: '16:20', party: '散客'
    })
  ]

  const origLedger = calculate(book, today)

  for(const exportedRows of [origLedger.rows, [...origLedger.rows].reverse()]){
    const csv = formatRowsCsv(book, exportedRows)
    const res = parseCsvImport(csv, emptyBook(), 'replace', today)
    assert.equal(res.ok, true, JSON.stringify(res.errors))
    const reLedger = calculate(res.book, today)

    assert.deepEqual(summary(reLedger.rows), summary(origLedger.rows))
    assert.deepEqual(unpaidSummary(reLedger.rows), unpaidSummary(origLedger.rows))

    const batched = reLedger.rows.filter(r => r.batchId === batchId)
    assert.equal(batched.length, 2)
    assert.deepEqual(
      batchSummary(batched),
      batchSummary(origLedger.rows.filter(r => r.batchId === batchId))
    )
    const solo = reLedger.rows.find(r => r.party === '散客')
    assert.equal(solo.batchId, undefined)
  }

  // 测试表头别名「合单号」与前导公式转义撇号还原
  const aliasCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价,合单号',
    "进货,2026-03-01,手机,测试机,2,1000,'-BATCH_01",
    "进货,2026-03-01,酒水,测试酒,3,200,'-BATCH_01"
  ].join('\n')
  const aliasRes = parseCsvImport(aliasCsv, emptyBook(), 'replace', today)
  assert.equal(aliasRes.ok, true, JSON.stringify(aliasRes.errors))
  assert.deepEqual(aliasRes.book.entries.map(e => e.batchId), ['-BATCH_01', '-BATCH_01'])

  // 非法组合单号字符返回精准行号错误
  const invalidBatchCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价,组合单号',
    '进货,2026-03-01,手机,测试机,1,1000,bad/batch'
  ].join('\n')
  const invalidRes = parseCsvImport(invalidBatchCsv, emptyBook(), 'replace', today)
  assert.equal(invalidRes.ok, false)
  assert.equal(invalidRes.errors[0].row, 2)
  assert.match(invalidRes.errors[0].message, /组合单号/)
})
