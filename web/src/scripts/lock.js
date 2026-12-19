/* ===================== 密码锁 ===================== */
var pinBuf = '', pinMode = 'unlock', pinFirst = '';
function pinLen(){ return (cfg.pin && cfg.pin.len) || 4; }
function appLockEnabled(){ return platform ? !!(cfg.biometric && cfg.biometric.enabled) : !!cfg.pin; }

function lockNow(){
  if(!appLockEnabled()) return;
  setSearchOpen(false);
  state.locked = true;
  $('app').inert = true; $('fab').inert = true; $('sheet').inert = true; $('panel').inert = true;
  $('toast').classList.remove('show'); $('toastUndo').hidden = true; $('updateBar').hidden = true;
  if(platform){ $('lock').hidden = true; platform.lock(); return; }
  pinBuf = ''; pinMode = 'unlock'; pinFirst = '';
  $('lock').hidden = false;
  $('lockTitle').textContent = '输入密码';
  $('lockHint').textContent = '请输入 ' + pinLen() + ' 位数字';
  if(platform && cfg.pin.unknownLength) $('lockHint').textContent = '请输入原来的 4–6 位 PIN，再点确认';
  $('forgotBtn').hidden = false;
  $('cancelPin').hidden = true;
  $('app').inert = true; $('fab').inert = true; $('sheet').inert = true; $('panel').inert = true;
  $('toast').classList.remove('show'); $('toastUndo').hidden = true; $('updateBar').hidden = true;
  buildPad();
  renderDots();
}
function unlockUI(){
  state.locked = false;
  $('lock').hidden = true;
  var modal = $('sheet').classList.contains('show') || $('panel').classList.contains('show');
  $('app').inert = modal; $('fab').inert = modal;
  $('sheet').inert = !$('sheet').classList.contains('show'); $('panel').inert = !$('panel').classList.contains('show');
  if(showUpdateBar.pending){ showUpdateBar.pending = false; showUpdateBar(); }
  pinBuf = '';
  renderDots();
  if(platform && cfg.snapOn !== false && records.length && cfg.lastSnap !== todayStr()){
    if(snapshot('daily')){ cfg.lastSnap = todayStr(); persistCfg(); renderMe(); }
  }
  setTimeout(maybeAutoExport, 800);   // 被锁屏挡住的自动导出，解锁后再做
}
function renderDots(){
  if(platform){ $('lockDots').innerHTML = ''; return; }
  var n = pinMode === 'unlock' ? pinLen() : Math.max(4, pinBuf.length);
  if(platform && cfg.pin && cfg.pin.unknownLength && pinMode === 'unlock') n = Math.max(4, pinBuf.length);
  var d = $('lockDots'), html = '';
  for(var i=0;i<n;i++) html += '<i class="dot' + (i < pinBuf.length ? ' f' : '') + '"></i>';
  d.innerHTML = html;
}
function pinKey(k){
  if(k === 'del'){ pinBuf = pinBuf.slice(0,-1); renderDots(); return; }
  if(k === 'ok'){ submitPin(); return; }
  if(pinBuf.length >= 6) return;
  pinBuf += k;

  if(pinMode === 'unlock'){
    renderDots();
    if(pinBuf.length === pinLen() && !(platform && cfg.pin.unknownLength)) setTimeout(submitPin, 90);
    return;
  }
  if(pinMode === 'set'){ renderDots(); if(pinBuf.length === 6) return; return; }
  if(pinMode === 'confirm'){
    renderDots();
    if(pinBuf.length === pinFirst.length) setTimeout(submitPin, 90);
    return;
  }
}
function pinError(msg){
  var d = $('lockDots');
  d.classList.add('err');
  setTimeout(function(){ d.classList.remove('err'); }, 360);
  $('lockHint').textContent = msg;
  pinBuf = '';
  setTimeout(function(){ renderDots(); }, 120);
}
function submitPin(){
  if(platform) return; // APKs use only native system authentication, never an application PIN.
  if($('lock').hidden || (pinMode === 'unlock' && !cfg.pin)) return;
  if(pinMode === 'unlock'){
    if(pinHash(pinBuf, cfg.pin.salt) === cfg.pin.hash && pinBuf.length === pinLen()){
      $('lockHint').textContent = '';
      unlockUI();
    } else { pinError('密码不正确，请重试'); }
    return;
  }
  if(pinMode === 'set'){
    if(pinBuf.length < 4){ $('lockHint').textContent = '至少 4 位数字'; return; }
    pinFirst = pinBuf; pinBuf = ''; pinMode = 'confirm';
    $('lockTitle').textContent = '确认密码';
    $('lockHint').textContent = '请再次输入以确认';
    renderDots();
    return;
  }
  if(pinMode === 'confirm'){
    if(pinBuf !== pinFirst){ pinFirst=''; pinMode='set'; pinBuf=''; $('lockTitle').textContent='设置密码';
      pinError('两次输入不一致，请重新设置'); return; }
    var salt = Math.random().toString(36).slice(2,10) + Date.now().toString(36);
    var previousPin = cfg.pin;
    cfg.pin = { salt: salt, hash: pinHash(pinBuf, salt), len: pinBuf.length };
    if(!persistCfg()){ cfg.pin = previousPin; return; }
    $('lockHint').textContent = '';
    toast('密码已设置');
    unlockUI();
    renderMe();
  }
}
function startSetPin(){
  if(platform) return;
  pinMode = 'set'; pinBuf = ''; pinFirst = '';
  $('lock').hidden = false;
  $('lockTitle').textContent = '设置密码';
  $('lockHint').textContent = '请输入 4–6 位数字';
  $('forgotBtn').hidden = true;
  $('cancelPin').hidden = false;
  $('app').inert = true; $('fab').inert = true;
  buildPad();
  renderDots();
}
function buildPad(){
  if(platform){ $('pad').innerHTML = ''; return; }
  var keys = ['1','2','3','4','5','6','7','8','9','blank','0','del'];
  var html = '';
  keys.forEach(function(k){
    if(k === 'blank'){ html += pinMode === 'unlock' && !platform ? '<button class="blank" tabindex="-1" aria-hidden="true"></button>' : '<button class="act" data-k="ok" aria-label="确认 PIN">确认</button>'; return; }
    if(k === 'del'){ html += '<button class="act" data-k="del" aria-label="删除">⌫</button>'; return; }
    html += '<button data-k="' + k + '">' + k + '</button>';
  });
  $('pad').innerHTML = html;
}
