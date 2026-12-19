function markStatSwitch(id,button){
  document.querySelectorAll('#' + id + ' button').forEach(function(x){ x.setAttribute('aria-pressed',String(x === button)); });
}
$('trendRange').onclick = function(e){
  var b = e.target.closest('[data-range]'); if(!b) return;
  state.trendRange = +b.dataset.range;
  markStatSwitch('trendRange',b); renderStats();
};
$('trendBox').onclick = function(e){
  var b = e.target.closest('[data-month]');
  if(!b || b.dataset.month === state.month) return;
  var restoreFocus = document.activeElement === b;
  selectMonth(b.dataset.month, true);
  if(restoreFocus) $('trendBox').querySelector('[aria-pressed="true"]').focus({preventScroll:true});
};
$('rankSort').onclick = function(e){
  var b = e.target.closest('[data-sort]'); if(!b) return;
  state.rankSort = b.dataset.sort;
  markStatSwitch('rankSort',b); renderStats();
};
function openStatDetails(e){
  var b = e.target.closest('[data-stat-cat]'); if(!b) return;
  resetFilters();
  state.category = b.dataset.statCat;
  state.listType = state.statType;
  document.querySelectorAll('#listSeg button').forEach(function(x){
    var active = x.dataset.filter === state.listType;
    x.classList.toggle('on',active); x.setAttribute('aria-pressed',String(active));
  });
  renderList(); switchView('list');
  $('categoryFilter').focus();
}
$('rankBox').onclick = openStatDetails;
$('donutCard').onclick = openStatDetails;
$('statSeg').addEventListener('click', function(e){
  var b = e.target.closest('button[data-type]'); if(!b) return;
  state.statType = b.dataset.type;
  markStatSwitch('statSeg',b);
  renderStats();
});
