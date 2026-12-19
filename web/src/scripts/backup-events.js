/* ---- 备份相关交互 ---- */
$('snapSwitch').onclick = function(){
  var previous = cfg.snapOn;
  cfg.snapOn = !(cfg.snapOn !== false);
  if(!persistCfg()){ cfg.snapOn = previous; return; }
  renderMe();
  toast(cfg.snapOn ? '已开启自动快照' : '已关闭自动快照');
};
$('autoExport').onchange = function(){
  var previous = cfg.autoExport, previousTime = cfg.lastExport;
  cfg.autoExport = this.value;
  if(this.value !== 'off' && !cfg.lastExport) cfg.lastExport = Date.now();  // 开启后不要立刻弹一个文件
  if(!persistCfg()){ cfg.autoExport = previous; cfg.lastExport = previousTime; renderMe(); return; }
  renderMe();
  toast(this.value === 'off' ? '已关闭自动导出' : '已开启自动导出');
};
$('backupNowRow').onclick = doBackupNow;
$('backupFolderRow').onclick = chooseBackupDirectory;
$('resetBackupFolderRow').onclick = resetBackupDirectory;
$('downloadBackupRow').onclick = function(){ downloadBackupCopy(false); };
$('openBackupSettings').onclick = function(){ switchView('me'); $('backupFolderRow').focus(); };
$('csvRow').onclick = function(){
  if(!records.length){ toast('还没有记录可导出'); return; }
  if(platform){ platform.saveFile(backupFileName('csv'), toCSV(), 'text/csv').then(function(){ toast('CSV 文件已保存'); }, nativeFileError); return; }
  if(downloadText(backupFileName('csv'), toCSV(), 'text/csv')) toast('CSV 已导出（' + records.length + ' 条）');
};
$('snapListRow').onclick = openSnapList;
$('updateNow').onclick = function(){
  if($('sheet').classList.contains('show') && ($('amt').value || $('note').value) && !confirm('当前有未保存的记录，更新会丢弃输入。确定立即更新？')) return;
  location.reload();
};
$('updateLater').onclick = function(){ $('updateBar').hidden = true; };
$('panelClose').onclick = closePanel;
$('restoreFileRow').onclick = function(){
  if(platform){ platform.importFile().then(function(text){
    var parsed = parseBackupText(text);
    if(!parsed.ok){ alert('无法恢复：' + parsed.error); return; }
    openRestorePreview(parsed.records, parsed.meta, false, -1);
  }, nativeFileError); return; }
  $('fileInput').click();
};
$('fileInput').onchange = function(){
  var f = this.files && this.files[0];
  if(!f) return;
  this.value = '';
  if(f.size > 20 * 1024 * 1024){ alert('备份超过 20 MB，请拆分文件后再恢复'); return; }
  readFileText(f, function(text){
    var parsed = parseBackupText(text);
    if(!parsed.ok){ alert('无法恢复：' + parsed.error); return; }
    if(parsed.bad) toast('已跳过 ' + parsed.bad + ' 条损坏数据');
    openRestorePreview(parsed.records, parsed.meta, false, -1);
  });
};
$('panelBody').addEventListener('click', function(e){
  if($('panel').classList.contains('picker')){
    var choice = e.target.closest('[data-choice]');
    if(choice){ state.category = choice.dataset.choice; state.limit = 100; closePanel(); renderList(); }
    return;
  }
  var t = e.target.closest('[data-i],[data-del]');
  if(!t) return;
  if(t.dataset.del !== undefined){
    var list = loadBackups(), i = +t.dataset.del;
    if(!list[i]) return;
    if(!confirm('删除 ' + stamp(list[i].ts) + ' 的快照？')) return;
    list.splice(i, 1); saveBackups(list);
    openSnapList(); renderMe(); toast('已删除');
    return;
  }
  if(t.dataset.i !== undefined){
    var b = loadBackups()[+t.dataset.i];
    if(b){
      var parsed = normalizeRows(b.rows);
      if(!parsed.records.length){ toast('这份快照没有有效记录'); return; }
      openRestorePreview(parsed.records, { ts:b.ts, config:b.config }, true, +t.dataset.i);
    }
  }
});
$('panelMerge').onclick = function(){
  if(!pending) return;
  var res = applyImport(pending.rows, 'merge');
  if(!res.ok) return;
  closePanel();
  toast('合并完成：新增 ' + res.added + ' 条，共 ' + res.after + ' 条');
};
$('panelReplace').onclick = function(){
  if(!pending) return;
  if(!confirm('将用备份中的 ' + pending.rows.length + ' 条记录替换当前 ' + records.length + ' 条记录，确定覆盖恢复？')) return;
  var res = applyImport(pending.rows, 'replace', pending.config);
  if(!res.ok) return;
  closePanel();
  toast('已恢复 ' + res.after + ' 条记录（原 ' + res.before + ' 条已存入快照）' + (res.budgetSaved ? '' : '；预算未能保存，请检查存储空间'));
};
$('forgotBtn').onclick = function(){
  if(platform) return;
  if(!confirm('忘记密码只能清空本机数据后重新开始（数据未加密保存，密码无法找回）。\n\n确定清空？')) return;
  var locked = state.locked; state.locked = false;
  if(!commitRecords([], true)){ state.locked = locked; return; }
  cfg.pin = null; cfg.lastCat = { expense:'餐饮', income:'工资' };
  persistCfg();
  unlockUI(); renderList(); renderStats(); renderMe();
  toast('已重置，可重新设置');
};
$('cancelPin').onclick = function(){ pinBuf = ''; pinFirst = ''; pinMode = 'unlock'; unlockUI(); };
$('pad').addEventListener('click', function(e){
  var b = e.target.closest('button[data-k]'); if(!b) return;
  pinKey(b.dataset.k);
});
