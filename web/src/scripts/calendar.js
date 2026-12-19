/* 各色横条以当月筛选结果中同类的单日峰值为基准，金额始终按分累加。 */
function calendarTotals(list){
  var days = Object.create(null);
  var total = {expense:0, income:0}, peak = {expense:0, income:0};
  list.forEach(function(r){
    var day = days[r.date] || (days[r.date] = {expense:0, income:0});
    day[r.type] += r.amount;
    total[r.type] += r.amount;
    peak[r.type] = Math.max(peak[r.type], day[r.type]);
  });
  return {days:days, total:total, peak:peak};
}
function calendarBar(amount, peak){
  return '<i>' + (amount ? '<b style="width:' + (100 * amount / peak).toFixed(2) + '%"></b>' : '') + '</i>';
}
function renderCalendar(data){
  var ym = state.month;
  if(state.allMonths) state.calendarOpen = false;
  if(!state.calendarOpen || ymOf(state.calendarDate) !== ym) state.calendarDate = '';
  $('ledgerCalendar').hidden = !state.calendarOpen;
  $('v-list').classList.toggle('has-calendar',state.calendarOpen);
  $('v-list').classList.toggle('has-day',!!state.calendarDate);
  $('toggleCalendar').setAttribute('aria-expanded', String(state.calendarOpen));
  if(!state.calendarOpen) return;

  var empty = {expense:0, income:0};
  var selected = state.calendarDate, today = todayStr();
  var summary = selected ? data.days[selected] || empty : data.total;
  $('calendarPeriod').textContent = monthLabel(ym) + (selected ? +selected.slice(-2) + '日' : '');
  $('calendarReset').hidden = !selected;
  $('calendarDays').hidden = !!selected;
  $('calendarDays').textContent = Object.keys(data.days).length + ' 天有记录';
  $('calendarExpense').textContent = '¥' + yuan(summary.expense);
  $('calendarIncome').textContent = '¥' + yuan(summary.income);

  var offset = (new Date(ym + '-01T12:00:00').getDay() + 6) % 7;
  var html = '一二三四五六日'.split('').map(function(name){ return '<span>' + name + '</span>'; }).join('');
  var count = daysInMonth(ym);
  for(var n=1; n<=count; n++){
    var date = ym + '-' + pad2(n), day = data.days[date] || empty;
    var label = date + '，支出 ' + yuan(day.expense) + ' 元，收入 ' + yuan(day.income) + ' 元';
    html += '<button type="button" data-date="' + date + '" aria-label="' + label + '" title="' + label + '"' +
      (data.days[date] ? ' class="recorded"' : '') +
      (n === 1 ? ' style="grid-column:' + (offset + 1) + '"' : '') +
      (date === today ? ' aria-current="date"' : '') + ' aria-pressed="' + (date === selected) + '">' +
      n + calendarBar(day.expense,data.peak.expense) + calendarBar(day.income,data.peak.income) + '</button>';
  }
  $('calendarGrid').innerHTML = html;
}
