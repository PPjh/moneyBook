$('toggleCalendar').onclick = function(){
  state.calendarOpen = !state.calendarOpen;
  if(state.calendarOpen){
    state.allMonths = false;
    $('allMonths').checked = false;
    setSearchOpen(false);
  }
  state.limit = 100;
  renderList();
  $('views').scrollTop = 0;
};
$('calendarGrid').addEventListener('click', function(e){
  var button = e.target.closest('button[data-date]');
  if(!button) return;
  var date = button.dataset.date;
  state.calendarDate = state.calendarDate === date ? '' : date;
  state.limit = 100;
  renderList();
  var current = $('calendarGrid').querySelector('[data-date="' + date + '"]');
  if(current) current.focus({preventScroll:true});
});
$('calendarReset').onclick = function(){
  state.calendarDate = '';
  state.limit = 100;
  renderList();
  $('toggleCalendar').focus({preventScroll:true});
};
