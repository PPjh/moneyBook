/* ===================== 明细 ===================== */
function monthRecords(ym){ return records.filter(function(r){ return r.date.slice(0,7) === ym; }); }

function renderList(){
  var ym = state.month;
  $('mlabel').textContent = monthLabel(ym);
  $('monthPicker').value = ym;
  $('summaryLabel').textContent = ym === curMonth() ? '本月支出' : monthLabel(ym) + '支出';
  var list = monthRecords(ym);
  var exp = sumCents(list.filter(function(r){ return r.type==='expense'; }));
  var inc = sumCents(list.filter(function(r){ return r.type==='income'; }));
  $('sumExp').innerHTML = '<small>¥</small>' + yuan(exp);
  $('sumInc').textContent = yuan(inc);
  var bal = inc - exp;
  $('sumBal').textContent = (bal<0?'-':'') + yuan(Math.abs(bal));
  $('sumCnt').textContent = list.length;
  renderBudget(exp); renderCategoryFilter();
  list = filteredRecords();
  // 分页只限制明细行，日历、筛选合计和每天的小计都按完整结果计算。
  var breakdown = calendarTotals(list);
  renderCalendar(breakdown);
  var totals = state.calendarDate ? breakdown.days[state.calendarDate] || {expense:0, income:0} : breakdown.total;
  if(state.calendarDate) list = list.filter(function(r){ return r.date === state.calendarDate; });
  $('listCount').textContent = list.length + ' 笔记录';
  var filtering = state.query.trim() || state.listType !== 'all' || state.category || state.allMonths;
  $('filterInfo').hidden = !filtering;
  var search = parseSearchQuery(state.query);
  $('filterInfo').textContent = (state.allMonths ? '全部月份' : state.calendarDate || monthLabel(ym)) + (state.query.trim() ? (search.conditions.length || search.error ? ' · 条件：“' : ' · 关键词：“') + state.query.trim() + '”' : '') + (search.error ? ' · ' + search.error : '') + ' · 筛选结果：支出 ¥' + yuan(totals.expense) + ' / 收入 ¥' + yuan(totals.income);
  $('clearSearch').hidden = !state.query;
  $('toggleSearch').classList.toggle('has-query', !!state.query.trim());
  $('toggleSearch').setAttribute('aria-label', state.query.trim() ? '搜索账目（已筛选）' : '搜索账目');
  $('loadMore').hidden = list.length <= state.limit;

  var box = $('listBox');
  if(!list.length){
    if(state.calendarDate){
      box.innerHTML = '<div class="calendar-empty">' + (filtering ? '当天没有匹配的记录' : '当天还没有记录') +
        '<button data-action="add">为这天记一笔</button></div>';
      return;
    }
    box.innerHTML = filtering ? '<div class="empty"><span class="e">⌕</span>没有找到匹配的记录<br>试试其他关键词或查找全部月份<button class="empty-action" data-action="reset">清除筛选</button></div>' : '<div class="empty"><span class="e">🪴</span>这个月还没有记录<br>从今天的第一笔开始吧<button class="empty-action" data-action="add">记一笔</button></div>';
    return;
  }
  var sorted = list.slice().sort(function(a,b){
    if(a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.ts||0) - (a.ts||0);
  }).slice(0, state.limit);
  var html = '', cur = '', buf = [];
  function flush(){
    if(!buf.length) return;
    var de = breakdown.days[cur].expense, di = breakdown.days[cur].income;
    html += '<div class="daygroup"><div class="dayhd"><b>' + (state.allMonths ? cur.slice(0,4) + '年 · ' : '') + dayLabel(cur) + '</b><span class="sm">' +
            (de? '支 ' + yuan(de) : '') + (de && di ? ' · ' : '') + (di? '收 ' + yuan(di) : '') +
            '</span></div><div class="daycard">';
    buf.forEach(function(r){
      html += '<button class="rec" data-id="' + esc(r.id) + '">' +
        '<span class="ico">' + catIcon(r.type, r.cat) + '</span>' +
        '<span class="mid"><span class="c">' + esc(r.cat) + '</span>' +
        (r.note ? '<span class="n">' + esc(r.note) + '</span>' : '') + '</span>' +
        '<span class="amt ' + (r.type==='expense'?'exp':'inc') + '">' +
        (r.type==='expense'?'-':'+') + yuan(r.amount) + '</span></button>';
    });
    html += '</div></div>';
    buf = [];
  }
  for(var i=0;i<sorted.length;i++){
    if(sorted[i].date !== cur){ flush(); cur = sorted[i].date; }
    buf.push(sorted[i]);
  }
  flush();
  box.innerHTML = html;
}
