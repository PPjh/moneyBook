/* ===================== 固定备份文件夹 ===================== */
var backupDirectory = null, backupLocationReady = false, backupLocationError = '', backupPermissionState = 'prompt', backupAccessBlocked = false, backupBusy = false, backupPicking = false;

function folderBackupSupported(){
  if(platform) return true;
  return !!(window.isSecureContext && typeof window.showDirectoryPicker === 'function' && window.indexedDB);
}
/* 目录句柄通过 IndexedDB 持久化，绝对路径和句柄不进入可导出的账本。 */
function backupDirectoryStore(operation, handle){
  return new Promise(function(resolve, reject){
    var request = window.indexedDB.open('jz.backup.location.v1', 1), settled = false;
    function fail(error){ if(!settled){ settled = true; reject(error || new Error('无法保存文件夹设置')); } }
    request.onupgradeneeded = function(){ request.result.createObjectStore('locations'); };
    request.onerror = function(){ fail(request.error); };
    request.onblocked = function(){ fail(new Error('请关闭其他窗口后重新设置备份位置')); };
    request.onsuccess = function(){
      var db = request.result;
      if(settled){ db.close(); return; }
      try{
        var transaction = db.transaction('locations', operation === 'get' ? 'readonly' : 'readwrite');
        var store = transaction.objectStore('locations'), result;
        var job = operation === 'get' ? store.get('directory') : operation === 'put' ? store.put(handle, 'directory') : store.delete('directory');
        job.onsuccess = function(){ result = job.result; };
        transaction.oncomplete = function(){ db.close(); if(!settled){ settled = true; resolve(result); } };
        transaction.onerror = transaction.onabort = function(){ db.close(); fail(transaction.error); };
      }catch(e){ db.close(); fail(e); }
    };
  });
}
async function restoreBackupDirectory(){
  try{
    if(platform){
      var folder = platform.folder(); backupDirectory = folder.selected ? { name:folder.name } : null;
      backupPermissionState = folder.granted ? 'granted' : 'denied'; backupLocationError = folder.error || '';
      backupLocationReady = true; renderBackupLocation(); setTimeout(maybeAutoExport, 1500); return;
    }
    if(folderBackupSupported() && cfg.backupTarget === 'folder'){
      var handle = await backupDirectoryStore('get');
      if(handle && handle.kind === 'directory'){
        backupDirectory = handle;
        backupPermissionState = handle.queryPermission ? await handle.queryPermission({ mode:'readwrite' }) : 'prompt';
      }
    }
  }catch(e){ backupLocationError = '位置读取失败，请重新选择文件夹'; }
  backupLocationReady = true; renderBackupLocation();
  if(cfg.backupTarget === 'folder') setTimeout(maybeAutoExport, 1500);
}
function renderBackupLocation(){
  var supported = folderBackupSupported(), folderMode = cfg.backupTarget === 'folder';
  $('backupFolderRow').disabled = !backupLocationReady || backupBusy || backupPicking;
  $('backupFolderAction').textContent = !supported ? '普通下载' : backupDirectory && folderMode ? '更换 ›' : '选择文件夹 ›';
  $('backupFolderInfo').textContent = !backupLocationReady ? '正在读取备份位置…' : backupLocationError ? (backupDirectory ? backupDirectory.name + ' · ' : '') + backupLocationError : (!supported ?
    '当前浏览器不支持固定文件夹，请使用新版 Chrome；仍可下载备份' : folderMode ? (backupDirectory ?
    backupDirectory.name + (backupPermissionState === 'denied' ? (platform ? ' · 访问已失效，请重新选择文件夹' : ' · 访问被拒绝，请检查浏览器权限') :
      backupPermissionState === 'prompt' ? ' · 位置已记住，备份时确认访问' : ' · 后续备份均保存到此文件夹') :
    '尚未选择，点击设置手机上的固定文件夹') : '普通下载 · 可点击改为固定文件夹');
  $('resetBackupFolderRow').hidden = !folderMode || !backupDirectory;
  $('downloadBackupRow').hidden = !folderMode;
  $('autoBackupHint').textContent = folderMode ? '打开应用或解锁时按周期写入固定文件夹，授权失效会提示' : '按周期请求下载，请在浏览器下载记录中确认';
  $('lastExportInfo').textContent = folderMode ? (cfg.lastFolderBackup ? '上次成功备份 ' + stamp(cfg.lastFolderBackup) : '还没有写入固定文件夹') :
    (cfg.lastExport ? '上次导出 ' + stamp(cfg.lastExport) : '还没有导出过');
  $('backupNowRow').disabled = backupBusy || backupPicking || !backupLocationReady;
  $('resetBackupFolderRow').disabled = backupBusy || backupPicking;
  var permissionAttention = backupPermissionState === 'denied' || backupAccessBlocked || (backupPermissionState !== 'granted' && folderBackupDue());
  var attention = folderMode && backupLocationReady && (!supported || backupLocationError || !backupDirectory || permissionAttention);
  $('backupLocationWarning').hidden = !(attention && records.length && (cfg.autoExport !== 'off' || backupDirectory));
  $('backupLocationWarningText').textContent = backupLocationError || (!supported ? '当前浏览器不支持固定文件夹，请升级 Chrome 或临时下载备份。' :
    !backupDirectory ? '尚未选择固定备份文件夹，请设置后启用文件备份。' : backupPermissionState === 'denied' ?
    (platform ? '备份文件夹访问已失效，请在「我的」重新选择备份位置。' : '备份文件夹访问被拒绝，请在「我的」检查备份位置和浏览器权限。') : '备份尚未完成，需要确认文件夹访问；请在「我的」点击「立即备份」。');
}
function folderBackupDue(){
  var interval = EXPORT_MS[cfg.autoExport] || 0;
  return interval > 0 && records.length > 0 && Date.now() - (cfg.lastFolderBackup || 0) >= interval;
}
async function chooseBackupDirectory(){
  if(state.locked || backupBusy || backupPicking) return false;
  if(platform){
    backupPicking = true; renderBackupLocation();
    try{
      var chosen = await platform.chooseFolder();
      backupDirectory = { name:chosen.name }; cfg = loadJSON(KEY_CFG, cfg);
      backupPermissionState = chosen.granted ? 'granted' : 'denied'; backupAccessBlocked = false; backupLocationError = '';
      toast('备份位置已固定为「' + chosen.name + '」'); return true;
    }catch(error){ nativeFileError(error); return false; }
    finally{ backupPicking = false; renderBackupLocation(); }
  }
  if(!folderBackupSupported()){ toast('当前浏览器不支持固定文件夹，请使用新版 Chrome；可先下载备份'); return false; }
  backupPicking = true; renderBackupLocation();
  try{
    // 先在点击手势中唤起选择器，之后再执行异步持久化。
    var handle = await window.showDirectoryPicker({ id:'moneybook-backup', mode:'readwrite', startIn:backupDirectory || 'downloads' });
    await backupDirectoryStore('put', handle);
    var previousTarget = cfg.backupTarget, previousTime = cfg.lastFolderBackup;
    cfg.backupTarget = 'folder'; cfg.lastFolderBackup = 0;
    if(!persistCfg()){
      cfg.backupTarget = previousTarget; cfg.lastFolderBackup = previousTime;
      await backupDirectoryStore(backupDirectory ? 'put' : 'delete', backupDirectory);
      return false;
    }
    backupDirectory = handle; backupPermissionState = 'granted'; backupAccessBlocked = false; backupLocationError = '';
    renderBackupLocation(); toast('备份位置已固定为「' + handle.name + '」'); return true;
  }catch(e){
    if(e.name !== 'AbortError') toast('备份位置未能保存，请检查浏览器权限后重试');
    return false;
  }finally{ backupPicking = false; renderBackupLocation(); }
}
async function resetBackupDirectory(){
  if(backupBusy || !confirm('停用固定备份位置并恢复普通下载？文件夹中的已有备份会保留。')) return;
  if(platform){
    backupBusy = true; renderBackupLocation();
    try{
      await platform.forgetFolder(); cfg = loadJSON(KEY_CFG, cfg); backupDirectory = null;
      backupPermissionState = 'prompt'; backupAccessBlocked = false; backupLocationError = '';
      toast('固定位置已停用，已有备份保留；仍可另外保存文件');
    }catch(error){ nativeFileError(error); }
    finally{ backupBusy = false; renderBackupLocation(); } return;
  }
  var previous = cfg.backupTarget; cfg.backupTarget = 'download';
  if(!persistCfg()){ cfg.backupTarget = previous; return; }
  backupDirectory = null; backupPermissionState = 'prompt'; backupAccessBlocked = false; backupLocationError = '';
  try{ await backupDirectoryStore('delete'); }catch(e){} // 已停用，不再访问旧位置。
  renderBackupLocation(); toast('已恢复普通下载，原有备份文件已保留');
}
async function backupToDirectory(manual){
  if(state.locked || backupBusy || !records.length || !backupLocationReady) return false;
  if(!backupDirectory){
    if(!manual || !await chooseBackupDirectory()) return false;
  }
  if(platform){
    if(!platform.folder().granted){
      if(!manual || !await chooseBackupDirectory()) return false;
    }
    backupBusy = true; renderBackupLocation();
    try{
      if(manual) snapshot('manual');
      await platform.backup(); cfg = loadJSON(KEY_CFG, cfg);
      backupPermissionState = 'granted'; backupAccessBlocked = false; backupLocationError = '';
      if(!state.locked) toast('已备份 ' + records.length + ' 条到「' + backupDirectory.name + '」'); return true;
    }catch(error){
      backupLocationError = error.message; backupAccessBlocked = true;
      if(!state.locked) toast('备份失败：' + error.message); return false;
    }finally{ backupBusy = false; renderBackupLocation(); }
  }
  backupBusy = true; renderBackupLocation();
  var writable, createdFileName = null;
  try{
    var permission = backupDirectory.queryPermission ? await backupDirectory.queryPermission({ mode:'readwrite' }) : 'prompt';
    if(permission !== 'granted' && manual && backupDirectory.requestPermission){
      permission = await backupDirectory.requestPermission({ mode:'readwrite' });
    }
    backupPermissionState = permission;
    if(permission !== 'granted'){
      backupAccessBlocked = true; if(manual) toast('尚未获得写入权限，请重新授权或更换备份文件夹'); return false;
    }
    if(state.locked) return false;
    var text = backupJSON(), count = records.length;
    if(manual) snapshot('manual');
    var fileName = backupFileName('json').replace(/\.json$/, '-' + uid().slice(-5) + '.json');
    // 不覆盖历史备份；同名时另取名称。
    for(var attempt=0;attempt<5;attempt++){
      try{ await backupDirectory.getFileHandle(fileName); fileName = backupFileName('json').replace(/\.json$/, '-' + uid() + '.json'); }
      catch(e){ if(e.name === 'NotFoundError') break; throw e; }
      if(attempt === 4) throw new Error('无法生成新的备份文件名，请重试');
    }
    var file = await backupDirectory.getFileHandle(fileName, { create:true }); createdFileName = fileName;
    writable = await file.createWritable();
    await writable.write(text); await writable.close(); writable = null; createdFileName = null;
    cfg.lastFolderBackup = Date.now(); cfg.lastExport = cfg.lastFolderBackup;
    var settingsSaved = persistCfg();
    backupPermissionState = 'granted'; backupAccessBlocked = false; backupLocationError = '';
    if(!state.locked) toast('已备份 ' + count + ' 条到「' + backupDirectory.name + '」' + (settingsSaved ? '' : '；备份时间未能保存'));
    return true;
  }catch(e){
    if(writable && writable.abort){ try{ await writable.abort(); }catch(abortError){} }
    if(createdFileName){ try{ await backupDirectory.removeEntry(createdFileName); }catch(cleanupError){} }
    if(e.name === 'NotAllowedError' || e.name === 'SecurityError'){ backupPermissionState = 'denied'; backupAccessBlocked = true; }
    backupLocationError = e.name === 'QuotaExceededError' ? '设备存储空间不足，请释放空间后重试' :
      e.name === 'NotFoundError' ? '文件夹已移动或删除，请重新选择' : backupPermissionState === 'denied' ? '缺少写入权限，请重新授权' : '备份未完成，请检查文件夹或存储空间后重试';
    if(!state.locked) toast('备份失败：' + backupLocationError);
    return false;
  }finally{ backupBusy = false; renderBackupLocation(); }
}
function downloadBackupCopy(updateTime){
  if(!records.length){ toast('还没有记录可备份'); return; }
  snapshot('manual');
  if(platform){
    return platform.saveFile(backupFileName('json'), backupJSON(), 'application/json').then(function(){
      if(updateTime){ cfg.lastExport = Date.now(); persistCfg(); }
      renderMe(); toast('备份文件已保存');
    }, nativeFileError);
  }
  if(downloadText(backupFileName('json'), backupJSON(), 'application/json')){
    if(updateTime){ cfg.lastExport = Date.now(); persistCfg(); }
    renderMe();
    toast('已请求导出 ' + records.length + ' 条，请确认下载文件');
  }
}
function doBackupNow(){
  if(!records.length){ toast('还没有记录可备份'); return; }
  if(cfg.backupTarget === 'folder') return backupToDirectory(true);
  downloadBackupCopy(true);
}
function maybeAutoExport(){
  if(platform && platform.pickerBusy()) return;
  var iv = EXPORT_MS[cfg.autoExport] || 0;
  if(!iv || !records.length || state.locked) return;
  if(cfg.backupTarget === 'folder'){
    if(!backupLocationReady || !backupDirectory || Date.now() - (cfg.lastFolderBackup || 0) < iv) return;
    return backupToDirectory(false);
  }
  if(platform) return; // Never open a document picker automatically without a user gesture.
  if(Date.now() - (cfg.lastExport || 0) < iv) return;
  if(downloadText(backupFileName('json'), backupJSON(), 'application/json')){
    cfg.lastExport = Date.now(); persistCfg(); renderMe();
    setTimeout(function(){ toast('已请求自动备份，请在下载记录中确认'); }, 1200);
  }
}
function readFileText(file, cb){
  if(file && typeof file.text === 'function'){
    file.text().then(cb, function(){ toast('读取文件失败'); });
    return;
  }
  var fr = new FileReader();
  fr.onload = function(){ cb(String(fr.result)); };
  fr.onerror = function(){ toast('读取文件失败'); };
  fr.readAsText(file);
}
function nativeFileError(error){ if(error.message !== '已取消') toast('操作未完成：' + error.message); }
