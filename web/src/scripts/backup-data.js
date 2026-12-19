/* ===================== 备份与恢复 ===================== */
/* 两条独立的防线：
   1) 本机快照（自动，每天一次，滚动保留 10 份）——防手滑、防导入覆盖、防数据损坏
   2) 导出成文件（自动或手动）——真正的异地备份，卸载/清缓存也能救回来          */
var BK_KEY = 'jz.backups.v1', BK_KEEP = 10;
var EXPORT_MS = { off:0, daily:86400000, weekly:604800000, monthly:2592000000 };

function cmpAsc(a, b){ if(a.date !== b.date) return a.date < b.date ? -1 : 1; return (a.ts||0) - (b.ts||0); }
function stamp(ts){
  var d = new Date(ts||Date.now());
  return ymd(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function loadBackups(){
  if(platform) return platform.snapshots();
  var a = loadJSON(BK_KEY, []);
  return Array.isArray(a) ? a.filter(function(b){ return b && Array.isArray(b.rows); }) : [];
}
function saveBackups(list){
  if(platform){ try{ return platform.retainSnapshots(list); }catch(e){ return false; } }
  for(var attempt = 0; attempt < 5; attempt++){
    try{ store.setItem(BK_KEY, JSON.stringify(list)); return true; }
    catch(e){
      if(list.length <= 1) return false;
      list = list.slice(0, Math.ceil(list.length/2));   // 空间不够就砍掉旧的一半再试
    }
  }
  return false;
}
function snapshot(reason){
  if(!cfg.snapOn && reason === 'daily') return null;
  if(!records.length) return null;
  if(platform){ try{ return platform.snapshot(reason); }catch(e){ return null; } }
  var today = todayStr(), list = loadBackups();
  list = list.filter(function(b){ return !(b.date === today && b.reason === reason); });
  list.unshift({ ts: Date.now(), date: today, reason: reason, n: records.length,
                 total: sumCents(records.filter(function(r){ return r.type === 'expense'; })),
                 rows: records, config:{ budgets:cfg.budgets } });
  return saveBackups(list.slice(0, BK_KEEP)) ? list[0] : null;
}
function buildBackup(){
  var ds = records.map(function(r){ return r.date; }).sort();
  return {
    app: '轻记账', version: 1, appVersion: platform ? 'android-' + platform.version : APP_VERSION, exportedAt: new Date().toISOString(),
    count: records.length,
    range: ds.length ? [ds[0], ds[ds.length-1]] : null,
    records: records.slice().sort(cmpAsc).map(function(r){
      return { id:r.id, type:r.type, amount:r.amount, cat:r.cat, note:r.note||'', date:r.date, ts:r.ts||0 };
    }),
    config: { lastCat: Object.assign({}, cfg.lastCat, {expense:canonicalCategory('expense', cfg.lastCat.expense)}), budgets: cfg.budgets, theme: cfg.theme }    // 刻意不导出 PIN
  };
}
function backupJSON(){ return JSON.stringify(buildBackup(), null, 2); }

function csvCell(v){
  v = String(v == null ? '' : v);
  if(/^[\s]*[=+\-@\t\r]/.test(v)) v = "'" + v; // 防止备注被表格软件解释为公式
  return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
function toCSV(){
  var out = [['日期','类型','分类','金额(元)','备注'].join(',')];
  records.slice().sort(cmpAsc).forEach(function(r){
    out.push([r.date, r.type === 'expense' ? '支出' : '收入', r.cat, (r.amount/100).toFixed(2), r.note||'']
      .map(csvCell).join(','));
  });
  return '\ufeff' + out.join('\r\n');   // BOM：让 Excel 正确识别中文
}
function backupFileName(ext){
  var d = new Date();
  return '轻记账-备份-' + ymd(d) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()) + '-' + String(d.getMilliseconds()).padStart(3,'0') + '.' + ext;
}

function downloadText(name, text, mime){
  if(platform){
    platform.saveFile(name, text, mime || 'application/json').then(function(){ toast('文件已保存'); }, nativeFileError);
    return true;
  }
  try{
    var blob = new Blob([text], { type: (mime || 'application/json') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ try{ URL.revokeObjectURL(url); if(a.parentNode) a.parentNode.removeChild(a); }catch(e){} }, 4000);
    return true;
  }catch(e){ toast('导出失败：' + e.message); return false; }
}

/* 归一化：既接受自家备份，也接受裸数组；坏数据跳过而不是整体失败 */
function normalizeRows(rows){
  var out = [], bad = 0, seen = Object.create(null);
  (rows || []).forEach(function(r){
    if(!r || typeof r !== 'object'){ bad++; return; }
    var amt = Number(r.amount);
    var date = String(r.date || '');
    if((typeof r.amount !== 'number' && typeof r.amount !== 'string') || !Number.isSafeInteger(amt) || amt <= 0 || amt > MAX_CENTS || !validDate(date)){ bad++; return; }
    var row = { type: r.type === 'income' ? 'income' : 'expense', amount: amt,
               cat: String(r.cat || '其他').slice(0, 12), note: String(r.note || '').slice(0, 40),
               date: date, ts: Number.isFinite(Number(r.ts)) ? Number(r.ts) : 0 };
    var base = r.id ? String(r.id).slice(0,120) : legacyId(row), id = base, suffix = 1;
    while(seen[id]) id = base + '-duplicate-' + suffix++;
    seen[id] = 1; row.id = id;
    // Preserve legacy IDs derived from the original name before applying the category alias.
    row.cat = canonicalCategory(row.type, row.cat); out.push(row);
  });
  return { records: out, bad: bad };
}
function parseBackupText(text){
  var data;
  try{ data = JSON.parse(String(text).replace(/^\ufeff/, '')); }
  catch(e){ return { ok:false, error:'这不是合法的 JSON 文件' }; }
  var rows = null, meta = {};
  if(Array.isArray(data)) rows = data;
  else if(data && Array.isArray(data.records)){
    rows = data.records;
    meta = { app:data.app, exportedAt:data.exportedAt, count:data.count, config:data.config };
  }
  if(!rows) return { ok:false, error:'文件里找不到 records 数组' };
  var norm = normalizeRows(rows);
  if(!norm.records.length) return { ok:false, error:'文件里没有可用的记录' + (norm.bad ? '（跳过 ' + norm.bad + ' 条）' : '') };
  var ds = norm.records.map(function(r){ return r.date; }).sort();
  meta.range = meta.range || [ds[0], ds[ds.length-1]];
  meta.count = norm.records.length;
  return { ok:true, records: norm.records, bad: norm.bad, meta: meta };
}
function applyImport(rows, mode, config){
  if(platform){
    try{
      var result = platform.importRows(rows, mode, config, recordsBaseline);
      records = loadJSON(KEY_REC, []); recordsBaseline = store.getItem(KEY_REC); cfg = loadJSON(KEY_CFG, cfg);
      recoveryNeeded = false; $('recoveryWarning').hidden = true; resetFilters();
      if(records.length && !records.some(function(r){ return r.date.slice(0,7) === state.month; })) state.month = records.slice().sort(cmpAsc).pop().date.slice(0,7);
      refresh(); return result;
    }catch(error){ toast('恢复未完成：' + error.message); return { ok:false }; }
  }
  if(records.length && !snapshot('import')){ toast('无法创建恢复前快照，请先导出备份并释放存储空间'); return { ok:false }; }
  var before = records.length, added = 0;
  var next = records.slice(), budgetSaved = true;
  if(mode === 'replace'){
    next = rows.slice();
    added = next.length;
  } else {
    var have = Object.create(null);
    records.forEach(function(r){ have[r.id] = 1; });
    rows.forEach(function(r){ if(!have[r.id]){ have[r.id] = 1; next.push(r); added++; } });
  }
  if(!commitRecords(next, true)) return { ok:false };
  if(mode === 'replace' && config && typeof config === 'object'){
    var budgets = {};
    Object.keys(config.budgets || {}).forEach(function(ym){
      var v = config.budgets[ym]; if(validMonth(ym) && Number.isSafeInteger(v) && v > 0 && v <= MAX_CENTS) budgets[ym] = v;
    });
    var oldBudgets = cfg.budgets; cfg.budgets = budgets;
    if(!persistCfg()){ cfg.budgets = oldBudgets; budgetSaved = false; }
  }
  resetFilters();
  if(records.length){
    var last = records.slice().sort(cmpAsc).pop();
    if(last && !records.some(function(r){ return r.date.slice(0,7) === state.month; })) state.month = last.date.slice(0,7);
  }
  renderList(); renderStats(); renderMe();
  return { ok:true, before: before, after: records.length, added: added, budgetSaved:budgetSaved };
}
