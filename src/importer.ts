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

export type CsvRow = {rowNum: number, cells: string[]}
export type CsvMatrix = {rows: CsvRow[], unclosedQuote: boolean}

export function parseCsvMatrix(raw: string): CsvMatrix{
  const text = raw.replace(/^\uFEFF/, '')
  const rows: CsvRow[] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let line = 1
  let rowStartLine = 1
  for(let i = 0; i < text.length; i++){
    const ch = text[i]
    if(inQuotes){
      if(ch === '"'){
        if(text[i + 1] === '"'){ field += '"'; i++ }
        else inQuotes = false
      }else if(ch === '\r' || ch === '\n'){
        if(ch === '\r' && text[i + 1] === '\n'){ field += '\r\n'; i++ }
        else field += ch
        line++
      }else{
        field += ch
      }
    }else if(ch === '"' && !field.trim().length){
      field = ''
      inQuotes = true
    }else if(ch === ','){
      row.push(field.trim())
      field = ''
    }else if(ch === '\r' || ch === '\n'){
      if(ch === '\r' && text[i + 1] === '\n') i++
      row.push(field.trim())
      if(row.some(c => c !== '')) rows.push({rowNum: rowStartLine, cells: row})
      row = []
      field = ''
      line++
      rowStartLine = line
    }else{
      field += ch
    }
  }
  row.push(field.trim())
  if(inQuotes || row.some(c => c !== '')) rows.push({rowNum: rowStartLine, cells: row})
  return {rows, unclosedQuote: inQuotes}
}

const headerAliases: Record<string, string[]> = {
  kind: ['单据类型','类型','交易类型','来源'],
  date: ['业务日期','日期','交易日期'],
  time: ['时间','交易时间'],
  cat: ['项目分类','分类','项目'],
  tracked: ['库存管理','商品形态'],
  name: ['商品或支出名称','项目或型号','商品名称','名称','商品/项目','商品'],
  spec: ['规格配置','配置或规格','规格','配置','规格/说明'],
  color: ['颜色香型','颜色或香型','颜色','香型'],
  unit: ['单位','计量单位'],
  qty: ['数量'],
  price: ['单价','销售单价','进货单价','金额','费用金额'],
  amount: ['交易金额','金额','费用金额'],
  cost: ['单位成本','服务成本'],
  cogs: ['已售成本'],
  fees: ['额外开支','随单费用','额外费用'],
  paid: ['已结金额','已收金额','已付金额'],
  batchId: ['组合单号','合单号'],
  party: ['往来方','客户/供应商','客户','供应商','收款方'],
  note: ['备注','说明']
}

function unquoteFormula(s: string){
  return s.replace(/^'(?=[\s]*[=+@-])/, '')
}

function cell(r: string[], idx: number){
  return unquoteFormula(idx >= 0 ? (r[idx] ?? '') : '').trim()
}

function normCat(s: string){
  return s.trim().slice(0, 16).trim()
}

function normProd(s: string){
  return s.trim().slice(0, 60).trim()
}

function cleanMoney(s: string){
  return s.replace(/[¥￥,\s]/g, '').replace(/^'/, '')
}

function normalizeDate(raw: string): {date: string, time: string | null, sortTime: string | null} | null{
  const s = raw.replace(/^'/, '').trim().replaceAll('/', '-').replaceAll('.', '-')
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if(!m) return null
  const y = m[1], mo = m[2].padStart(2, '0'), d = m[3].padStart(2, '0')
  const iso = `${y}-${mo}-${d}`
  const check = new Date(iso + 'T12:00:00')
  if(Number.isNaN(check.getTime()) || localDate(check) !== iso) return null
  if(m[4] !== undefined){
    const hh = Number(m[4]), mm = Number(m[5]), ss = m[6] !== undefined ? Number(m[6]) : 0
    if(hh > 23 || mm > 59 || ss > 59) return null
    const hhStr = String(hh).padStart(2, '0')
    const mmStr = String(mm).padStart(2, '0')
    const ssStr = String(ss).padStart(2, '0')
    return {date: iso, time: `${hhStr}:${mmStr}`, sortTime: `${hhStr}:${mmStr}:${ssStr}`}
  }
  return {date: iso, time: null, sortTime: null}
}

function normalizeTime(raw: string): {time: string, sortTime: string} | null{
  const s = raw.replace(/^'/, '').trim()
  const m = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if(!m) return null
  const hh = Number(m[1]), mm = Number(m[2]), ss = m[3] !== undefined ? Number(m[3]) : 0
  if(hh > 23 || mm > 59 || ss > 59) return null
  const hhStr = String(hh).padStart(2, '0')
  const mmStr = String(mm).padStart(2, '0')
  const ssStr = String(ss).padStart(2, '0')
  return {time: `${hhStr}:${mmStr}`, sortTime: `${hhStr}:${mmStr}:${ssStr}`}
}

function fallbackTime(indexInDay: number): string{
  const mins = Math.min(23 * 60 + 59, 9 * 60 + indexInDay * 3)
  return String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0')
}

function parseKind(raw: string): Kind | null{
  const s = raw.trim().toLowerCase()
  if(s === '进货' || s === '入库' || s === '采购' || s === 'buy') return 'buy'
  if(s === '销售' || s === '出库' || s === '开单' || s === '售出' || s === 'sale') return 'sale'
  if(s === '支出' || s === '费用' || s === '费用支出' || s === '独立支出' || s.endsWith('额外开支') || s === 'expense') return 'expense'
  return null
}

function parseTracked(raw: string): boolean | null | 'invalid'{
  const s = raw.trim().toLowerCase()
  if(!s) return null
  if(s === '实物' || s === '实物商品' || s === '库存' || s === 'tracked' || s === 'true' || s === '是') return true
  if(s === '服务' || s === '服务项目' || s === '非库存' || s === 'service' || s === 'false' || s === '否') return false
  return 'invalid'
}

type ParsedItem = {entry: Entry, sortTime: string | null}

function buyKey(catName: string, name: string, spec: string, color: string){
  return JSON.stringify([catName, name.toLowerCase(), spec.toLowerCase(), color.toLowerCase()])
}

function collectBoughtProductKeys(dataRows: CsvRow[], col: Record<string, number>){
  const boughtKeys = new Set<string>()
  for(const {cells: r} of dataRows){
    if(parseKind(cell(r, col.kind)) !== 'buy') continue
    const catLabel = normCat(cell(r, col.cat)) || '其他项目'
    const name = normProd(cell(r, col.name))
    const spec = normProd(cell(r, col.spec))
    const color = normProd(cell(r, col.color))
    if(name) boughtKeys.add(buyKey(catLabel, name, spec, color))
  }
  return boughtKeys
}

function orderEntriesChronologically(parsedItems: ParsedItem[]): Entry[]{
  let ascDate = 0, descDate = 0, ascTime = 0, descTime = 0
  for(let i = 1; i < parsedItems.length; i++){
    const prev = parsedItems[i - 1], cur = parsedItems[i]
    const dCmp = prev.entry.date.localeCompare(cur.entry.date)
    if(dCmp < 0) ascDate++
    else if(dCmp > 0) descDate++
    else if(prev.sortTime && cur.sortTime){
      const tCmp = prev.sortTime.localeCompare(cur.sortTime)
      if(tCmp < 0) ascTime++
      else if(tCmp > 0) descTime++
    }
  }
  const isDescending = descDate > ascDate || (descDate === 0 && ascDate === 0 && descTime > ascTime)

  const byDate = new Map<string, ParsedItem[]>()
  for(const item of parsedItems){
    const list = byDate.get(item.entry.date)
    if(list) list.push(item)
    else byDate.set(item.entry.date, [item])
  }
  const ordered: Entry[] = []
  for(const date of [...byDate.keys()].sort()){
    const group = byDate.get(date)!
    if(isDescending) group.reverse()
    const timedIdx: number[] = []
    const timed: ParsedItem[] = []
    group.forEach((item, i) => {
      if(item.sortTime !== null){ timedIdx.push(i); timed.push(item) }
    })
    timed.sort((a, b) => a.sortTime!.localeCompare(b.sortTime!))
    timedIdx.forEach((slot, i) => { group[slot] = timed[i] })
    let untimedIdx = 0
    for(const item of group){
      if(!item.entry.time) item.entry.time = fallbackTime(untimedIdx++)
      ordered.push(item.entry)
    }
  }
  return ordered
}

const defaultUnit: Record<string, string> = {phone: '台', wine: '瓶', invoice: '笔'}

export function parseCsvImport(csvText: string, currentBook: Book, mode: ImportMode, today = localDate()): ImportResult{
  const parsed = parseCsvMatrix(csvText)
  if(parsed.unclosedQuote){
    const lastRowNum = parsed.rows.at(-1)?.rowNum ?? 1
    return {
      ok: false,
      errors: [{row: lastRowNum, message: 'CSV 存在未闭合的双引号，请检查表格格式'}],
      preview: [],
      stats: {totalRows: 0, newCategories: 0, newProducts: 0, newEntries: 0}
    }
  }
  if(parsed.rows.length < 2){
    return {ok: false, errors: [{row: 1, message: '表格内容为空，请至少填写 1 行数据（保留第 1 行表头）'}], preview: [], stats: {totalRows: 0, newCategories: 0, newProducts: 0, newEntries: 0}}
  }
  const headerRow = parsed.rows[0]
  const headers = headerRow.cells.map(h => unquoteFormula(h).replace(/\s+/g, ''))
  const col: Record<string, number> = {}
  for(const [key, aliases] of Object.entries(headerAliases)){
    let found = -1
    for(const alias of aliases){
      const idx = headers.indexOf(alias.replace(/\s+/g, ''))
      if(idx >= 0){ found = idx; break }
    }
    col[key] = found
  }
  const missing: string[] = []
  if(col.kind < 0) missing.push('单据类型')
  if(col.date < 0) missing.push('业务日期')
  if(col.name < 0) missing.push('商品或支出名称')
  if(col.price < 0) missing.push('单价')
  if(missing.length){
    return {
      ok: false,
      errors: [{row: headerRow.rowNum, message: '表头缺少必要列：' + missing.join('、') + '。请先下载标准示例表格核对列名。'}],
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

  const dataRows = parsed.rows.slice(1)
  const boughtKeys = collectBoughtProductKeys(dataRows, col)

  const errors: ImportError[] = []
  const preview: ImportPreviewRow[] = []
  const parsedItems: ParsedItem[] = []
  let newCategories = 0
  let newProducts = 0

  for(const {rowNum: excelRow, cells: r} of dataRows){
    const get = (k: string) => cell(r, col[k])
    const rawKind = get('kind')
    const kind = parseKind(rawKind)
    if(!kind){
      errors.push({row: excelRow, message: `单据类型「${rawKind || '空'}」无效，请填写：进货、销售 或 支出`})
      continue
    }
    const dt = normalizeDate(get('date'))
    if(!dt){
      errors.push({row: excelRow, message: `业务日期「${get('date') || '空'}」无效，请使用 YYYY-MM-DD 格式`})
      continue
    }
    const date = dt.date
    if(date > today){
      errors.push({row: excelRow, message: `业务日期「${date}」晚于今天（${today}），请检查日期`})
      continue
    }
    const name = normProd(get('name'))
    if(!name){
      errors.push({row: excelRow, message: '缺少商品或支出名称'})
      continue
    }
    const rawPrice = get('price') || (kind === 'expense' ? get('amount') : '')
    const priceStr = cleanMoney(rawPrice)
    let priceCents = 0
    try{
      priceCents = cents(priceStr)
      if(kind === 'expense' && priceCents <= 0) throw Error('支出金额必须大于 0')
    }catch(e){
      errors.push({row: excelRow, message: `单价/金额「${rawPrice || '空'}」无效：${failure(e)}`})
      continue
    }
    let qty = 1
    if(kind === 'expense'){
      const qtyStr = get('qty').replace(/,/g, '')
      if(qtyStr && qtyStr !== '1'){
        errors.push({row: excelRow, message: `支出单的数量「${get('qty')}」仅支持为空或 1，请直接填写支出总金额`})
        continue
      }
    }else{
      const qtyStr = get('qty').replace(/,/g, '')
      if(!/^\d+$/.test(qtyStr) || Number(qtyStr) <= 0 || Number(qtyStr) > 999999){
        errors.push({row: excelRow, message: `数量「${get('qty') || '空'}」必须为正整数`})
        continue
      }
      qty = Number(qtyStr)
    }
    let feesCents = 0
    const rawFees = get('fees')
    if(rawFees){
      try{ feesCents = cents(cleanMoney(rawFees)) }
      catch(e){ errors.push({row: excelRow, message: `额外开支「${rawFees}」无效：${failure(e)}`}); continue }
      if(kind === 'expense' && feesCents !== 0){
        errors.push({row: excelRow, message: `支出单不支持填写非零额外开支「${rawFees}」，请合并到支出金额或拆为独立支出`})
        continue
      }
    }
    let paidCents: number | undefined
    const rawPaid = get('paid')
    if(rawPaid){
      try{ paidCents = cents(cleanMoney(rawPaid)) }
      catch(e){ errors.push({row: excelRow, message: `已结金额「${rawPaid}」无效：${failure(e)}`}); continue }
      if(paidCents > priceCents * qty){
        errors.push({row: excelRow, message: `已结金额「${rawPaid}」不能大于单据金额`})
        continue
      }
    }
    let costCents = 0
    let hasPositiveCost = false
    if(kind === 'sale'){
      if(col.cost >= 0){
        const rawCost = get('cost')
        if(rawCost){
          try{ costCents = cents(cleanMoney(rawCost)) }
          catch(e){ errors.push({row: excelRow, message: `单位成本「${rawCost}」无效：${failure(e)}`}); continue }
          hasPositiveCost = costCents > 0
        }
      }else if(col.cogs >= 0){
        const rawCogs = get('cogs')
        if(rawCogs){
          let cogsCents = 0
          try{ cogsCents = cents(cleanMoney(rawCogs)) }
          catch(e){ errors.push({row: excelRow, message: `已售成本「${rawCogs}」无效：${failure(e)}`}); continue }
          costCents = Math.round(cogsCents / qty)
          hasPositiveCost = cogsCents > 0
        }
      }
    }

    let explicitTracked: boolean | null = null
    if(kind !== 'expense'){
      const parsedTracked = parseTracked(get('tracked'))
      if(parsedTracked === 'invalid'){
        errors.push({row: excelRow, message: `库存管理「${get('tracked')}」无效，请填写：实物、服务 或留空`})
        continue
      }
      explicitTracked = parsedTracked
    }

    const rawCat = get('cat')
    let catId = ''
    let resolvedCatName = '公共费用'
    if(kind === 'expense' && (!rawCat || rawCat === '公共费用')){
      catId = ''
      resolvedCatName = '公共费用'
    }else{
      const catLabel = normCat(rawCat) || '其他项目'
      resolvedCatName = catLabel
      const existingCat = catByName.get(catLabel)
      if(existingCat){
        catId = existingCat
      }else{
        catId = uid()
        const color = colors[base.categories.length % colors.length]
        base.categories.push({id: catId, name: catLabel, color})
        catByName.set(catLabel, catId)
        newCategories++
      }
    }

    let productId = ''
    let isService = false
    if(kind !== 'expense'){
      const spec = normProd(get('spec'))
      const color = normProd(get('color'))
      const key = prodKey(catId, name, spec, color)
      let product = prodByKey.get(key)
      if(!product){
        const hasBuy = boughtKeys.has(buyKey(resolvedCatName, name, spec, color))
        const tracked = explicitTracked !== null
          ? explicitTracked
          : hasBuy
            ? true
            : catId === 'invoice'
              ? false
              : !hasPositiveCost
        if(kind === 'buy' && !tracked){
          errors.push({row: excelRow, message: `「${name}」是服务项目，无法登记进货入库`})
          continue
        }
        const unit = get('unit').slice(0, 6).trim() || defaultUnit[catId] || (tracked ? '件' : '笔')
        product = {
          id: uid(),
          cat: catId,
          name,
          spec,
          color,
          unit,
          tracked,
          warning: tracked ? 3 : 0,
          price: kind === 'sale' ? priceCents : 0
        }
        base.products.push(product)
        prodByKey.set(key, product)
        newProducts++
      }else if(explicitTracked !== null && product.tracked !== explicitTracked){
        errors.push({row: excelRow, message: `「${name}」已为${product.tracked ? '实物' : '服务'}项目，与当前行的库存管理设置冲突`})
        continue
      }
      productId = product.id
      isService = !product.tracked
      if(kind === 'buy' && isService){
        errors.push({row: excelRow, message: `「${name}」是服务项目，无法登记进货入库`})
        continue
      }
    }

    const batchId = get('batchId').replace(/^'/, '').trim().slice(0, 40).trim()
    if(batchId && !/^[a-zA-Z0-9_-]{1,40}$/.test(batchId)){
      errors.push({row: excelRow, message: `组合单号「${batchId}」格式无效，仅支持字母、数字、下划线和短横线`})
      continue
    }

    const party = get('party').slice(0, 60)
    const note = get('note').slice(0, 250)
    const title = kind === 'expense'
      ? (rawKind.endsWith('额外开支')
        ? (name.includes(rawKind) ? name : `${name}（${rawKind}）`).slice(0, 60)
        : name)
      : ''
    const parsedTime = normalizeTime(get('time'))
    const explicitTime = parsedTime ? parsedTime.time : dt.time
    const sortTime = parsedTime ? parsedTime.sortTime : dt.sortTime
    const entry: Entry = {
      id: uid(),
      kind,
      date,
      time: explicitTime ?? '',
      cat: catId,
      product: productId,
      title,
      qty,
      price: priceCents,
      cost: kind === 'sale' && isService ? costCents : 0,
      fees: kind === 'expense' ? 0 : feesCents,
      party,
      note,
      ...(paidCents !== undefined ? {paid: paidCents} : {}),
      ...(batchId ? {batchId} : {})
    }
    parsedItems.push({entry, sortTime})
    preview.push({
      row: excelRow, kind, date, catName: resolvedCatName, name: kind === 'expense' ? title : name,
      qty, price: priceCents, fees: feesCents, party
    })
  }

  if(errors.length){
    return {
      ok: false,
      errors,
      preview: preview.slice(0, 8),
      stats: {totalRows: dataRows.length, newCategories, newProducts, newEntries: parsedItems.length}
    }
  }

  const sortedNew = orderEntriesChronologically(parsedItems)
  const merged: Book = {...base, entries: [...base.entries, ...sortedNew]}
  try{
    calculate(merged, today)
  }catch(e){
    return {
      ok: false,
      errors: [{row: 0, message: '库存与成本试算未通过：' + failure(e) + '（提示：实物商品需先有「进货」行再登记「销售」行）'}],
      preview: preview.slice(0, 8),
      stats: {totalRows: dataRows.length, newCategories, newProducts, newEntries: parsedItems.length}
    }
  }

  return {
    ok: true,
    book: merged,
    errors: [],
    preview: preview.slice(0, 8),
    stats: {totalRows: dataRows.length, newCategories, newProducts, newEntries: parsedItems.length}
  }
}
