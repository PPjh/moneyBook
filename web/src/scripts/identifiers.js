function pinHash(pin, salt){
  var s = String(salt) + '|' + String(pin), h = 2166136261 >>> 0;
  for(var i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  for(var j=0;j<3000;j++){ h ^= h << 13; h >>>= 0; h = Math.imul(h, 2246822507) >>> 0; h ^= h >>> 15; }
  return (h >>> 0).toString(16);
}
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function legacyId(r){
  var s = JSON.stringify([r.date, r.amount, r.type, r.cat, r.note, r.ts]), a = 2166136261, b = 5381;
  for(var i=0;i<s.length;i++){ a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b,33) ^ s.charCodeAt(i); }
  return 'legacy-' + (a>>>0).toString(36) + (b>>>0).toString(36);
}
