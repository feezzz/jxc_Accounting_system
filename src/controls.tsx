import {useEffect,useRef,useState} from 'react'
import {ArrowRight,CalendarDays,Check,ChevronDown,Download,Upload,HardDrive,TriangleAlert,BookOpen,FileSpreadsheet,ShieldCheck,FolderSync,RefreshCw,Unlink} from 'lucide-react'
import {type Account,type BackupMeta,accountNames,backupReminder,download,downloadImportTemplate} from './storage'
import {type SyncState} from './autosync'
import {type Book,type Period,type Stock,calculate,localDate,shift,failure,low,kinds,money} from './ledger'
import {parseCsvImport,type ImportMode,type ImportResult} from './importer'
import {Choice,Modal,Item,AnimatedPop,Segmented} from './ui'
import {ErrorText,type Commit} from './forms'

export function range(key:string,book:Book):Period{
  const today=localDate()
  const start=key==='all'?book.entries.reduce((a,b)=>a<b.date?a:b.date,today):
    key==='month'?today.slice(0,8)+'01':shift(today,1-Number(key))
  return {from:start,to:today}
}
const presets=[['1','今天'],['7','近7天'],['30','近30天'],['month','本月'],['90','近90天'],['all','全部时间']]
export function Dates({value,change,close,open,toggle}:{value:string|Period,change:(v:string|Period)=>void,close:()=>void,open:boolean,toggle:()=>void}){
  const [from,setFrom]=useState(typeof value==='string'?shift(localDate(),-29):value.from)
  const [to,setTo]=useState(typeof value==='string'?localDate():value.to)
  useEffect(()=>{
    if(typeof value!=='string'){setFrom(value.from);setTo(value.to)}
  },[value])
  const label=typeof value==='string'?presets.find(o=>o[0]===value)![1]:value.from.slice(5)+' 至 '+value.to.slice(5)
  function apply(v:string|Period){change(v);close()}
  return <div className="relative">
    <button type="button" className="btn date" onClick={toggle} aria-expanded={open}><CalendarDays size={16}/>{label}<ChevronDown size={15} className="chevron"/></button>
    <AnimatedPop open={open} className="date-pop">
      <div className="presets">{presets.map(([id,name])=><Choice key={id} name={name} active={value===id} action={()=>apply(id)}/>)}</div>
      <form onSubmit={e=>{e.preventDefault();apply({from,to})}}>
        <span>自定义时段</span>
        <input aria-label="开始时间" type="date" min="1900-01-01" value={from} max={to||localDate()} required onChange={e=>setFrom(e.target.value)}/>
        <input aria-label="结束时间" type="date" min={from} value={to} max={localDate()} required onChange={e=>setTo(e.target.value)}/>
        <button className="btn primary">应用</button>
      </form>
    </AnimatedPop>
  </div>
}
export function Books({account,activate}:{account:Account,activate:(v:Account)=>void}){
  return <div className="books">
    {(['mine','demo'] as Account[]).map(id=><button type="button" key={id} onClick={()=>activate(id)} className={account===id?'current':''}>
      <BookOpen size={17}/><span>{accountNames[id]}<small>{id==='demo'?'用示例数据体验功能':'记录自己的真实业务'}</small></span>{account===id?<Check size={16}/>:<ArrowRight size={15}/>}
    </button>)}
  </div>
}
export function Alerts({stocks,go,buy,open}:{stocks:Stock[],go:()=>void,buy:(s:Stock)=>void,open:boolean}){
  const list=stocks.filter(low)
  return <AnimatedPop open={open} className="alerts"><h3><TriangleAlert size={16}/>库存预警 <span>{list.length}</span></h3>
    <div className="results">{list.length?list.map(s=><button type="button" key={s.item.id} onClick={()=>buy(s)}><Item p={s.item}/><span className="warn">剩 {s.qty} {s.item.unit}</span></button>):<p className="muted">所有商品库存充足</p>}</div>
    <button type="button" className="link" onClick={go}>查看预警商品<ArrowRight size={15}/></button>
  </AnimatedPop>
}

export function ImportDialog({book,account,commit,close}:{book:Book,account:Account,commit:Commit,close:()=>void}){
  const fileRef=useRef<HTMLInputElement>(null)
  const [mode,setMode]=useState<ImportMode>('append')
  const [rawText,setRawText]=useState('')
  const [fileName,setFileName]=useState('')
  const [dragging,setDragging]=useState(false)
  const [result,setResult]=useState<ImportResult|null>(null)
  const [error,setError]=useState('')

  function runParse(text:string,nextMode:ImportMode){
    setError('')
    if(!text){setResult(null);return}
    setResult(parseCsvImport(text,book,nextMode))
  }
  async function handleFile(file?:File){
    if(!file)return
    try{
      const text=await file.text()
      setFileName(file.name)
      setRawText(text)
      runParse(text,mode)
    }catch{setError('读取文件失败，请确认是有效的 CSV 表格文件（UTF-8 编码）')}
  }
  function switchMode(nextMode:ImportMode){
    setMode(nextMode)
    if(rawText)runParse(rawText,nextMode)
  }
  function confirmImport(){
    if(!result?.ok||!result.book)return
    try{
      commit(result.book,`已导入 ${result.stats.newEntries} 笔流水`+(result.stats.newProducts?`（自动建档 ${result.stats.newProducts} 个商品）`:''),{burst:{label:'导入完成 ✓',tone:'import'},showAll:mode==='replace'})
    }catch(e){setError(failure(e))}
  }

  return <Modal title="批量导入历史数据（Excel / CSV）" close={close} className="import-modal">
    <div className="modal-body import-body">
      <div className="import-tip">
        <div className="import-tip-copy">
          <b>第一步：下载并填写标准示例表格</b>
          <span>含进货、销售、服务、支出 6 条示例，Excel / WPS 双击即可打开。表格里的新商品会自动建档，期初库存直接填「进货」行即可。</span>
        </div>
        <button type="button" className="btn" onClick={downloadImportTemplate}><FileSpreadsheet size={16}/>下载示例表格 (.csv)</button>
      </div>

      <div className="import-mode-row">
        <span>导入方式（当前账本：<b>{accountNames[account]}</b>）</span>
        <Segmented value={mode} onChange={switchMode} label="导入方式" options={[
          {id:'append',name:'追加到当前账本'},
          {id:'replace',name:'清空并替换账本'}
        ]}/>
      </div>

      <div className={'dropzone'+(dragging?' over':'')+(fileName?' loaded':'')}
        onDragOver={e=>{e.preventDefault();setDragging(true)}}
        onDragLeave={()=>setDragging(false)}
        onDrop={e=>{e.preventDefault();setDragging(false);handleFile(e.dataTransfer.files?.[0])}}
        onClick={()=>fileRef.current?.click()}
        role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')fileRef.current?.click()}}>
        <Upload size={22}/>
        {fileName?<><b>已选择：{fileName}</b><span>点击或拖入新文件可重新解析</span></>:
          <><b>点击选择 CSV 文件，或直接拖拽到此处</b><span>支持本示例表格，也支持直接导入盈记导出的「交易流水」CSV</span></>}
        <input type="file" hidden ref={fileRef} accept=".csv,.txt,text/csv" onChange={e=>{handleFile(e.target.files?.[0]);e.target.value=''}}/>
      </div>

      {result&&result.ok&&<div className="import-ok">
        <div className="import-ok-head"><Check size={17}/>校验通过！可安全导入以下数据</div>
        <div className="import-stats">
          <span>新增流水 <b>{result.stats.newEntries} 笔</b></span>
          <span>自动建档商品 <b>{result.stats.newProducts} 个</b></span>
          {result.stats.newCategories>0&&<span>新建分类 <b>{result.stats.newCategories} 个</b></span>}
        </div>
        {result.preview.length>0&&<div className="import-preview-wrap">
          <table className="import-preview">
            <thead><tr><th>行</th><th>类型</th><th>日期</th><th>分类</th><th>商品 / 支出</th><th className="num">数量</th><th className="num">单价</th></tr></thead>
            <tbody>{result.preview.map(r=><tr key={r.row}>
              <td className="muted">#{r.row}</td>
              <td><span className={'badge '+r.kind}>{kinds[r.kind]}</span></td>
              <td className="muted">{r.date}</td>
              <td>{r.catName}</td>
              <td>{r.name}</td>
              <td className="num">{r.kind==='expense'?'—':r.qty}</td>
              <td className="num">{money(r.price,true)}</td>
            </tr>)}</tbody>
          </table>
          {result.stats.totalRows>result.preview.length&&<div className="muted import-more">仅展示前 {result.preview.length} 条预览，共 {result.stats.totalRows} 条…</div>}
        </div>}
      </div>}

      {result&&!result.ok&&<div className="import-err">
        <b><TriangleAlert size={16}/>发现 {result.errors.length} 处问题，请修改表格后重试：</b>
        <ul>{result.errors.slice(0,10).map((e,i)=><li key={i}>{e.row>0?`第 ${e.row} 行：`:''}{e.message}</li>)}</ul>
        {result.errors.length>10&&<p className="muted">还有 {result.errors.length-10} 条错误未展开…</p>}
      </div>}

      <ErrorText error={error}/>
    </div>
    <div className="modal-foot">
      {mode==='replace'&&result?.ok&&<span className="warn" style={{fontSize:12}}>注意：将替换当前账本原有数据</span>}
      <div className="spacer"/>
      <button type="button" className="btn" onClick={close}>取消</button>
      <button type="button" className={'btn '+(mode==='replace'?'danger':'primary')} disabled={!result?.ok} onClick={confirmImport}>
        {mode==='replace'?'确认替换并导入':'确认追加导入'}
      </button>
    </div>
  </Modal>
}

function formatSyncTime(ts:number){
  if(!ts)return '已授权，变更后自动写入'
  return '上次同步 '+new Date(ts).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
}

export function DataDialog({book,account,backupMeta,syncState,onBindFile,onSyncFileNow,onUnbindFile,onBackedUp,onOpenImport,commit,activate,close}:{
  book:Book,account:Account,backupMeta:BackupMeta,syncState:SyncState,
  onBindFile:()=>Promise<void>|void,onSyncFileNow:()=>Promise<void>|void,onUnbindFile:()=>Promise<void>|void,
  onBackedUp:()=>void,onOpenImport:()=>void,
  commit:Commit,activate:(v:Account)=>void,close:()=>void
}){
  const input=useRef<HTMLInputElement>(null)
  const [incoming,setIncoming]=useState<Book>()
  const [error,setError]=useState('')
  const [syncBusy,setSyncBusy]=useState(false)
  const hint=backupReminder(account,backupMeta,book.entries.length)
  function backup(){
    download(JSON.stringify(book,null,2),accountNames[account]+'备份')
    onBackedUp()
  }
  async function runSyncAction(fn:()=>Promise<void>|void){
    if(syncBusy)return
    setSyncBusy(true)
    try{await fn()}finally{setSyncBusy(false)}
  }
  async function read(file?:File){
    if(!file)return
    setIncoming(undefined);setError('')
    try{
      const parsed=JSON.parse(await file.text())
      calculate(parsed)
      setIncoming(parsed)
    }catch{setError('无法读取这份备份，请选择盈记导出的有效 JSON 账本。')}
  }
  const lastDate=backupMeta.lastBackupAt?new Date(backupMeta.lastBackupAt).toLocaleDateString('zh-CN'):'从未备份'
  const autoSyncCard=(()=>{
    switch(syncState.status){
      case 'unsupported':
        return <div className="autosync-card is-unsupported">
          <div className="autosync-head">
            <span className="autosync-title"><FolderSync size={15}/>本地文件直连自动备份</span>
            <span className="autosync-pill">不支持</span>
          </div>
          <div className="autosync-desc">当前浏览器暂不支持直连本地文件，可使用 Chrome / Edge 桌面版，或通过下方按钮手动导出 JSON 备份。</div>
        </div>
      case 'unbound':
        return <div className="autosync-card">
          <div className="autosync-head">
            <span className="autosync-title"><FolderSync size={15}/>本地文件直连自动备份</span>
            <span className="autosync-pill">未绑定</span>
          </div>
          <div className="autosync-desc">绑定一个本地 JSON 文件后，每次记账、修改或撤销将自动写入磁盘，清缓存也不怕丢账。</div>
          <div className="autosync-actions">
            <button type="button" className="btn autosync-main" disabled={syncBusy} onClick={()=>runSyncAction(onBindFile)}>
              <FolderSync size={15}/>绑定本地备份文件
            </button>
          </div>
        </div>
      case 'ready':
        return <div className="autosync-card is-ready">
          <div className="autosync-head">
            <span className="autosync-title"><FolderSync size={15}/>本地文件直连自动备份</span>
            <span className="autosync-pill">已直连</span>
          </div>
          <div className="autosync-file">
            <strong title={syncState.fileName}>{syncState.fileName}</strong>
            <span>{formatSyncTime(syncState.lastSyncedAt)}</span>
          </div>
          <div className="autosync-actions">
            <button type="button" className="btn autosync-main" disabled={syncBusy} onClick={()=>runSyncAction(onSyncFileNow)}>
              <RefreshCw size={14}/>立即同步
            </button>
            <button type="button" className="btn" disabled={syncBusy} onClick={()=>runSyncAction(onUnbindFile)}>
              <Unlink size={14}/>解除绑定
            </button>
          </div>
        </div>
      case 'needs-permission':
        return <div className="autosync-card is-warn">
          <div className="autosync-head">
            <span className="autosync-title"><TriangleAlert size={15}/>本地文件直连自动备份</span>
            <span className="autosync-pill">需重新授权</span>
          </div>
          <div className="autosync-file">
            <strong title={syncState.fileName}>{syncState.fileName}</strong>
            <span>等待写入授权</span>
          </div>
          <div className="autosync-desc">浏览器重启后出于安全策略会暂停静默写入，点击下方按钮授权即可恢复自动备份。</div>
          <div className="autosync-actions">
            <button type="button" className="btn primary autosync-main" disabled={syncBusy} onClick={()=>runSyncAction(onSyncFileNow)}>
              <RefreshCw size={14}/>重新授权并同步
            </button>
            <button type="button" className="btn" disabled={syncBusy} onClick={()=>runSyncAction(onUnbindFile)}>
              <Unlink size={14}/>解除绑定
            </button>
          </div>
        </div>
      case 'error':
        return <div className="autosync-card is-error">
          <div className="autosync-head">
            <span className="autosync-title"><TriangleAlert size={15}/>本地文件直连自动备份</span>
            <span className="autosync-pill">同步失败</span>
          </div>
          {syncState.fileName&&<div className="autosync-file">
            <strong title={syncState.fileName}>{syncState.fileName}</strong>
            <span>写入异常</span>
          </div>}
          <div className="autosync-desc">写入失败：{syncState.reason}</div>
          <div className="autosync-actions">
            {syncState.fileName?<button type="button" className="btn primary autosync-main" disabled={syncBusy} onClick={()=>runSyncAction(onSyncFileNow)}>
              <RefreshCw size={14}/>立即同步
            </button>:<button type="button" className="btn primary autosync-main" disabled={syncBusy} onClick={()=>runSyncAction(onBindFile)}>
              <FolderSync size={15}/>绑定本地备份文件
            </button>}
            <button type="button" className="btn" disabled={syncBusy} onClick={()=>runSyncAction(onUnbindFile)}>
              <Unlink size={14}/>解除绑定
            </button>
          </div>
        </div>
    }
  })()
  return <Modal title="账本与数据管理" close={close} small>
    <div className="modal-body data-body">
      <Books account={account} activate={activate}/>
      <p><HardDrive size={17}/>当前账本有 <b>{book.products.length}</b> 个商品或服务，<b>{book.entries.length}</b> 笔流水</p>
      <div className={'backup-status'+(hint?' due':'')}>
        <ShieldCheck size={16}/>
        <span>{hint?`${hint}，建议点击下方导出或同步备份`:`上次备份：${lastDate}`}</span>
      </div>
      {autoSyncCard}
      <div className="muted">数据 100% 保存在当前浏览器本地，个人使用可轻松存储上万笔流水。清理浏览器缓存或更换电脑前请先导出 JSON 备份。</div>
      <div className="data-buttons">
        <button type="button" className="btn primary" onClick={backup}><Download size={16}/>导出 JSON 备份</button>
        <button type="button" className="btn" onClick={()=>input.current?.click()}><Upload size={16}/>恢复 JSON</button>
        <input type="file" hidden ref={input} accept=".json,application/json" onChange={e=>{read(e.target.files?.[0]);e.target.value=''}}/>
      </div>
      <div className="data-import-card">
        <div>
          <b>从 Excel / CSV 迁入历史记录</b>
          <span>下载标准示例表格填好历史进销存，一键批量导入</span>
        </div>
        <button type="button" className="btn" onClick={onOpenImport}><FileSpreadsheet size={15}/>批量导入</button>
      </div>
      {incoming&&<div className="restore">
        <p>导入的 {incoming.products.length} 个商品和 {incoming.entries.length} 笔流水将替换「{accountNames[account]}」的全部数据。请先备份当前账本。</p>
        <button type="button" className="btn danger" onClick={()=>{try{commit(incoming,'备份已恢复',{isRestore:true,showAll:true})}catch(e){setError(failure(e))}}}>确认替换当前账本</button>
      </div>}
      <ErrorText error={error}/>
    </div>
  </Modal>
}
export function Help({close}:{close:()=>void}){
  return <Modal title="使用说明与快捷键" close={close} small><div className="modal-body guide">
    <h3>切换风格与轻量体验</h3><p>顶栏可随时一键切换「手账涂鸦 / 卡通商店 / 日式日常」三套主题，平时零后台动画空转，仅在记账与交互瞬间触发轻快特效。</p>
    <h3>导入历史记录</h3><p>点击「批量导入」可下载中文示例表格（Excel / WPS 直接打开），按格式填入期初进货、历史销售与支出，上传后系统自动校验库存并批量建档。</p>
    <h3>快捷操作与防误删</h3><p>在无输入焦点时，按 <b>S</b> 销售开单、<b>B</b> 进货入库、<b>E</b> 记支出、<b>I</b> 批量导入、<b>Ctrl+K</b> 打开全局命令面板。单据详情支持「再记一笔」快速复购，删除单据后 5 秒内可在提示条一键撤销。</p>
    <h3>成本核算与本地数据</h3><p>净利润 = 销售总额 − 已售成本 − 费用支出。商品采用移动加权平均成本。数据完全保存在当前浏览器本地，请固定浏览器和文件路径，并定期在「账本与数据」导出 JSON 备份。</p>
  </div></Modal>
}
