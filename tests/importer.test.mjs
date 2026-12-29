import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyBook, calculate, summary} from '../src/ledger.ts'
import {buildTemplateCsv, parseCsvImport} from '../src/importer.ts'

test('标准示例表格可直接解析并校验通过，库存与利润精确无误', () => {
  const csv = buildTemplateCsv('2026-12-29')
  const res = parseCsvImport(csv, emptyBook(), 'replace', '2026-12-29')
  assert.equal(res.ok, true, JSON.stringify(res.errors))
  assert.equal(res.stats.newEntries, 6)
  assert.equal(res.stats.newProducts, 3)
  const ledger = calculate(res.book)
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
  assert.equal(summary(calculate(res.book).rows).profit, 4 * 19950 - 4 * 12000 - 1200)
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
