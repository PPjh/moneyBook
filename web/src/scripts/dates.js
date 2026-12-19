function pad2(n){ return String(n).padStart(2,'0'); }
function ymd(d){ return d.getFullYear() + '-' + pad2(d.getMonth()+1) + '-' + pad2(d.getDate()); }
function todayStr(){ return ymd(new Date()); }
function curMonth(){ return todayStr().slice(0,7); }
function ymOf(dateStr){ return String(dateStr||'').slice(0,7); }
function shiftMonth(ym, delta){
  var p = String(ym).split('-'); var y = parseInt(p[0],10), m = parseInt(p[1],10);
  var d = new Date(y, m-1+delta, 1);
  return d.getFullYear() + '-' + pad2(d.getMonth()+1);
}
function monthLabel(ym){ var p = String(ym).split('-'); return parseInt(p[0],10) + '年' + parseInt(p[1],10) + '月'; }
function dayLabel(ds){
  var t = todayStr();
  if(ds === t) return '今天';
  var y = new Date(); y.setDate(y.getDate()-1);
  if(ds === ymd(y)) return '昨天';
  var p = ds.split('-');
  var d = new Date(+p[0], +p[1]-1, +p[2]);
  return (+p[1]) + '月' + (+p[2]) + '日 周' + WEEK[d.getDay()];
}
function daysInMonth(ym){
  var p = ym.split('-'); return new Date(+p[0], +p[1], 0).getDate();
}
function validDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || +date.slice(0,4) < (platform ? 1 : 1900)) return false;
  var d = new Date(date + 'T12:00:00');
  return isFinite(d.getTime()) && ymd(d) === date;
}
function validMonth(month){ return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && +month.slice(0,4) >= (platform ? 1 : 1900); }
