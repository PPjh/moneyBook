function canonicalCategory(type, name){ return type === 'expense' && name === '玩具' ? '手办' : name; }
function catEmoji(type, name){
  name = canonicalCategory(type, name);
  var arr = CATS[type] || [];
  for(var i=0;i<arr.length;i++){ if(arr[i][0] === name) return arr[i][1]; }
  return '📦';
}
function catIcon(type, name){
  // Only this fixed bundled image is used; imported category text never becomes a resource URL.
  if(type === 'expense' && canonicalCategory(type, name) === '手办') return '<img class="category-image" src="category-toy.png" width="24" height="24" alt="" aria-hidden="true" draggable="false">';
  return esc(catEmoji(type, name));
}
function catColor(i){ return PALETTE[i % PALETTE.length]; }
function sumCents(list){ var s=0; for(var i=0;i<list.length;i++) s += list[i].amount; return s; }
function aggregate(list){
  var map = Object.create(null), out = [];
  for(var i=0;i<list.length;i++){
    var r = list[i];
    if(!map[r.cat]) map[r.cat] = { cat:r.cat, cents:0, n:0 };
    map[r.cat].cents += r.amount; map[r.cat].n++;
  }
  for(var k in map){ if(Object.prototype.hasOwnProperty.call(map,k)) out.push(map[k]); }
  out.sort(function(a,b){ return b.cents - a.cents; });
  var total = 0; for(var j=0;j<out.length;j++) total += out[j].cents;
  for(var m=0;m<out.length;m++){
    out[m].pct = total ? out[m].cents/total*100 : 0;
    out[m].color = catColor(m);
    out[m].emoji = catEmoji(list[0] ? list[0].type : 'expense', out[m].cat);
  }
  return out;
}
