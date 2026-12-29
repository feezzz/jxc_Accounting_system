import {calculate, cents, colors, emptyBook, failure, localDate, shift, uid, type Book, type Entry, type Kind, type Product} from './ledger.ts'

export type ImportMode = 'append' | 'replace'
export type ImportError = {row: number, message: string}
export type ImportPreviewRow = {
  row: number, kind: Kind, date: string, catName: string,
  name: string, qty: number, price: number, fees: number, party: string
}
export type ImportResult = {
  ok: boolean
  book?: Book
  errors: ImportError[]
  preview: ImportPreviewRow[]
  stats: {totalRows: number, newCategories: number, newProducts: number, newEntries: number}
}

export const TEMPLATE_HEADERS = [
  '单据类型','业务日期','项目分类','商品或支出名称','规格配置','颜色香型',
  '单位','数量','单价','单位成本','额外开支','往来方','备注'
]

export function buildTemplateCsv(today = localDate()){
  const d = (delta: number) => shift(today, delta)
  const rows: (string|number)[][] = [
    TEMPLATE_HEADERS,
    ['进货', d(-10), '手机', 'iPhone 16 Pro', '256GB', '原色钛金属', '台', 5, 6680, '', 0, '明远数码', '期初库存 / 首批进货'],
    ['进货', d(-9), '酒水', '飞天茅台 53°', '500ml', '酱香型', '瓶', 10, 1970, '', 60, '恒通酒业', '含搬运费60'],
    ['销售', d(-6), '手机', 'iPhone 16 Pro', '256GB', '原色钛金属', '台', 2, 7999, '', 50, '张先生', '顺丰包邮'],
    ['销售', d(-4), '酒水', '飞天茅台 53°', '500ml', '酱香型', '瓶', 3, 2499, '', 40, '李总', '老客户复购'],
    ['销售', d(-2), '电子发票', '电子普通发票', '技术服务', '', '笔', 2, 680, 260, 0, '星辰科技', '服务类无需进货，填单位成本即可'],
    ['支出', d(-1), '公共费用', '店铺月租', '', '', '', 1, 2000, '', '', '物业公司', '当月房租支出']
  ]
  const quote = (v: string|number) => '"' + String(v).replaceAll('"', '""') + '"'
  return '\uFEFF' + rows.map(r => r.map(quote).join(',')).join('\r\n')
}

export function parseCsvMatrix(raw: string): string[][]{
  const text = raw.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for(let i = 0; i < text.length; i++){
    const ch = text[i]
    if(inQuotes){
      if(ch === '"'){
        if(text[i + 1] === '"'){ field += '"'; i++ }
        else inQuotes = false
      }else field += ch
    }else if(ch === '"' && !field.length){
      inQuotes = true
    }else if(ch === ','){
      row.push(field.trim())
      field = ''
    }else if(ch === '\r' || ch === '\n'){
      if(ch === '\r' && text[i + 1] === '\n') i++
      row.push(field.trim())
      if(row.some(c => c !== '')) rows.push(row)
      row = []
      field = ''
    }else{
      field += ch
    }
  }
  row.push(field.trim())
  if(row.some(c => c !== '')) rows.push(row)
  return rows
}

const headerAliases: Record<string, string[]> = {
  kind: ['单据类型','类型','交易类型'],
  date: ['业务日期','日期','交易日期'],
  time: ['时间','交易时间'],
  cat: ['项目分类','分类','项目'],
  name: ['商品或支出名称','项目或型号','商品名称','名称','商品/项目','商品'],
  spec: ['规格配置','配置或规格','规格','配置','规格/说明'],
  color: ['颜色香型','颜色或香型','颜色','香型'],
  unit: ['单位','计量单位'],
  qty: ['数量'],
  price: ['单价','销售单价','进货单价','金额','费用金额'],
  cost: ['单位成本','服务成本'],
  fees: ['额外开支','随单费用','额外费用'],
  party: ['往来方','客户/供应商','客户','供应商','收款方'],
  note: ['备注','说明']
}

function cleanMoney(s: string){
  return s.replace(/[¥￥,\s]/g, '').replace(/^'/, '')
}

function normalizeDate(raw: string): string | null{
  const s = raw.replace(/^'/, '').trim().replaceAll('/', '-').replaceAll('.', '-')
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+\d{1,2}:\d{2})?$/)
  if(!m) return null
  const y = m[1], mo = m[2].padStart(2, '0'), d = m[3].padStart(2, '0')
  const iso = `${y}-${mo}-${d}`
  const check = new Date(iso + 'T12:00:00')
  if(Number.isNaN(check.getTime()) || localDate(check) !== iso) return null
  return iso
}

function normalizeTime(raw: string, fallbackIndex: number): string{
  const s = raw.replace(/^'/, '').trim()
  const m = s.match(/^(\d{1,2}):(\d{2})$/)
  if(m){
    const hh = Number(m[1]), mm = Number(m[2])
    if(hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59){
      return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
    }
  }
  const mins = (9 * 60 + fallbackIndex * 3) % (23 * 60)
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0')
}

function parseKind(raw: string): Kind | null{
  const s = raw.trim().toLowerCase()
  if(s === '进货' || s === '入库' || s === '采购' || s === 'buy') return 'buy'
  if(s === '销售' || s === '出库' || s === '开单' || s === '售出' || s === 'sale') return 'sale'
  if(s === '支出' || s === '费用' || s === '费用支出' || s === 'expense') return 'expense'
  return null
}

const defaultUnit: Record<string, string> = {phone: '台', wine: '瓶', invoice: '笔'}

export function parseCsvImport(csvText: string, currentBook: Book, mode: ImportMode, today = localDate()): ImportResult{
  const matrix = parseCsvMatrix(csvText)
  if(matrix.length < 2){
    return {ok: false, errors: [{row: 1, message: '表格内容为空，请至少填写 1 行数据（保留第 1 行表头）'}], preview: [], stats: {totalRows: 0, newCategories: 0, newProducts: 0, newEntries: 0}}
  }
  const headers = matrix[0].map(h => h.replace(/\s+/g, ''))
  const col: Record<string, number> = {}
  for(const [key, aliases] of Object.entries(headerAliases)){
    col[key] = headers.findIndex(h => aliases.some(a => a.replace(/\s+/g, '') === h))
  }
  const missing: string[] = []
  if(col.kind < 0) missing.push('单据类型')
  if(col.date < 0) missing.push('业务日期')
  if(col.name < 0) missing.push('商品或支出名称')
  if(col.price < 0) missing.push('单价')
  if(missing.length){
    return {
      ok: false,
      errors: [{row: 1, message: '表头缺少必要列：' + missing.join('、') + '。请先下载标准示例表格核对列名。'}],
      preview: [],
      stats: {totalRows: 0, newCategories: 0, newProducts: 0, newEntries: 0}
    }
  }

  const base: Book = mode === 'replace'
    ? emptyBook()
    : {
        version: 1,
        categories: currentBook.categories.map(c => ({...c})),
        products: currentBook.products.map(p => ({...p})),
        entries: currentBook.entries.map(e => ({...e}))
      }

  const catByName = new Map(base.categories.map(c => [c.name.trim(), c.id]))
  const prodKey = (cat: string, name: string, spec: string, color: string) =>
    JSON.stringify([cat, name, spec, color].map(s => s.toLowerCase().trim()))
  const prodByKey = new Map<string, Product>(base.products.map(p => [prodKey(p.cat, p.name, p.spec, p.color), p]))

  // First pass: check which new products ever appear as 'buy' so we know tracked vs service accurately
  const boughtKeys = new Set<string>()
  const dataRows = matrix.slice(1)
  for(const r of dataRows){
    const k = parseKind(r[col.kind] || '')
    if(k === 'buy'){
      const catLabel = (col.cat >= 0 ? r[col.cat] : '').trim() || '其他项目'
      const name = (r[col.name] || '').trim()
      const spec = (col.spec >= 0 ? r[col.spec] : '').trim()
      const color = (col.color >= 0 ? r[col.color] : '').trim()
      if(name) boughtKeys.add([catLabel, name, spec, color].map(s => s.toLowerCase().trim()).join('|'))
    }
  }

  const errors: ImportError[] = []
  const preview: ImportPreviewRow[] = []
  const newEntries: Entry[] = []
  let newCategories = 0
  let newProducts = 0

  dataRows.forEach((r, idx) => {
    const excelRow = idx + 2
    const get = (k: string) => (col[k] >= 0 ? (r[col[k]] ?? '') : '').replace(/^'/, '').trim()
    const kind = parseKind(get('kind'))
    if(!kind){
      errors.push({row: excelRow, message: `单据类型「${get('kind') || '空'}」无效，请填写：进货、销售 或 支出`})
      return
    }
    const date = normalizeDate(get('date'))
    if(!date){
      errors.push({row: excelRow, message: `业务日期「${get('date') || '空'}」无效，请使用 YYYY-MM-DD 格式`})
      return
    }
    if(date > today){
      errors.push({row: excelRow, message: `业务日期「${date}」晚于今天（${today}），请检查日期`})
      return
    }
    const name = get('name')
    if(!name){
      errors.push({row: excelRow, message: '缺少商品或支出名称'})
      return
    }
    const priceStr = cleanMoney(get('price'))
    let priceCents = 0
    try{
      priceCents = cents(priceStr)
      if(kind === 'expense' && priceCents <= 0) throw Error('支出金额必须大于 0')
    }catch(e){
      errors.push({row: excelRow, message: `单价/金额「${get('price') || '空'}」无效：${failure(e)}`})
      return
    }
    let qty = 1
    if(kind !== 'expense'){
      const qtyStr = get('qty').replace(/,/g, '')
      if(!/^\d+$/.test(qtyStr) || Number(qtyStr) <= 0 || Number(qtyStr) > 999999){
        errors.push({row: excelRow, message: `数量「${get('qty') || '空'}」必须为正整数`})
        return
      }
      qty = Number(qtyStr)
    }
    let feesCents = 0
    if(kind !== 'expense' && get('fees')){
      try{ feesCents = cents(cleanMoney(get('fees'))) }
      catch(e){ errors.push({row: excelRow, message: `额外开支「${get('fees')}」无效：${failure(e)}`}); return }
    }
    let costCents = 0
    const rawCost = get('cost')
    if(kind === 'sale' && rawCost){
      try{ costCents = cents(cleanMoney(rawCost)) }
      catch(e){ errors.push({row: excelRow, message: `单位成本「${rawCost}」无效：${failure(e)}`}); return }
    }

    const rawCat = get('cat')
    let catId = ''
    let resolvedCatName = '公共费用'
    if(kind === 'expense' && (!rawCat || rawCat === '公共费用')){
      catId = ''
      resolvedCatName = '公共费用'
    }else{
      const catLabel = rawCat || '其他项目'
      resolvedCatName = catLabel
      const existingCat = catByName.get(catLabel)
      if(existingCat){
        catId = existingCat
      }else{
        catId = uid()
        const color = colors[base.categories.length % colors.length]
        base.categories.push({id: catId, name: catLabel.slice(0, 16), color})
        catByName.set(catLabel, catId)
        newCategories++
      }
    }

    let productId = ''
    let isService = false
    if(kind !== 'expense'){
      const spec = get('spec')
      const color = get('color')
      const key = prodKey(catId, name, spec, color)
      let product = prodByKey.get(key)
      if(!product){
        const hasBuy = boughtKeys.has([resolvedCatName, name, spec, color].map(s => s.toLowerCase().trim()).join('|'))
        const tracked = kind === 'buy' || (catId !== 'invoice' && (hasBuy || !rawCost))
        const unit = get('unit') || defaultUnit[catId] || (tracked ? '件' : '笔')
        product = {
          id: uid(),
          cat: catId,
          name: name.slice(0, 60),
          spec: spec.slice(0, 60),
          color: color.slice(0, 60),
          unit: unit.slice(0, 6),
          tracked,
          warning: tracked ? 3 : 0,
          price: kind === 'sale' ? priceCents : 0
        }
        base.products.push(product)
        prodByKey.set(key, product)
        newProducts++
      }
      productId = product.id
      isService = !product.tracked
      if(kind === 'buy' && isService){
        errors.push({row: excelRow, message: `「${name}」是服务项目，无法登记进货入库`})
        return
      }
    }

    const party = get('party').slice(0, 60)
    const note = get('note').slice(0, 250)
    const time = normalizeTime(get('time'), idx)
    const entry: Entry = {
      id: uid(),
      kind,
      date,
      time,
      cat: catId,
      product: productId,
      title: kind === 'expense' ? name.slice(0, 60) : '',
      qty,
      price: priceCents,
      cost: kind === 'sale' && isService ? costCents : 0,
      fees: kind === 'expense' ? 0 : feesCents,
      party,
      note
    }
    newEntries.push(entry)
    preview.push({
      row: excelRow, kind, date, catName: resolvedCatName, name,
      qty, price: priceCents, fees: feesCents, party
    })
  })

  if(errors.length){
    return {
      ok: false,
      errors,
      preview: preview.slice(0, 8),
      stats: {totalRows: dataRows.length, newCategories, newProducts, newEntries: newEntries.length}
    }
  }

  // Sort newly imported entries by date while keeping same-day buy before sale when importing batch history
  const sortedNew = [...newEntries].sort((a, b) =>
    a.date.localeCompare(b.date) || (Number(b.kind === 'buy') - Number(a.kind === 'buy'))
  )
  const merged: Book = {...base, entries: [...base.entries, ...sortedNew]}
  try{
    calculate(merged)
  }catch(e){
    return {
      ok: false,
      errors: [{row: 0, message: '库存与成本试算未通过：' + failure(e) + '（提示：实物商品需先有「进货」行再登记「销售」行）'}],
      preview: preview.slice(0, 8),
      stats: {totalRows: dataRows.length, newCategories, newProducts, newEntries: newEntries.length}
    }
  }

  return {
    ok: true,
    book: merged,
    errors: [],
    preview: preview.slice(0, 8),
    stats: {totalRows: dataRows.length, newCategories, newProducts, newEntries: newEntries.length}
  }
}
