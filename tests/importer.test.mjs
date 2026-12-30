import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyBook, calculate, summary} from '../src/ledger.ts'
import {example} from '../src/demo.ts'
import {buildTemplateCsv, parseCsvImport, parseCsvMatrix} from '../src/importer.ts'
import {backupReminder, formatRowsCsv, loadBackupMeta, saveBackupMeta} from '../src/storage.ts'

function stockSignature(stocks){
  return stocks
    .map(s => ({
      cat: s.item.cat,
      name: s.item.name,
      spec: s.item.spec,
      color: s.item.color,
      unit: s.item.unit,
      tracked: s.item.tracked,
      qty: s.qty,
      value: s.value
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
}

test('标准示例表格可直接解析并校验通过，库存与利润精确无误', () => {
  const csv = buildTemplateCsv('2026-12-29')
  const res = parseCsvImport(csv, emptyBook(), 'replace', '2026-12-29')
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  assert.equal(res.stats.newEntries, 6)
  assert.equal(res.stats.newProducts, 3)
  const ledger = calculate(res.book, '2026-12-29')
  const s = summary(ledger.rows)
  // 2*7999 + 3*2499 + 2*680 = 15998 + 7497 + 1360 = 24855 (2485500 cents)
  assert.equal(s.sales, 2485500)
  // COGS: 2*6680 + 3*1970 + 2*260 = 13360 + 5910 + 520 = 19790 (1979000 cents)
  assert.equal(s.costs, 1979000)
  // Fees: 60 (buy wine) + 50 (sale phone) + 40 (sale wine) + 2000 (rent) = 2150 (215000 cents)
  assert.equal(s.fees, 215000)
  assert.equal(s.profit, 2485500 - 1979000 - 215000)
})

test('导入 CSV 支持带人民币符号、千分位、斜杠日期及自动新建分类', () => {
  const csv = [
    '单据类型,业务日期,项目分类,商品或支出名称,规格配置,颜色香型,单位,数量,单价,单位成本,额外开支,往来方,备注',
    '进货,2026/12/1,数码配件,无线充电器,15W,白色,个,10,"¥120.00",,0,深圳配件厂,首批',
    '销售,2026/12/5,数码配件,无线充电器,15W,白色,个,4,"¥199.50",,"¥12.00",老王,"含包装,寄出"'
  ].join('\n')
  const res = parseCsvImport(csv, emptyBook(), 'append', '2026-12-29')
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  assert.equal(res.stats.newCategories, 1)
  assert.equal(res.stats.newProducts, 1)
  assert.equal(res.stats.newEntries, 2)
  assert.equal(summary(calculate(res.book, '2026-12-29').rows).profit, 4 * 19950 - 4 * 12000 - 1200)
})

test('导入表格存在格式错误或先卖后买负库存时精准定位行号与原因', () => {
  const badFormat = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价',
    '未知类型,2026-12-01,手机,测试机,1,1000',
    '进货,2026-13-40,手机,测试机,1,1000',
    '进货,2026-12-02,手机,测试机,0,1000'
  ].join('\n')
  const res1 = parseCsvImport(badFormat, emptyBook(), 'append', '2026-12-29')
  assert.equal(res1.ok, false)
  assert.deepEqual(res1.errors.map(e => e.row), [2, 3, 4])

  const negStock = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价',
    '销售,2026-12-01,手机,未进货手机,2,5000',
    '进货,2026-12-05,手机,未进货手机,2,4000'
  ].join('\n')
  const res2 = parseCsvImport(negStock, emptyBook(), 'append', '2026-12-29')
  assert.equal(res2.ok, false)
  assert.match(res2.errors[0].message, /仅有 0台/)
})

test('演示账本与示例表经 formatRowsCsv 导出（含倒序流水）后再导入，利润、成本、费用与库存完全一致', () => {
  const today = '2026-12-29'
  const demoBook = example(today)
  const demoLedger = calculate(demoBook, today)
  const demoSummary = summary(demoLedger.rows)

  for(const exportedRows of [demoLedger.rows, [...demoLedger.rows].reverse()]){
    const csv = formatRowsCsv(demoBook, exportedRows)
    const imported = parseCsvImport(csv, emptyBook(), 'replace', today)
    assert.equal(imported.ok, true, JSON.stringify(imported.errors))
    const reLedger = calculate(imported.book, today)
    assert.deepEqual(summary(reLedger.rows), demoSummary)
    assert.deepEqual(stockSignature(reLedger.stocks), stockSignature(demoLedger.stocks))
    const care = imported.book.products.find(p => p.name === '设备维护服务')
    assert.ok(care, '设备维护服务应存在')
    assert.equal(care.tracked, false, '非电子发票分类下的服务项目回环后仍为服务')
  }

  const tplRes = parseCsvImport(buildTemplateCsv(today), emptyBook(), 'replace', today)
  assert.equal(tplRes.ok, true, JSON.stringify(tplRes.errors))
  const tplLedger = calculate(tplRes.book, today)
  const tplRoundTrip = parseCsvImport(formatRowsCsv(tplRes.book, [...tplLedger.rows].reverse()), emptyBook(), 'replace', today)
  assert.equal(tplRoundTrip.ok, true, JSON.stringify(tplRoundTrip.errors))
  const tplReLedger = calculate(tplRoundTrip.book, today)
  assert.deepEqual(summary(tplReLedger.rows), summary(tplLedger.rows))
  assert.deepEqual(stockSignature(tplReLedger.stocks), stockSignature(tplLedger.stocks))
})

test('backupReminder 文案与 saveBackupMeta 精确恢复备份元数据', () => {
  assert.equal(backupReminder('mine', {lastBackupAt: 0, changesSinceBackup: 15}, 20), '已有 15 笔变动未备份')

  const store = new Map()
  const prevStorage = globalThis.localStorage
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)) },
    removeItem: k => { store.delete(k) },
    clear: () => { store.clear() }
  }
  try{
    const expected = {lastBackupAt: 1700000000000, changesSinceBackup: 7}
    const saved = saveBackupMeta('mine', expected)
    assert.deepEqual(saved, expected)
    assert.deepEqual(loadBackupMeta('mine'), expected)
  }finally{
    if(prevStorage === undefined) delete globalThis.localStorage
    else globalThis.localStorage = prevStorage
  }
})

test('同日先卖后买不提前入库，且支持倒序 UI 导出恢复真实先后顺序（含同分钟平局）', () => {
  const today = '2026-12-29'

  const timedCsv = [
    '单据类型,业务日期,时间,项目分类,商品或支出名称,数量,单价',
    '进货,2026-12-01,08:00,手机,测试机A,1,100',
    '销售,2026-12-02,09:00,手机,测试机A,1,200',
    '进货,2026-12-02,15:00,手机,测试机A,1,300'
  ].join('\n')
  const r1 = parseCsvImport(timedCsv, emptyBook(), 'replace', today)
  assert.equal(r1.ok, true, JSON.stringify(r1.errors))
  const l1 = calculate(r1.book, today)
  assert.equal(summary(l1.rows).costs, 10000, '上午销售必须按 100 元结算，不能被下午 300 元进货摊高')
  assert.equal(l1.stocks[0].value, 30000, '下午进货后剩余 1 台库存值应为 300 元')

  const untimedCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价',
    '进货,2026-12-01,手机,测试机A,1,100',
    '销售,2026-12-02,手机,测试机A,1,200',
    '进货,2026-12-02,手机,测试机A,1,300'
  ].join('\n')
  const r2 = parseCsvImport(untimedCsv, emptyBook(), 'replace', today)
  assert.equal(r2.ok, true, JSON.stringify(r2.errors))
  const l2 = calculate(r2.book, today)
  assert.equal(summary(l2.rows).costs, 10000)
  assert.equal(l2.stocks[0].value, 30000)

  const tieBook = r1.book
  const prod = tieBook.products[0]
  const bookWithTie = {
    ...tieBook,
    entries: [
      ...tieBook.entries,
      {id: 'tie1', kind: 'buy', date: '2026-12-03', time: '10:00', cat: prod.cat, product: prod.id, title: '', qty: 1, price: 50000, cost: 0, fees: 0, party: '', note: ''},
      {id: 'tie2', kind: 'sale', date: '2026-12-03', time: '10:00', cat: prod.cat, product: prod.id, title: '', qty: 2, price: 60000, cost: 0, fees: 0, party: '', note: ''}
    ]
  }
  const tieLedger = calculate(bookWithTie, today)
  const reversedExport = formatRowsCsv(bookWithTie, [...tieLedger.rows].reverse())
  const r3 = parseCsvImport(reversedExport, emptyBook(), 'replace', today)
  assert.equal(r3.ok, true, JSON.stringify(r3.errors))
  const l3 = calculate(r3.book, today)
  assert.deepEqual(summary(l3.rows), summary(tieLedger.rows))
  assert.equal(l3.stocks[0].qty, 0)
})

test('缺列/残缺的进货行返回行级错误而不抛 TypeError', () => {
  const raggedCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,规格配置,颜色香型,数量,单价',
    '进货',
    '进货,2026-12-01',
    '进货,2026-12-01,手机,短行机'
  ].join('\n')
  const res = parseCsvImport(raggedCsv, emptyBook(), 'replace', '2026-12-29')
  assert.equal(res.ok, false)
  assert.deepEqual(res.errors.map(e => e.row), [2, 3, 4])
})

test('未闭合双引号报错、空行不偏移 Excel 行号、引号前允许空白', () => {
  const unclosedCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价',
    '',
    '进货,2026-12-01,手机,正常机,1,1000',
    '销售,2026-12-02,手机,"未闭合商品名',
    '支出,2026-12-03,公共费用,房租,1,2000'
  ].join('\n')
  const matrix = parseCsvMatrix(unclosedCsv)
  assert.equal(matrix.unclosedQuote, true)
  const unclosedRes = parseCsvImport(unclosedCsv, emptyBook(), 'replace', '2026-12-29')
  assert.equal(unclosedRes.ok, false)
  assert.deepEqual(unclosedRes.errors, [{row: 4, message: 'CSV 存在未闭合的双引号，请检查表格格式'}])

  const withBlanks = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价',
    '',
    '未知类型,2026-12-01,手机,机器,1,1000',
    '   ,  ,  ',
    '进货,2026-13-99,手机,机器,1,1000'
  ].join('\n')
  const blankRes = parseCsvImport(withBlanks, emptyBook(), 'replace', '2026-12-29')
  assert.equal(blankRes.ok, false)
  assert.deepEqual(blankRes.errors.map(e => e.row), [3, 5])

  const spaceQuoteCsv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价',
    '进货, 2026-12-01, 手机, "iPhone, 16 Pro", 1, " 6,680 "'
  ].join('\n')
  const sqRes = parseCsvImport(spaceQuoteCsv, emptyBook(), 'replace', '2026-12-29')
  assert.equal(sqRes.ok, true, JSON.stringify(sqRes.errors))
  assert.equal(sqRes.book.products[0].name, 'iPhone, 16 Pro')
  assert.equal(sqRes.book.entries[0].price, 668000)
})

test('超长分类（>16字）与超长商品字段（>60字）截断前归一化去重，不会触发重复键失败', () => {
  const catBase = '超长自定义分类名称一二三四五六七'
  const nameBase = 'P'.repeat(60)
  const specBase = 'S'.repeat(60)
  const colorBase = 'C'.repeat(60)
  const csv = [
    '单据类型,业务日期,项目分类,商品或支出名称,规格配置,颜色香型,单位,数量,单价',
    `进货,2026-12-01,${catBase}AAA,${nameBase}111,${specBase}111,${colorBase}111,件,5,100`,
    `销售,2026-12-02,${catBase}BBB,${nameBase}222,${specBase}222,${colorBase}222,件,2,180`
  ].join('\n')
  const res = parseCsvImport(csv, emptyBook(), 'replace', '2026-12-29')
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  assert.equal(res.stats.newCategories, 1)
  assert.equal(res.stats.newProducts, 1)
  const ledger = calculate(res.book, '2026-12-29')
  assert.equal(ledger.stocks[0].qty, 3)
  assert.equal(summary(ledger.rows).profit, 2 * 18000 - 2 * 10000)
})

test('电子发票分类倒序实物、真实撇号商品、公式转义商品名及 VIP/vip 大小写分类均正确归类', () => {
  const today = '2026-12-29'

  const csv = [
    '单据类型,业务日期,项目分类,商品或支出名称,单位,数量,单价,单位成本',
    '销售,2026-12-05,电子发票,税控UKey,个,1,300,',
    '进货,2026-12-01,电子发票,税控UKey,个,2,120,',
    "销售,2026-12-05,酒水,'82拉菲,瓶,1,8000,",
    "进货,2026-12-01,酒水,'82拉菲,瓶,2,5000,",
    "销售,2026-12-05,手机,'+Plus,台,1,7000,",
    "进货,2026-12-01,手机,'+Plus,台,2,5500,",
    '进货,2026-12-01,VIP,尊享礼盒,盒,2,100,',
    '销售,2026-12-02,vip,尊享礼盒,盒,1,260,80'
  ].join('\n')
  const res = parseCsvImport(csv, emptyBook(), 'replace', today)
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  const ledger = calculate(res.book, today)

  const ukey = res.book.products.find(p => p.name === '税控UKey')
  assert.equal(ukey?.tracked, true, '电子发票分类下存在进货的商品应为实物')

  const lafite = res.book.products.find(p => p.name === "'82拉菲")
  assert.ok(lafite, "'82拉菲 开头撇号不应被误删")
  assert.equal(lafite.tracked, true)

  const plus = res.book.products.find(p => p.name === '+Plus')
  assert.ok(plus, "公式转义的 '+Plus 应还原为 +Plus")
  assert.equal(plus.tracked, true)

  const vipCat = res.book.categories.find(c => c.name === 'VIP')
  const lowerVipCat = res.book.categories.find(c => c.name === 'vip')
  assert.ok(vipCat && lowerVipCat)
  const vipGoods = res.book.products.find(p => p.cat === vipCat.id && p.name === '尊享礼盒')
  const lowerVipSvc = res.book.products.find(p => p.cat === lowerVipCat.id && p.name === '尊享礼盒')
  assert.equal(vipGoods?.tracked, true)
  assert.equal(lowerVipSvc?.tracked, false)

  const roundTripCsv = formatRowsCsv(res.book, [...ledger.rows].reverse())
  const rt = parseCsvImport(roundTripCsv, emptyBook(), 'replace', today)
  assert.equal(rt.ok, true, JSON.stringify(rt.errors))
  assert.ok(rt.book.products.some(p => p.name === "'82拉菲"))
  assert.ok(rt.book.products.some(p => p.name === '+Plus'))
  assert.deepEqual(summary(calculate(rt.book, today).rows), summary(ledger.rows))
})

test('金额列在单价列之前优先取单价，支出行单价为空回退金额列，非1数量或非零额外开支报错，旧版已售成本可推导服务单位成本', () => {
  const today = '2026-12-29'
  const csv = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,金额,单价,额外开支',
    '进货,2026-12-01,手机,测试机,2,2000,1000,0',
    '销售,2026-12-02,手机,测试机,2,3000,1500,0',
    '支出,2026-12-03,公共费用,水电费,1,350,,0',
    '支出,2026-12-04,公共费用,宽带费,,150,,'
  ].join('\n')
  const res = parseCsvImport(csv, emptyBook(), 'replace', today)
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  const s = summary(calculate(res.book, today).rows)
  assert.equal(s.buys, 200000)
  assert.equal(s.sales, 300000)
  assert.equal(s.costs, 200000)
  assert.equal(s.fees, 50000)
  assert.equal(s.profit, 50000)

  const badExpense = [
    '单据类型,业务日期,项目分类,商品或支出名称,数量,单价,额外开支',
    '支出,2026-12-03,公共费用,水电费,2,350,0',
    '支出,2026-12-04,公共费用,快递费,1,100,20'
  ].join('\n')
  const badRes = parseCsvImport(badExpense, emptyBook(), 'replace', today)
  assert.equal(badRes.ok, false)
  assert.deepEqual(badRes.errors.map(e => e.row), [2, 3])

  const legacyCsv = [
    '单据编号,日期,时间,类型,分类,项目或型号,配置或规格,颜色或香型,单位,数量,单价,交易金额,已售成本,额外开支,利润影响,往来方,备注',
    'XS261201-000001,2026-12-01,10:00,销售,其他项目,设备维护服务,门店服务,,次,2,360,720,160,0,560,,'
  ].join('\n')
  const legacyRes = parseCsvImport(legacyCsv, emptyBook(), 'replace', today)
  assert.equal(legacyRes.ok, true, JSON.stringify(legacyRes.errors))
  assert.equal(legacyRes.book.products[0].tracked, false)
  assert.equal(legacyRes.book.entries[0].cost, 8000)
  assert.equal(summary(calculate(legacyRes.book, today).rows).costs, 16000)
})

test('支持 Excel 带秒日期/时间（自动提取日期中的时间）及确定性 today 校验', () => {
  const futureToday = '2099-06-15'
  const csv = [
    '单据类型,业务日期,时间,项目分类,商品或支出名称,数量,单价',
    '进货,2099/6/14 09:30:45,,手机,未来旗舰,2,4000',
    '销售,2099/6/15,14:05:30,手机,未来旗舰,1,5200'
  ].join('\n')
  const res = parseCsvImport(csv, emptyBook(), 'replace', futureToday)
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  assert.equal(res.book.entries[0].date, '2099-06-14')
  assert.equal(res.book.entries[0].time, '09:30')
  assert.equal(res.book.entries[1].date, '2099-06-15')
  assert.equal(res.book.entries[1].time, '14:05')

  const ledger = calculate(res.book, futureToday)
  assert.equal(summary(ledger.rows).profit, 120000)
  assert.throws(() => calculate(res.book, '2099-06-14'), /单据编号、日期或内容无效/)
})

test('formatRowsCsv(feesOnly=true) 导出的费用支出表（正序与倒序）可直接再导入并保留独立支出与额外开支来源', () => {
  const today = '2026-12-29'
  const book = emptyBook()
  book.products.push(
    {id: 'p1', cat: 'phone', name: 'iPhone 16 Pro', spec: '256GB', color: '原色', unit: '台', tracked: true, warning: 2, price: 800000},
    {id: 'p2', cat: 'wine', name: '飞天茅台 53°', spec: '500ml', color: '酱香型', unit: '瓶', tracked: true, warning: 3, price: 249900}
  )
  book.entries = [
    {id: 'b1', kind: 'buy', date: '2026-12-01', time: '09:00', cat: 'phone', product: 'p1', title: '', qty: 3, price: 668000, cost: 0, fees: 0, party: '明远数码', note: '无费用进货'},
    {id: 'b2', kind: 'buy', date: '2026-12-01', time: '09:15', cat: 'wine', product: 'p2', title: '', qty: 5, price: 197000, cost: 0, fees: 6000, party: '恒通酒业', note: '含搬运费'},
    {id: 's1', kind: 'sale', date: '2026-12-02', time: '14:30', cat: 'phone', product: 'p1', title: '', qty: 1, price: 799900, cost: 0, fees: 5000, party: '张先生', note: '顺丰保价'},
    {id: 'e1', kind: 'expense', date: '2026-12-03', time: '10:00', cat: '', product: '', title: '店铺月租', qty: 1, price: 200000, cost: 0, fees: 0, party: '物业公司', note: '12月房租'},
    {id: 'e2', kind: 'expense', date: '2026-12-04', time: '16:20', cat: 'phone', product: '', title: '柜台展示架', qty: 1, price: 15000, cost: 0, fees: 0, party: '陈列商', note: '手机展柜'}
  ]

  const origLedger = calculate(book, today)
  const feeRows = origLedger.rows.filter(r => r.kind === 'expense' || r.fees > 0)
  const expectedTotalFees = summary(origLedger.rows).fees
  assert.equal(expectedTotalFees, 226000)

  for(const exportedRows of [feeRows, [...feeRows].reverse()]){
    const csv = formatRowsCsv(book, exportedRows, true)
    const imported = parseCsvImport(csv, emptyBook(), 'replace', today)
    assert.equal(imported.ok, true, JSON.stringify(imported.errors))
    const reLedger = calculate(imported.book, today)
    assert.equal(reLedger.rows.length, 4)
    assert.equal(summary(reLedger.rows).fees, expectedTotalFees)
    assert.equal(summary(reLedger.rows).profit, -expectedTotalFees)

    assert.deepEqual(
      reLedger.rows.map(r => ({
        kind: r.kind, date: r.date, time: r.time, cat: r.cat,
        title: r.title, total: r.total, party: r.party, note: r.note
      })),
      [
        {kind: 'expense', date: '2026-12-01', time: '09:15', cat: 'wine', title: '飞天茅台 53°（进货额外开支）', total: 6000, party: '恒通酒业', note: '含搬运费'},
        {kind: 'expense', date: '2026-12-02', time: '14:30', cat: 'phone', title: 'iPhone 16 Pro（销售额外开支）', total: 5000, party: '张先生', note: '顺丰保价'},
        {kind: 'expense', date: '2026-12-03', time: '10:00', cat: '', title: '店铺月租', total: 200000, party: '物业公司', note: '12月房租'},
        {kind: 'expense', date: '2026-12-04', time: '16:20', cat: 'phone', title: '柜台展示架', total: 15000, party: '陈列商', note: '手机展柜'}
      ]
    )

    // 二次导出再导入不重复追加来源后缀
    const secondCsv = formatRowsCsv(imported.book, reLedger.rows, true)
    const secondImport = parseCsvImport(secondCsv, emptyBook(), 'replace', today)
    assert.equal(secondImport.ok, true, JSON.stringify(secondImport.errors))
    const secondLedger = calculate(secondImport.book, today)
    assert.deepEqual(secondLedger.rows.map(r => r.title), reLedger.rows.map(r => r.title))
    assert.equal(summary(secondLedger.rows).fees, expectedTotalFees)
  }

  // 项目名已包含来源标签时不重复拼接
  const alreadyTaggedCsv = [
    '单据编号,日期,时间,来源,分类,项目或型号,费用金额,往来方,备注',
    'XS261202-000001,2026-12-02,14:30,销售额外开支,手机,iPhone 16 Pro（销售额外开支）,50,张先生,顺丰'
  ].join('\n')
  const taggedRes = parseCsvImport(alreadyTaggedCsv, emptyBook(), 'replace', today)
  assert.equal(taggedRes.ok, true, JSON.stringify(taggedRes.errors))
  assert.equal(taggedRes.book.entries[0].title, 'iPhone 16 Pro（销售额外开支）')
})
