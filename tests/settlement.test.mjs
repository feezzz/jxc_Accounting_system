import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyBook,
  calculate,
  summary,
  unpaidSummary,
  partyStatements,
  monthEnd,
  monthRange
} from '../src/ledger.ts'
import {formatRowsCsv, formatPartiesCsv} from '../src/storage.ts'
import {parseCsvImport, parseCsvMatrix} from '../src/importer.ts'

function fixture(){
  const book = emptyBook()
  book.products.push({
    id: 'p1', cat: 'phone', name: 'iPhone 16 Pro', spec: '256GB', color: '原色',
    unit: '台', tracked: true, warning: 2, price: 800000
  })
  return book
}

function makeEntry(id, kind, qty, price, extra = {}){
  return {
    id, kind, qty, price, cat: 'phone', product: 'p1',
    date: '2026-03-10', time: '10:00', title: '', cost: 0, fees: 0, party: '', note: '',
    ...extra
  }
}

test('历史无 paid 字段的单据默认已结清（unpaid === 0）且不破坏 summary 返回结构', () => {
  const book = fixture()
  book.entries = [
    makeEntry('b1', 'buy', 2, 600000, {party: '明远数码'}),
    makeEntry('s1', 'sale', 1, 800000, {party: '张先生', fees: 5000}),
    makeEntry('e1', 'expense', 1, 20000, {product: '', cat: '', title: '快递月结', party: '顺丰'})
  ]
  const {rows} = calculate(book, '2026-03-31')
  assert.deepEqual(rows.map(r => r.unpaid), [0, 0, 0])
  assert.deepEqual(unpaidSummary(rows), {receivable: 0, payable: 0, count: 0})
  assert.deepEqual(summary(rows), {
    sales: 800000,
    costs: 600000,
    fees: 25000,
    buys: 1200000,
    count: 1,
    profit: 175000
  })
})

test('部分回款与全额赊账的销售/进货/支出精确计算 unpaid 与 unpaidSummary，并拦截非法已结金额', () => {
  const book = fixture()
  book.entries = [
    makeEntry('b1', 'buy', 5, 600000, {party: '明远数码', paid: 1000000}), // total 3000000, unpaid 2000000
    makeEntry('s1', 'sale', 2, 800000, {party: '张先生', paid: 500000}),   // total 1600000, unpaid 1100000
    makeEntry('s2', 'sale', 1, 800000, {party: '李总', paid: 0}),          // total 800000, unpaid 800000
    makeEntry('s3', 'sale', 1, 800000, {party: '王女士'}),                 // settled, unpaid 0
    makeEntry('e1', 'expense', 1, 300000, {product: '', cat: '', title: '房租', party: '物业', paid: 100000}) // unpaid 200000
  ]
  const {rows} = calculate(book, '2026-03-31')
  const byId = new Map(rows.map(r => [r.id, r]))
  assert.equal(byId.get('b1').unpaid, 2000000)
  assert.equal(byId.get('s1').unpaid, 1100000)
  assert.equal(byId.get('s2').unpaid, 800000)
  assert.equal(byId.get('s3').unpaid, 0)
  assert.equal(byId.get('e1').unpaid, 200000)
  assert.deepEqual(unpaidSummary(rows), {
    receivable: 1900000,
    payable: 2200000,
    count: 4
  })

  // paid > total 必须报错
  assert.throws(
    () => calculate({...book, entries: [makeEntry('bad1', 'buy', 1, 10000, {paid: 10001})]}, '2026-03-31'),
    /已结金额不能大于单据金额/
  )
  // 负数或非整数 paid 必须报错
  assert.throws(
    () => calculate({...book, entries: [makeEntry('bad2', 'buy', 1, 10000, {paid: -1})]}, '2026-03-31'),
    /已结金额不能大于单据金额/
  )
  assert.throws(
    () => calculate({...book, entries: [makeEntry('bad3', 'buy', 1, 10000, {paid: 100.5})]}, '2026-03-31'),
    /已结金额不能大于单据金额/
  )
})

test('partyStatements 正确归集客户/供应商/双向往来、计算利润与欠款，并按欠款降序再按交易额降序排列', () => {
  const book = fixture()
  book.entries = [
    makeEntry('b1', 'buy', 5, 600000, {date: '2026-03-01', party: '明远数码', fees: 5000}),               // 3000000 buy, settled
    makeEntry('b2', 'buy', 2, 600000, {date: '2026-03-05', party: '  恒通贸易 ', paid: 700000}),           // 1200000 buy, payable 500000
    makeEntry('s1', 'sale', 1, 800000, {date: '2026-03-06', party: '恒通贸易', paid: 600000}),             // 800000 sale, receivable 200000 -> mixed!
    makeEntry('s2', 'sale', 2, 800000, {date: '2026-03-08', party: '大客户A', fees: 10000}),               // 1600000 sale, settled
    makeEntry('s3', 'sale', 1, 800000, {date: '2026-03-09', party: '赊账客户B', paid: 200000}),            // 800000 sale, receivable 600000
    makeEntry('s4', 'sale', 1, 800000, {date: '2026-03-10', party: '   '}),                                // 空白往来方应被忽略
    makeEntry('e1', 'expense', 1, 150000, {date: '2026-03-12', product: '', cat: '', title: '物业费', party: '顺丰物业'}) // supplier
  ]
  const {rows} = calculate(book, '2026-03-31')
  const list = partyStatements(rows)

  // 排序：恒通贸易(欠700000) > 赊账客户B(欠600000) > 明远数码(欠0,流水3000000) > 大客户A(欠0,流水1600000) > 顺丰物业(欠0,流水150000)
  assert.deepEqual(list.map(s => s.party), ['恒通贸易', '赊账客户B', '明远数码', '大客户A', '顺丰物业'])

  const mixed = list[0]
  assert.deepEqual(mixed, {
    party: '恒通贸易',
    role: 'mixed',
    orderCount: 2,
    sales: 800000,
    buys: 1200000,
    expenses: 0,
    profit: 200000, // sale 800000 - cogs 600000
    receivable: 200000,
    payable: 500000,
    lastDate: '2026-03-06'
  })

  const creditCust = list[1]
  assert.equal(creditCust.role, 'customer')
  assert.equal(creditCust.receivable, 600000)
  assert.equal(creditCust.payable, 0)
  assert.equal(creditCust.profit, 200000)

  const supplier = list[2]
  assert.equal(supplier.role, 'supplier')
  assert.equal(supplier.buys, 3000000)
  assert.equal(supplier.profit, -5000)

  const bigCust = list[3]
  assert.equal(bigCust.role, 'customer')
  assert.equal(bigCust.sales, 1600000)
  assert.equal(bigCust.profit, 390000) // 1600000 - 1200000 - 10000

  const expSupplier = list[4]
  assert.equal(expSupplier.role, 'supplier')
  assert.equal(expSupplier.expenses, 150000)
  assert.equal(expSupplier.profit, -150000)
})

test('monthEnd 与 monthRange 精确处理闰年、平年及跨年区间', () => {
  assert.equal(monthEnd('2024-02'), '2024-02-29')
  assert.equal(monthEnd('2026-02'), '2026-02-28')
  assert.equal(monthEnd('2000-02'), '2000-02-29')
  assert.equal(monthEnd('1900-02'), '1900-02-28')
  assert.equal(monthEnd('2026-04'), '2026-04-30')
  assert.equal(monthEnd('2026-12'), '2026-12-31')

  assert.deepEqual(monthRange('2025-11-15', '2026-02-03'), ['2025-11', '2025-12', '2026-01', '2026-02'])
  assert.deepEqual(monthRange('2024-01-31', '2024-03-01'), ['2024-01', '2024-02', '2024-03'])
  assert.deepEqual(monthRange('2026-05-05', '2026-05-20'), ['2026-05'])
  assert.deepEqual(monthRange('2026-06-01', '2026-05-01'), [])
})

test('formatRowsCsv 导出含欠款与已结清流水后再导入可无损回环，且支持别名与越界拦截', () => {
  const today = '2026-03-31'
  const book = fixture()
  book.entries = [
    makeEntry('b1', 'buy', 3, 600000, {date: '2026-03-01', time: '09:00', party: '明远数码', paid: 0}),
    makeEntry('s1', 'sale', 1, 800000, {date: '2026-03-02', time: '10:00', party: '赊账客户', paid: 250050}),
    makeEntry('s2', 'sale', 1, 800000, {date: '2026-03-03', time: '11:00', party: '现结客户'}),
    makeEntry('e1', 'expense', 1, 50000, {date: '2026-03-04', time: '12:00', product: '', cat: '', title: '物流月结', party: '顺丰', paid: 10000})
  ]
  const origLedger = calculate(book, today)

  for(const exportedRows of [origLedger.rows, [...origLedger.rows].reverse()]){
    const csv = formatRowsCsv(book, exportedRows)
    const imported = parseCsvImport(csv, emptyBook(), 'replace', today)
    assert.equal(imported.ok, true, JSON.stringify(imported.errors))
    const reLedger = calculate(imported.book, today)

    assert.deepEqual(summary(reLedger.rows), summary(origLedger.rows))
    assert.deepEqual(unpaidSummary(reLedger.rows), unpaidSummary(origLedger.rows))
    assert.deepEqual(partyStatements(reLedger.rows), partyStatements(origLedger.rows))

    const byParty = new Map(reLedger.rows.map(r => [r.party, r]))
    assert.equal(byParty.get('明远数码').paid, 0)
    assert.equal(byParty.get('明远数码').unpaid, 1800000)
    assert.equal(byParty.get('赊账客户').paid, 250050)
    assert.equal(byParty.get('赊账客户').unpaid, 549950)
    assert.equal(byParty.get('现结客户').paid, undefined)
    assert.equal(byParty.get('现结客户').unpaid, 0)
    assert.equal(byParty.get('顺丰').paid, 10000)
    assert.equal(byParty.get('顺丰').unpaid, 40000)
  }

  // 测试别名「已收金额」以及超额已结金额行级报错
  const aliasCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价,已收金额,往来方',
    '进货,2026-03-01,手机,测试机,2,1000,,供应商A',
    '销售,2026-03-02,手机,测试机,1,1500,¥500.00,客户A'
  ].join('\n')
  const aliasRes = parseCsvImport(aliasCsv, emptyBook(), 'replace', today)
  assert.equal(aliasRes.ok, true, JSON.stringify(aliasRes.errors))
  const aliasLedger = calculate(aliasRes.book, today)
  assert.deepEqual(unpaidSummary(aliasLedger.rows), {receivable: 100000, payable: 0, count: 1})

  const overPaidCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价,已结金额',
    '进货,2026-03-01,手机,测试机,1,1000,1200'
  ].join('\n')
  const overRes = parseCsvImport(overPaidCsv, emptyBook(), 'replace', today)
  assert.equal(overRes.ok, false)
  assert.equal(overRes.errors[0].row, 2)
  assert.match(overRes.errors[0].message, /不能大于单据金额/)

  // 测试对账单 CSV 导出格式与公式防注入
  const statements = partyStatements(origLedger.rows)
  const partiesCsv = formatPartiesCsv([
    ...statements,
    {party: '=SUM(A1)', role: 'customer', orderCount: 1, sales: 10000, buys: 0, expenses: 0, profit: 2000, receivable: 5000, payable: 0, lastDate: '2026-03-05'}
  ])
  assert.equal(partiesCsv.startsWith('\uFEFF'), true)
  const matrix = parseCsvMatrix(partiesCsv)
  assert.equal(matrix.rows[0].cells[0], '往来方')
  assert.equal(matrix.rows.at(-1).cells[0], "'=SUM(A1)")
  assert.equal(matrix.rows.at(-1).cells[7], '50')
})
