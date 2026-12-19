/* ===================== 启动 ===================== */
buildPad();
applyTheme();
$('storageWarning').hidden = storageOK;
$('recoveryWarning').hidden = !recoveryNeeded;
$('appVer').textContent = APP_VERSION;   // 版本号以常量为唯一来源，避免两处写死不同步
renderList(); renderStats(); renderMe();
var hashView = (location.hash || '').replace('#','');
if(hashView === 'stats' || hashView === 'me') switchView(hashView);
if(appLockEnabled()) lockNow();
restoreBackupDirectory();

/* 每天首次打开自动存一份快照；到期的自动导出延迟执行，别和首屏抢资源 */
if(cfg.snapOn !== false && records.length && cfg.lastSnap !== todayStr()){
  if(snapshot('daily')){ cfg.lastSnap = todayStr(); persistCfg(); }
  renderMe();
}
setTimeout(maybeAutoExport, 1500);
var swReg = null, hadController = false;
initSW();

/* service worker：只有安全来源（https / localhost）才允许注册，http 局域网地址会静默失败。
   更新策略：导航请求在 sw.js 里是「网络优先」，所以联网打开一次就能拿到新版 index.html；
   这里额外做的是——发现新版本时在底部提示一条「立即更新」。 */
function initSW(){
  if(platform) return; // Bundled assets are already offline; no network or Service Worker is used.
  if(!('serviceWorker' in navigator) || !window.isSecureContext) return;
  hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(function(reg){
    swReg = reg;
    reg.addEventListener('updatefound', function(){
      var nw = reg.installing;
      if(!nw) return;
      nw.addEventListener('statechange', function(){
        // installed + 已有旧版本在跑 = 这是一次更新，而不是首次安装
        if(nw.state === 'installed' && navigator.serviceWorker.controller) showUpdateBar();
      });
    });
    if(hadController) reg.update().catch(function(){});   // 每次打开顺便查一次
  }).catch(function(){});
  navigator.serviceWorker.addEventListener('controllerchange', function(){
    if(hadController) showUpdateBar();
  });
}
function showUpdateBar(){
  if(state.locked || !$('lock').hidden){ showUpdateBar.pending = true; return; }
  $('updateBar').hidden = false;
}

/* 自检入口：index.html#selftest */
window.__jz = { toCents:toCents, yuan:yuan, shiftMonth:shiftMonth, monthLabel:monthLabel,
                aggregate:aggregate, sumCents:sumCents, pinHash:pinHash, ymd:ymd, daysInMonth:daysInMonth,
                buildBackup:buildBackup, toCSV:toCSV, parseBackupText:parseBackupText,
                normalizeRows:normalizeRows, snapshot:snapshot, loadBackups:loadBackups,
                showUpdateBar:showUpdateBar, CATS:CATS, canonicalCategory:canonicalCategory, catIcon:catIcon, parseSearchQuery:parseSearchQuery, matchesSearch:matchesSearch,
                evalAmount:evalAmount, amountCents:amountCents, hasOperator:hasOperator };

if(platform){
  $('appVer').textContent = platform.version + ' Android';
  $('date').min = '0001-01-01';
  var versionLine = document.querySelector('.verline');
  if(versionLine) versionLine.innerHTML = '轻记账 Android <span id="appVer">' + esc(platform.version) + '</span> · 本机离线 · Web ' + APP_VERSION;
  platform.connect({
    resume:function(shouldLock){
      cfg = loadJSON(KEY_CFG, cfg);
      if(shouldLock) lockNow(); else { if(state.locked) unlockUI(); else setTimeout(maybeAutoExport, 800); renderMe(); }
    },
    back:function(){
      if(state.locked || !$('lock').hidden) return false;
      if(!$('searchPopover').hidden){ setSearchOpen(false, true); return true; }
      if($('sheet').classList.contains('show')){ closeEntry(); return true; }
      if($('panel').classList.contains('show')){ closePanel(); return true; }
      if(document.body.dataset.view !== 'list'){ switchView('list'); return true; }
      return false;
    }
  });
}
