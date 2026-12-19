/* ===================== 统计 ===================== */
function statPercent(value){
  if(value > 0 && value < 0.1) return '<0.1%';
  if(value < 100 && value > 99.9) return '>99.9%';
  return Number(value.toFixed(1)) + '%';
}
function renderStats(){
  var ym = state.month, type = state.statType, label = TYPE_NAME[type];
  var list = [], totals = Object.create(null);
  records.forEach(function(r){
    var key = ymOf(r.date);
    if(!totals[key]) totals[key] = {expense:0,income:0};
    totals[key][r.type] += r.amount;
    if(key === ym && r.type === type) list.push(r);
  });
  var total = sumCents(list), previous = totals[shiftMonth(ym,-1)];
  var prevTotal = previous ? previous[type] : 0, delta = total - prevTotal;
  $('statTitle').textContent = (+ym.slice(5)) + '月' + label + '合计';
  $('stTotal').textContent = yuan(total);
  $('compareLabel').hidden = !prevTotal;
  $('stMoM').hidden = !prevTotal;
  $('stMoM').textContent = !prevTotal ? '—' : !delta ? '持平' :
    (delta > 0 ? '增加 ' : '减少 ') + '¥' + yuan(Math.abs(delta));
  $('stDelta').textContent = !prevTotal ? '上月无' + label + '记录' : !delta ? '' :
    '（' + statPercent(Math.abs(delta) / prevTotal * 100) + '）';
  var passed = ym === curMonth() ? new Date().getDate() : daysInMonth(ym);
  $('avgTitle').textContent = '日均 · ' + passed + '天';
  $('stAvg').textContent = yuan(Math.round(total / passed));
  $('stPer').textContent = list.length ? yuan(Math.round(total / list.length)) : '—';
  $('stCount').textContent = list.length + ' 笔';
  renderTrend(totals);
  var agg = aggregate(list);
  $('splitTitle').textContent = label + '构成';
  $('stCatCnt').textContent = agg.length + ' 类';
  $('rankCard').hidden = !agg.length;
  if(!agg.length){
    $('donutCard').innerHTML = '<div class="empty" style="padding:24px 0">这个月还没有' + label + '记录</div>';
    $('rankBox').innerHTML = '';
    return;
  }
  // 保持环图与图例一致，完整分类保留在排行中。
  var slices = agg.slice(0,5);
  if(agg.length > 5){
    var rest = agg.slice(4).reduce(function(sum,a){ return sum + a.cents; },0);
    slices[4] = {cat:'其余' + (agg.length-4) + '类',pct:rest/total*100,color:'#a49990',grouped:true};
  }
  var circumference = 2 * Math.PI * 50, offset = 0, arcs = '', legend = '';
  slices.forEach(function(a){
    var len = circumference * a.pct / 100;
    var arc = slices.length === 1 ? len : len - Math.min(2,len*0.08);
    arcs += '<circle cx="60" cy="60" r="50" fill="none" stroke="' + a.color + '" stroke-width="16" stroke-dasharray="' +
      arc + ' ' + (circumference-arc) + '" stroke-dashoffset="' + (-offset) + '"></circle>';
    offset += len;
    legend += (a.grouped ? '<div class="li">' : '<button class="li" data-stat-cat="' + esc(a.cat) + '">') +
      '<i class="dot" style="background:' + a.color + '"></i><span class="nm">' + esc(a.cat) +
      '</span><span class="pc">' + esc(statPercent(a.pct)) + '</span>' + (a.grouped ? '</div>' : '</button>');
  });
  $('donutCard').innerHTML = '<div class="donutwrap"><div class="donut"><svg aria-hidden="true" viewBox="0 0 120 120">' +
    '<g transform="rotate(-90 60 60)">' + arcs + '</g></svg><div class="mid"><span id="stTop">' + esc(agg[0].cat) + '</span><b>' +
    esc(statPercent(agg[0].pct)) + '</b></div></div><div class="legend">' + legend + '</div></div>';

  var byCount = state.rankSort === 'count';
  if(byCount) agg.sort(function(a,b){ return b.n-a.n || b.cents-a.cents; });
  $('rankBox').innerHTML = agg.map(function(a){
    var share = byCount ? a.n / list.length * 100 : a.pct;
    return '<button class="ri" data-stat-cat="' + esc(a.cat) + '"><span class="top"><b>' +
      catIcon(type,a.cat) + ' ' + esc(a.cat) + '</b><span class="v">¥' + yuan(a.cents) + '</span></span>' +
      '<span class="rank-meta">' + a.n + ' 笔<span class="bar"><i style="width:' + share.toFixed(1) +
      '%;background:' + a.color + '"></i></span>' + (byCount ? '笔数' : '金额') + '占比 ' + esc(statPercent(share)) + '</span></button>';
  }).join('');
}

function renderTrend(totals){
  // 点柱子时保留原来的时间轴，缩短范围后仍需让选中月份可见。
  var end = state.trendEnd || state.month;
  if(state.month > end || state.month < shiftMonth(end,1-state.trendRange)){
    state.trendEnd = null;
    end = state.month;
  }
  var months = [], max = 1;
  for(var k=state.trendRange-1;k>=0;k--){
    var ym = shiftMonth(end,-k);
    if(!validMonth(ym)) continue;
    var d = totals[ym] || {expense:0,income:0};
    max = Math.max(max,d.expense,d.income);
    months.push({ym:ym,e:d.expense,i:d.income});
  }
  function bar(cents,color){
    var height = cents ? Math.max(2,cents/max*100) : 0;
    return '<i style="height:' + height.toFixed(2) + '%;background:var(--' + color + ')"></i>';
  }
  $('trendBox').innerHTML = months.map(function(d){
    var name = monthLabel(d.ym) + ' 支出 ' + yuan(d.e) + ' 收入 ' + yuan(d.i);
    return '<button class="tcol" data-month="' + d.ym + '" aria-label="' + name + '" aria-pressed="' + (d.ym === state.month) + '">' +
      '<span class="tbars">' + bar(d.e,'exp') + bar(d.i,'inc') + '</span><span class="tlab">' +
      (+d.ym.slice(5)) + (state.trendRange === 6 ? '月' : '') + '</span></button>';
  }).join('');
  var selected = totals[state.month] || {expense:0,income:0};
  $('trendReadout').innerHTML = '<div class="trend-caption"><span>' + monthLabel(state.month) + '</span>' +
    '<span>点选月份切换统计</span></div><div class="trend-values"><div><i style="background:var(--exp)"></i>支出<b>' +
    yuan(selected.expense) + '</b></div><div><i style="background:var(--inc)"></i>收入<b>' + yuan(selected.income) +
    '</b></div><div>结余<b>' + yuan(selected.income-selected.expense) + '</b></div></div>';
}
