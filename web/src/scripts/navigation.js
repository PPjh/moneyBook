/* ===================== 事件绑定 ===================== */
function switchView(v){
  setSearchOpen(false);
  document.body.dataset.view = v;
  ['list','stats','me'].forEach(function(k){ $('v-' + k).classList.toggle('active', k === v); });
  document.querySelectorAll('#tabbar button').forEach(function(b){ b.classList.toggle('on', b.dataset.view === v); if(b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.querySelectorAll('.month-controls').forEach(function(el){ el.hidden = v === 'me'; });
  $('views').scrollTop = 0;
  if(v === 'stats') renderStats();
  if(v === 'me') renderMe();
  try{ if(history.replaceState) history.replaceState(null, '', '#' + v); }catch(e){}
}
function selectMonth(month, fromTrend){
  if(!validMonth(month)) return;
  state.trendEnd = fromTrend ? state.trendEnd || state.month : null;
  state.month = month; state.limit = 100; $('budgetForm').hidden = true;
  renderList(); renderStats();
}
$('prevM').onclick = function(){ selectMonth(shiftMonth(state.month,-1)); };
$('nextM').onclick = function(){ selectMonth(shiftMonth(state.month,1)); };
$('todayBtn').onclick = function(){ selectMonth(curMonth()); toast('已回到本月'); };
$('monthPicker').onchange = function(){ selectMonth(this.value); };
