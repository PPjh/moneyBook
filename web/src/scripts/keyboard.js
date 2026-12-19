document.addEventListener('keydown', function(e){
  if(platform && state.locked) return;
  if(!$('lock').hidden){
    if(/^[0-9]$/.test(e.key)) pinKey(e.key);
    else if(e.key === 'Backspace') pinKey('del');
    else if(e.key === 'Enter') pinKey('ok');
    else if(e.key === 'Escape' && pinMode !== 'unlock') $('cancelPin').onclick();
    return;
  }
  if(e.key === 'Escape'){
    if($('sheet').classList.contains('show')) closeEntry();
    else if($('panel').classList.contains('show')) closePanel();
    else if(!$('searchPopover').hidden){ e.preventDefault(); setSearchOpen(false, true); }
    return;
  }
  if(e.key === 'Tab'){
    var modal = $('sheet').classList.contains('show') ? $('sheet') : $('panel').classList.contains('show') ? $('panel') : null;
    if(!modal) return;
    var nodes = Array.prototype.filter.call(modal.querySelectorAll('button,input,select,[tabindex="0"]'), function(n){ return !n.disabled && !n.hidden && n.getClientRects().length; });
    if(!nodes.length) return;
    var first = nodes[0], last = nodes[nodes.length-1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
});
window.addEventListener('storage', function(e){ if(e.key === KEY_REC || e.key === null) $('conflictWarning').hidden = store.getItem(KEY_REC) === recordsBaseline; });

/* 回到前台自动加锁 */
var hiddenAt = 0;
document.addEventListener('visibilitychange', function(){
  if(platform) return; // Native lifecycle is authoritative, including returns from system authentication.
  if(document.hidden){ hiddenAt = Date.now(); return; }
  if(!appLockEnabled() || state.locked || cfg.lockDelay < 0) return;
  if(hiddenAt && (Date.now() - hiddenAt) >= cfg.lockDelay) lockNow();
});

/* 左滑返回 / 关闭面板 */
window.addEventListener('popstate', function(){ if($('sheet').classList.contains('show')) closeEntry(); });
