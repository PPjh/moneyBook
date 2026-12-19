$('sheetCancel').onclick = closeEntry;
$('sheetSave').onclick = function(){ saveEntry(false); };
$('saveContinue').onclick = function(){ saveEntry(true); };
$('sheetDelete').onclick = deleteEntry;
$('copyEntry').onclick = copyEntry;
function keepAmountFocus(e){
  if(document.activeElement !== $('amt') || e.isPrimary === false || (e.button !== undefined && e.button !== 0)) return;
  // Stop the press from transferring focus; leave click selection and touch scrolling intact.
  if(e.target.closest('button[data-type],button[data-cat]') && e.cancelable) e.preventDefault();
}
var entryPressEvent = window.PointerEvent ? 'pointerdown' : 'mousedown';
$('typeSeg').addEventListener(entryPressEvent, keepAmountFocus);
$('cats').addEventListener(entryPressEvent, keepAmountFocus);
$('typeSeg').addEventListener('click', function(e){
  var b = e.target.closest('button[data-type]'); if(!b) return;
  if(b.dataset.type === state.entryType) return;
  state.entryType = b.dataset.type;
  document.querySelectorAll('#typeSeg button').forEach(function(x){ x.classList.toggle('on', x === b); });
  var keep = state.entryCat;
  var names = CATS[state.entryType].map(function(c){ return c[0]; });
  state.entryCat = (names.indexOf(keep) >= 0) ? keep : defaultEntryCategory(state.entryType);
  buildCats();
});
$('cats').addEventListener('click', function(e){
  var b = e.target.closest('.cat'); if(!b) return;
  state.entryCat = b.dataset.cat;
  document.querySelectorAll('#cats .cat').forEach(function(x){ x.classList.toggle('on', x === b); });
});
$('amt').addEventListener('input', function(){
  var v = String(this.value).replace(/[^0-9.+\-*/()]/g, '');
  if(v.length > 40) v = v.slice(0, 40);
  this.value = v;
  updateCalc();
});
$('amt').addEventListener('keydown', function(e){ if(e.key === 'Enter'){ this.blur(); saveEntry(); } });
