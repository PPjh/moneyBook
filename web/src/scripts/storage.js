// Android bundles this same page; only persistence and OS integration are platform-specific.
var platform = window.MoneyBookPlatform || null;
if(window.MoneyBookNative && !platform){
  document.body.textContent = '安卓本机服务未能加载，已停止写入。请重开应用；不要卸载或清除数据。';
  throw new Error('Native adapter unavailable');
}

/* ===================== 存储 ===================== */
var mem = {}, storageOK = true, readErrors = {};
var store = (function(){
  if(platform) return platform.storage; // Never silently fall back to browser/temporary storage on Android.
  try{ localStorage.getItem('__jz_t'); return localStorage; }
  catch(e){ storageOK = false; return { getItem:function(k){ return Object.prototype.hasOwnProperty.call(mem,k)?mem[k]:null; },
                     setItem:function(k,v){ mem[k]=String(v); }, removeItem:function(k){ delete mem[k]; } }; }
})();

var KEY_REC = 'jz.records.v1', KEY_CFG = 'jz.config.v1';

function loadJSON(key, fallback){
  try{ var raw = store.getItem(key); if(!raw) return fallback; var v = JSON.parse(raw); return (v===null||v===undefined)?fallback:v; }
  catch(e){ readErrors[key] = true; return fallback; }
}
function saveJSON(key, val){
  try{ store.setItem(key, JSON.stringify(val)); return true; }
  catch(e){ toast(platform ? '保存失败：' + e.message : '保存失败：本机存储空间已满'); return false; }
}
