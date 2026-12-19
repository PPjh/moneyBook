function setSearchOpen(open, restoreFocus){
  if(open && state.locked) return;
  $('searchPopover').hidden = !open;
  $('toggleSearch').setAttribute('aria-expanded', String(open));
  if(open) $('searchInput').focus();
  else { $('searchInput').blur(); if(restoreFocus) $('toggleSearch').focus(); }
}
$('toggleSearch').onclick = function(){ setSearchOpen($('searchPopover').hidden, true); };
$('closeSearch').onclick = function(){ setSearchOpen(false, true); };
function dismissSearchOutside(e){
  if(!$('searchPopover').hidden && e.target && e.target.closest && !e.target.closest('#searchPopover, #toggleSearch')) setSearchOpen(false);
}
document.addEventListener('click', dismissSearchOutside);
document.addEventListener('focusin', dismissSearchOutside);
$('searchInput').addEventListener('input', function(){ state.query = this.value; state.limit = 100; renderList(); });
$('searchInput').addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); setSearchOpen(false, true); } });
$('clearSearch').onclick = function(){ $('searchInput').value = ''; state.query = ''; state.limit = 100; renderList(); $('searchInput').focus(); };
$('listSeg').addEventListener('click', function(e){
  var b = e.target.closest('button[data-filter]'); if(!b) return;
  state.listType = b.dataset.filter; state.category = ''; state.limit = 100;
  document.querySelectorAll('#listSeg button').forEach(function(x){ x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
  renderList();
});
$('categoryFilter').onclick = openCategoryPicker;
$('modalBackdrop').onclick = function(){ if($('panel').classList.contains('picker')) closePanel(); };
$('allMonths').onchange = function(){ state.allMonths = this.checked; state.limit = 100; renderList(); };
$('loadMore').onclick = function(){ state.limit += 100; renderList(); };
$('editBudget').onclick = function(){
  $('budgetForm').hidden = !$('budgetForm').hidden;
  $('budgetInput').value = budgetForMonth(state.month) ? (budgetForMonth(state.month)/100).toFixed(2) : '';
  if(!$('budgetForm').hidden) $('budgetInput').focus();
};
$('cancelBudget').onclick = function(){ $('budgetForm').hidden = true; $('editBudget').focus(); };
$('saveBudget').onclick = function(){
  var raw = $('budgetInput').value.trim();
  if(!/^\d+(\.\d{1,2})?$/.test(raw)){ toast('请输入预算金额，最多两位小数'); return; }
  var cents = Math.round((Number(raw) + Number.EPSILON) * 100);
  if(cents <= 0 || cents > MAX_CENTS){ toast('预算应在 0.01 至 999,999,999.99 元之间'); return; }
  setBudget(cents);
};
$('budgetInput').addEventListener('keydown', function(e){ if(e.key === 'Enter') $('saveBudget').onclick(); });
$('removeBudget').onclick = function(){ setBudget(0); };
$('themeSelect').onchange = function(){
  var old = cfg.theme; cfg.theme = this.value;
  if(!persistCfg()) cfg.theme = old;
  applyTheme();
};
$('reloadData').onclick = function(){ location.reload(); };
$('exportRaw').onclick = function(){ downloadText('轻记账-原始账本-' + todayStr() + '.json', recordsBaseline || '[]', 'application/json'); };
$('tabbar').addEventListener('click', function(e){
  var b = e.target.closest('button[data-view]'); if(b) switchView(b.dataset.view);
});
$('fab').onclick = function(){ openEntry(null); };

$('listBox').addEventListener('click', function(e){
  var action = e.target.closest('[data-action]');
  if(action && action.dataset.action){
    if(action.dataset.action === 'reset'){ resetFilters(); renderList(); }
    if(action.dataset.action === 'add') openEntry(null);
    return;
  }
  var b = e.target.closest('.rec'); if(!b) return;
  var r = records.filter(function(x){ return x.id === b.dataset.id; })[0];
  if(r) openEntry(r);
});
