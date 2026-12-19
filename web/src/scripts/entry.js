/* ===================== 记账面板 ===================== */
function buildCats(){
  var type = state.entryType;
  var html = '';
  CATS[type].forEach(function(c){
    html += '<button class="cat' + (c[0] === state.entryCat ? ' on' : '') + '" data-cat="' + esc(c[0]) + '">' +
            '<span class="e">' + catIcon(type, c[0]) + '</span><span class="n">' + esc(c[0]) + '</span></button>';
  });
  if(state.entryCat && !CATS[type].some(function(c){ return c[0] === state.entryCat; })){
    html += '<button class="cat on" data-cat="' + esc(state.entryCat) + '"><span class="e">📦</span><span class="n">' + esc(state.entryCat) + '</span></button>';
  }
  $('cats').innerHTML = html;
}

function defaultEntryCategory(type){
  var preferred = canonicalCategory(type, cfg.lastCat[type]);
  return CATS[type].some(function(c){ return c[0] === preferred; }) ? preferred : CATS[type][0][0];
}
function openEntry(rec){
  state.editing = rec || null;
  state.entryType = rec ? rec.type : 'expense';
  document.querySelectorAll('#typeSeg button').forEach(function(b){ b.classList.toggle('on', b.dataset.type === state.entryType); });
  state.entryCat = rec ? rec.cat : defaultEntryCategory(state.entryType);
  $('amt').value = rec ? (rec.amount/100).toFixed(2) : '';
  $('date').value = rec ? rec.date : state.calendarDate || todayStr();
  $('note').value = rec ? (rec.note || '') : '';
  $('sheetTitle').textContent = rec ? '编辑记录' : '记一笔';
  $('sheetDelete').hidden = !rec;
  $('copyEntry').hidden = !rec || !CATS[rec.type].some(function(c){ return c[0] === rec.cat; });
  $('saveContinue').hidden = !!rec;
  buildCats();
  updateCalc();
  showModal('sheet');
  setTimeout(function(){
    var active = document.activeElement;
    // Do not steal focus if the user has already chosen a field or control in the sheet.
    if($('sheet').classList.contains('show') && (!active || !active.closest('#sheet'))) $('amt').focus();
  }, 280);
}
/* 将当前表单转成新草稿，原记录和存储都不动。 */
function copyEntry(){
  if(!state.editing || state.locked) return;
  state.editing = null;
  $('sheetTitle').textContent = '再记一笔';
  $('date').value = todayStr();
  $('sheetDelete').hidden = true;
  $('copyEntry').hidden = true;
  $('saveContinue').hidden = false;
  $('amt').focus();
  $('amt').select();
}
/* 算式实时预览：输入里出现运算符时，在旁边显示 =结果 */
function updateCalc(){
  var raw = $('amt').value, pv = $('calcPreview');
  if(!hasOperator(raw)){ pv.hidden = true; pv.textContent = ''; return; }
  pv.hidden = false;
  var v = evalAmount(raw);
  if(v == null){ pv.textContent = '不完整'; pv.style.color = 'var(--exp)'; }
  else { pv.textContent = '= ' + (Math.round(v*100)/100).toFixed(2); pv.style.color = 'var(--brand)'; }
}
function closeEntry(){
  hideModal('sheet');
  state.editing = null;
  if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
  $('fab').focus();
}
function saveEntry(keepOpen){
  var cents = amountCents();
  if(cents == null){
    toast(hasOperator($('amt').value) ? '算式不完整，或结果不为正数或超出金额上限' : '请输入 0.01 至 999,999,999.99 元的金额');
    $('amt').focus();
    return;
  }
  var date = $('date').value || todayStr();
  if(!validDate(date)){ toast('请选择有效日期（1900 年及以后）'); $('date').focus(); return; }
  var note = $('note').value.trim().slice(0, 40);
  var editing = !!state.editing;
  var next = records.slice();
  var entry = { id: editing ? state.editing.id : uid(), type:state.entryType, amount:cents, cat:state.entryCat, date:date, note:note, ts:Date.now() };
  if(state.editing){
    var index = next.findIndex(function(r){ return r.id === state.editing.id; });
    if(index < 0){ toast('这条记录已不存在，请重新加载'); return; }
    next[index] = entry;
  } else {
    next.push(entry);
  }
  if(!commitRecords(next)) return;
  cfg.lastCat[state.entryType] = state.entryCat;
  persistCfg();
  state.month = date.slice(0,7);
  var keepDay = state.calendarDate === date;
  resetFilters();
  if(keepDay){ state.calendarOpen = true; state.calendarDate = date; }
  refresh();
  toast(editing ? '已更新' : TYPE_NAME[state.entryType] + ' ' + yuan(cents) + ' 已记录');
  if(keepOpen === true && !editing){
    $('amt').value = ''; $('note').value = ''; updateCalc(); $('amt').focus();
  } else closeEntry();
}
function deleteEntry(){
  if(!state.editing) return;
  if(!confirm('确定删除这条记录吗？')) return;
  var removed = Object.assign({}, state.editing), id = removed.id;
  if(!commitRecords(records.filter(function(r){ return r.id !== id; }))) return;
  closeEntry();
  refresh();
  toast('已删除这条记录', function(){
    if(records.some(function(r){ return r.id === removed.id; })) return;
    if(!commitRecords(records.concat([removed]))) return;
    state.month = removed.date.slice(0,7); resetFilters(); refresh(); toast('已撤销删除');
  });
}
