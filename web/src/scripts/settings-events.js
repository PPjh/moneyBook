$('pinSwitch').onclick = function(){
  if(platform){
    if($('pinSwitch').disabled) return;
    var enable = !appLockEnabled();
    if(!enable && !confirm('关闭指纹解锁？需要先完成一次系统验证。')) return;
    $('pinSwitch').disabled = true;
    platform.setBiometric(enable).then(function(){
      cfg = loadJSON(KEY_CFG, cfg); renderMe(); toast(enable ? '已开启指纹解锁' : '已关闭指纹解锁');
    }, function(error){ renderMe(); toast(error.message || '验证未完成，原设置保持不变'); }).finally(function(){ $('pinSwitch').disabled = false; });
    return;
  }
  if(cfg.pin){
    if(confirm('关闭密码锁？下次打开将不再需要密码。')){
      var previous = cfg.pin; cfg.pin = null;
      if(!persistCfg()){ cfg.pin = previous; return; }
      renderMe(); toast('已关闭密码锁');
    }
  } else {
    startSetPin();
  }
};
$('changePinRow').onclick = function(){ startSetPin(); };
$('lockDelay').onchange = function(){
  var previous = cfg.lockDelay; cfg.lockDelay = parseInt(this.value, 10);
  if(!persistCfg()){ cfg.lockDelay = previous; renderMe(); return; }
  toast('已保存');
};
$('clearRow').onclick = function(){
  if(!records.length){ toast('当前没有数据'); return; }
  if(!confirm('将删除全部 ' + records.length + ' 条记录。\n\n清空前会自动存一份快照，之后可以在「本机快照」里恢复。确定继续？')) return;
  if(!confirm('再次确认：真的要清空所有记账数据吗？')) return;
  if(!snapshot('preclear')){ toast('快照未能保存，请先导出备份并释放存储空间'); return; }
  if(!commitRecords([])) return;
  refresh();
  toast('数据已清空，可在「本机快照」恢复');
};
