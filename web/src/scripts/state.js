function toast(msg, action){
  var t = $('toast'), undo = $('toastUndo');
  t.textContent = msg; t.appendChild(undo); undo.hidden = !action;
  undo.onclick = action || null;
  t.classList.toggle('has-action', !!action); t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(function(){ t.classList.remove('show'); t.classList.remove('has-action'); undo.hidden = true; undo.onclick = null; }, action ? 8000 : 2600);
}

/* ===================== 状态 ===================== */
var loadedRecords = loadJSON(KEY_REC, []);
if(!Array.isArray(loadedRecords)){ readErrors[KEY_REC] = true; loadedRecords = []; }
var normalized = normalizeRows(loadedRecords);
var records = normalized.records;
var recoveryNeeded = !!readErrors[KEY_REC] || normalized.bad > 0;
var recordsBaseline = store.getItem(KEY_REC);

var cfg = loadJSON(KEY_CFG, {});
cfg = Object.assign({ pin:null, lockDelay:60000, lastCat:{ expense:'餐饮', income:'工资' },
                      snapOn:true, autoExport:'weekly', lastSnap:'', lastExport:0, theme:'system', budgets:{},
                      backupTarget:folderBackupSupported() ? 'folder' : 'download', lastFolderBackup:0 }, cfg);
if(cfg.backupTarget !== 'folder') cfg.backupTarget = 'download';
if(!cfg.lastCat || typeof cfg.lastCat !== 'object') cfg.lastCat = { expense:'餐饮', income:'工资' };
if(!cfg.budgets || typeof cfg.budgets !== 'object' || Array.isArray(cfg.budgets)) cfg.budgets = {};
if(cfg.pin && (typeof cfg.pin.salt !== 'string' || typeof cfg.pin.hash !== 'string' || !/^[4-6]$/.test(String(cfg.pin.len)))) cfg.pin = null;
if([0,60000,300000,1800000,-1].indexOf(cfg.lockDelay) < 0) cfg.lockDelay = 60000;

var state = { month: curMonth(), statType:'expense', trendRange:6, trendEnd:null, rankSort:'amount', editing:null, entryType:'expense', entryCat:null, locked:false,
              calendarOpen:false, calendarDate:'', query:'', listType:'all', category:'', allMonths:false, limit:100 };

function persistCfg(){ return saveJSON(KEY_CFG, cfg); }
/* 先写入成功再更新内存，避免空间不足时误报成功；检测并发窗口的旧账本写入。 */
function commitRecords(next, recovering){
  if(state.locked) return false;
  var latest;
  try{ latest = store.getItem(KEY_REC); }catch(e){ toast('无法读取本机存储，请保留当前页面并导出备份'); return false; }
  if(latest !== recordsBaseline){
    $('conflictWarning').hidden = false;
    toast('另一个窗口已修改账本，请重新加载后再保存'); return false;
  }
  if(recoveryNeeded){
    if(!recovering){ toast('账本格式异常，请先导出原始数据并从备份恢复'); return false; }
    if(!saveJSON('jz.recovery.v1', { raw:recordsBaseline, savedAt:Date.now() })) return false;
  }
  var sum = sumCents(next);
  if(!Number.isSafeInteger(sum)){ toast('账本总金额超出安全范围'); return false; }
  if(!saveJSON(KEY_REC, next)) return false;
  records = next; recordsBaseline = store.getItem(KEY_REC);
  recoveryNeeded = false; $('recoveryWarning').hidden = true;
  return true;
}

function applyTheme(){
  var theme = ['light','dark'].indexOf(cfg.theme) >= 0 ? cfg.theme : 'system';
  document.documentElement.dataset.theme = theme;
  $('themeSelect').value = theme;
  if(platform) platform.theme(theme);
}
function showModal(id){
  setSearchOpen(false);
  var el = $(id); el.inert = false; el.classList.add('show');
  $('modalBackdrop').hidden = false; $('app').inert = true; $('fab').inert = true;
}
function hideModal(id){
  $(id).classList.remove('show'); $(id).inert = true;
  $('modalBackdrop').hidden = true; $('app').inert = state.locked; $('fab').inert = state.locked;
}
function refresh(){ renderList(); renderStats(); renderMe(); }
