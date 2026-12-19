/* ===================== 月度预算 ===================== */
function budgetForMonth(ym){
  var b = cfg.budgets[ym]; return Number.isSafeInteger(b) && b > 0 && b <= MAX_CENTS ? b : 0;
}
function renderBudget(exp){
  var budget = budgetForMonth(state.month), remain = budget - exp;
  $('editBudget').textContent = budget ? '调整预算 ↗' : '设置预算 ↗';
  $('budgetValue').textContent = budget ? '¥' + yuan(Math.abs(remain)) : '给花费一点计划';
  $('budgetValue').style.color = budget && remain < 0 ? 'var(--exp)' : '';
  $('budgetCaption').textContent = budget ? (remain < 0 ? '已超出预算' : '预算剩余') + ' · 总预算 ¥' + yuan(budget) : '设置每月支出上限，从容掌握每一笔';
  var ratio = budget ? exp / budget * 100 : 0;
  $('budgetBar').style.width = Math.min(100, ratio).toFixed(1) + '%';
  $('budgetBar').style.background = ratio >= 100 ? 'var(--exp)' : (ratio >= 80 ? '#b88924' : 'var(--brand)');
  $('budgetTrack').setAttribute('aria-valuenow', String(Math.round(Math.min(100, ratio))));
  $('budgetTrack').setAttribute('aria-valuetext', budget ? '已用 ' + ratio.toFixed(0) + '%' : '尚未设置预算');
  $('budgetUsage').textContent = budget ? '已用 ' + ratio.toFixed(0) + '%' : '尚未设置';
  var days = daysInMonth(state.month) - (state.month === curMonth() ? new Date().getDate() - 1 : 0);
  $('budgetDaily').textContent = !budget ? '量入为出，慢慢积累' : state.month < curMonth() ? '该月已结束' : remain < 0 ? '下个月继续好好计划' : '日均可用 ¥' + yuan(Math.floor(remain / days));
  $('budgetInputLabel').textContent = monthLabel(state.month) + '预算（元）';
  $('removeBudget').hidden = !budget;
}
function setBudget(value){
  var next = Object.assign({}, cfg.budgets);
  if(value) next[state.month] = value; else delete next[state.month];
  var before = cfg.budgets; cfg.budgets = next;
  if(!persistCfg()){ cfg.budgets = before; return false; }
  $('budgetForm').hidden = true; renderList();
  toast(value ? '已设置 ' + monthLabel(state.month) + '预算' : '已移除本月预算'); return true;
}
