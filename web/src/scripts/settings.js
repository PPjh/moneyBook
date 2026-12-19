/* ===================== 我的 ===================== */
function setSwitch(el, on){ el.classList.toggle('on', !!on); el.setAttribute('aria-checked', on ? 'true' : 'false'); }

function renderMe(){
  var days = Object.create(null);
  records.forEach(function(r){ days[r.date] = 1; });
  var totalIn = sumCents(records.filter(function(r){ return r.type === 'income'; }));
  var totalOut = sumCents(records.filter(function(r){ return r.type === 'expense'; }));
  var bal = totalIn - totalOut;

  $('meCount').textContent = records.length;
  $('meDays').textContent = Object.keys(days).length;
  $('meIncome').textContent = yuan(totalIn);
  $('meTotal').textContent = yuan(totalOut);
  var balEl = $('meBalance');
  balEl.textContent = (bal < 0 ? '-' : '') + '¥' + yuan(Math.abs(bal));
  balEl.style.color = bal < 0 ? 'var(--exp)' : (bal > 0 ? 'var(--inc)' : 'var(--muted)');

  if(platform){
    $('lockSettingLabel').textContent = '指纹解锁';
    $('lockSettingHint').textContent = cfg.biometric ? cfg.biometric.description : '使用手机系统指纹验证';
    $('pinSwitch').setAttribute('aria-label', '指纹解锁');
  }
  setSwitch($('pinSwitch'), appLockEnabled());
  setSwitch($('snapSwitch'), cfg.snapOn !== false);
  $('autoExport').value = Object.prototype.hasOwnProperty.call(EXPORT_MS, cfg.autoExport) ? cfg.autoExport : 'weekly';
  var bl = loadBackups();
  $('snapCountInfo').textContent = bl.length ? ('共 ' + bl.length + ' 份，最近 ' + stamp(bl[0].ts)) : '还没有快照';
  $('lastExportInfo').textContent = cfg.lastExport ? ('上次导出 ' + stamp(cfg.lastExport)) : '还没有导出过';
  $('changePinRow').hidden = !!platform || !cfg.pin;
  $('lockDelayRow').style.opacity = appLockEnabled() ? '1' : '.45';
  $('lockDelay').value = String(cfg.lockDelay);
  $('lockDelay').disabled = !appLockEnabled();
  renderBackupLocation();
}
