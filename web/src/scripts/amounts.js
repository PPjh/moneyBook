function $(id){ return document.getElementById(id); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, function(c){
  return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function toCents(v){
  if(typeof v === 'number'){ return Math.round(v); }
  var n = parseFloat(String(v==null?'':v).replace(/[^\d.\-]/g,''));
  return isFinite(n) ? Math.round(n*100) : 0;
}

/* ---- 金额算式求值：支持 + − × ÷ 与括号，不用 eval，非法输入返回 null ---- */
function evalAmount(text){
  var s = String(text == null ? '' : text)
    .replace(/[×✕xX]/g, '*').replace(/[÷]/g, '/')
    .replace(/[＋]/g, '+').replace(/[－−–]/g, '-')
    .replace(/\s+/g, '');
  if(!s || s.length > 80) return null;
  var i = 0;
  function number(){
    var m = /^\d+(\.\d*)?|^\.\d+/.exec(s.slice(i));
    if(!m) return null;
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function factor(){
    if(s.charAt(i) === '('){
      i++;
      var v = expr();
      if(s.charAt(i) !== ')') return null;
      i++;
      return v;
    }
    if(s.charAt(i) === '-'){ i++; var w = factor(); return w == null ? null : -w; }
    if(s.charAt(i) === '+'){ i++; return factor(); }
    return number();
  }
  function term(){
    var v = factor();
    if(v == null) return null;
    while(s.charAt(i) === '*' || s.charAt(i) === '/'){
      var op = s.charAt(i++), r = factor();
      if(r == null) return null;
      if(op === '*') v = v * r;
      else { if(r === 0) return null; v = v / r; }
    }
    return v;
  }
  function expr(){
    var v = term();
    if(v == null) return null;
    while(s.charAt(i) === '+' || s.charAt(i) === '-'){
      var op = s.charAt(i++), r = term();
      if(r == null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  var out = expr();
  if(out == null || i !== s.length || !isFinite(out)) return null;
  return out;
}
function hasOperator(text){ return /[+\-*/()]/.test(String(text == null ? '' : text)); }
/* 输入框最终要记录的金额（分）；算式不完整、结果为 0 或负数都返回 null */
function amountCents(){
  var v = evalAmount($('amt').value);
  if(v == null || !(v > 0)) return null;
  var cents = Math.round((v + Number.EPSILON) * 100);
  return Number.isSafeInteger(cents) && cents > 0 && cents <= MAX_CENTS ? cents : null;
}
function yuan(c){
  c = Math.round(c||0);
  var neg = c < 0, a = Math.abs(c);
  var s = String(Math.floor(a/100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg?'-':'') + s + '.' + String(a%100).padStart(2,'0');
}
function kYuan(c){ // 图表紧凑显示
  c = Math.round(c||0);
  var y = c/100;
  if(Math.abs(y) >= 10000) return (y/10000).toFixed(1) + '万';
  if(Math.abs(y) >= 1000) return Math.round(y) + '';
  return y.toFixed(y % 1 === 0 ? 0 : 1);
}
