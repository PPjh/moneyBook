/* ===================== 搜索与筛选 ===================== */
function parseSearchQuery(text){
  var conditions = [], error = '';
  var operators = {'≥':'>=','≤':'<=','大于等于':'>=','小于等于':'<=','不低于':'>=','不高于':'<=','至少':'>=','至多':'<=','大于':'>','小于':'<','等于':'='};
  var keyword = String(text || '').replace(/(^|\s)(>=|<=|>|<|=|≥|≤|大于等于|小于等于|不低于|不高于|至少|至多|大于|小于|等于)\s*[¥￥]?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{0,2})?|\.\d{1,2})(?:\s*元)?(?=\s|$)/g, function(all, space, op, amount){
    var parts = amount.replace(/,/g, '').split('.');
    var cents = Number(parts[0] || 0) * 100 + Number(((parts[1] || '') + '00').slice(0, 2));
    if(!Number.isSafeInteger(cents) || cents > MAX_CENTS) error = '金额条件超出上限';
    conditions.push({op:operators[op] || op, cents:cents});
    return space;
  }).trim().toLocaleLowerCase();
  if(/(^|\s)(>=|<=|>|<|=|≥|≤|大于等于|小于等于|不低于|不高于|至少|至多|大于|小于|等于)/.test(keyword)) error = '金额条件格式有误，请用 >100 或 >=100 <500，最多两位小数';
  return {keyword:keyword, conditions:conditions, error:error};
}
function matchesSearch(r, search){
  if(search.error) return false;
  for(var i=0;i<search.conditions.length;i++){
    var c = search.conditions[i], amount = r.amount;
    if(c.op === '>' ? amount <= c.cents : c.op === '>=' ? amount < c.cents : c.op === '<' ? amount >= c.cents : c.op === '<=' ? amount > c.cents : amount !== c.cents) return false;
  }
  var q = search.keyword;
  return !q || (r.note + ' ' + r.cat + ' ' + r.date + ' ' + (r.amount/100).toFixed(2) + ' ' + TYPE_NAME[r.type]).toLocaleLowerCase().indexOf(q) >= 0;
}
function filteredRecords(){
  var search = parseSearchQuery(state.query);
  return records.filter(function(r){
    if(!state.allMonths && ymOf(r.date) !== state.month) return false;
    if(state.listType !== 'all' && r.type !== state.listType) return false;
    if(state.category && r.cat !== state.category) return false;
    return matchesSearch(r, search);
  });
}
function renderCategoryFilter(){
  var label = state.category || '全部分类';
  $('categoryFilter').innerHTML = '<span>' + esc(label) + '</span>';
  $('categoryFilter').setAttribute('aria-label', '按分类筛选，' + label);
  $('categoryFilter').classList.toggle('on', !!state.category);
}
function openCategoryPicker(){
  var groups = {expense:[],income:[],both:[]}, names = new Map();
  function add(type, name){
    if(state.listType !== 'all' && state.listType !== type) return;
    if(!names.has(name)) names.set(name,type);
    else if(names.get(name) !== type) names.set(name,'both');
  }
  ['expense','income'].forEach(function(type){
    CATS[type].forEach(function(pair){ add(type,pair[0]); });
  });
  records.forEach(function(r){ add(r.type,r.cat); });
  names.forEach(function(type,name){ groups[type].push(name); });
  function choice(name,type){
    return '<button class="pick-item' + (name ? '' : ' pick-all') + '" data-choice="' + esc(name) +
      '" aria-pressed="' + (state.category === name) + '">' +
      (name ? '<b aria-hidden="true">' + catIcon(type === 'income' ? type : 'expense',name) + '</b>' + esc(name) : '全部分类') + '</button>';
  }
  var html = choice('');
  ['expense','income','both'].forEach(function(type){
    if(!groups[type].length) return;
    html += '<h3>' + (type === 'both' ? '收支共用' : TYPE_NAME[type]) + '</h3><div class="pick-grid">' +
      groups[type].map(function(name){ return choice(name,type); }).join('') + '</div>';
  });
  $('panelTitle').textContent = '选择分类';
  $('panelFoot').hidden = true;
  $('panelBody').innerHTML = html;
  $('panel').classList.add('picker');
  showModal('panel');
  $('panelBody').scrollTop = 0;
  $('panelClose').focus();
}
function resetFilters(){
  state.calendarDate = ''; state.calendarOpen = false;
  state.query = ''; state.listType = 'all'; state.category = ''; state.allMonths = false; state.limit = 100;
  $('searchInput').value = ''; $('allMonths').checked = false;
  setSearchOpen(false);
  document.querySelectorAll('#listSeg button').forEach(function(b){ b.classList.toggle('on', b.dataset.filter === 'all'); b.setAttribute('aria-pressed', String(b.dataset.filter === 'all')); });
}
