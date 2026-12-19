/* ---- 备份面板 ---- */
var pending = null;

function snapListHTML(){
  var list = loadBackups();
  if(!list.length) return '<div class="empty"><span class="e">🗂</span>还没有本机快照<br>每天首次打开会自动存一份</div>';
  var h = '';
  list.forEach(function(b, i){
    var tag = b.reason === 'import' ? ' · 导入前' : (b.reason === 'preclear' ? ' · 清空前' : (b.reason === 'manual' ? ' · 手动' : ''));
    h += '<div class="snap"><span class="ico">🗂</span><span class="d"><b>' + stamp(b.ts) + tag + '</b>' +
         '<small>' + (b.corrupt ? '快照无法读取，原文件已保留' : b.n + ' 条记录') + '</small></span><span class="amt">¥' + yuan(b.total || 0) + '</span>' +
         '<button class="del" data-del="' + i + '">删除</button>' +
         '<button class="del" data-i="' + i + '" style="color:var(--brand)">恢复</button></div>';
  });
  return '<div class="card" style="padding:0;overflow:hidden">' + h + '</div>' +
         '<div class="note-hint">' + (platform ? '快照保存在应用私有目录，卸载或清除应用数据会删除。' : '快照保存在本机浏览器内，清除浏览器数据可能一并删除。') + '请使用「立即备份」把文件保存到固定文件夹，也可以另外保存一份。</div>';
}
function openSnapList(){
  pending = null;
  $('panelTitle').textContent = '本机快照（' + loadBackups().length + '）';
  $('panelBody').innerHTML = snapListHTML();
  $('panelFoot').hidden = true;
  showModal('panel'); $('panelClose').focus();
}
function openRestorePreview(rows, meta, fromSnap, idx){
  var have = Object.create(null);
  records.forEach(function(r){ have[r.id] = 1; });
  var dup = rows.filter(function(r){ return have[r.id]; }).length;
  var range = meta.range;
  if(!range){
    var ds = rows.map(function(r){ return r.date; }).sort();
    range = ds.length ? [ds[0], ds[ds.length-1]] : ['—', '—'];
  }
  var total = sumCents(rows.filter(function(r){ return r.type === 'expense'; }));
  pending = { rows: rows, mode: null, fromSnap: fromSnap, idx: idx, config:meta.config };
  $('panelTitle').textContent = '恢复预览';
  $('panelBody').innerHTML =
    '<div class="meta">' +
      '<div class="r"><span>来源</span><b>' + (fromSnap ? '本机快照 ' + stamp(meta.ts) : '备份文件') + '</b></div>' +
      '<div class="r"><span>记录条数</span><b>' + rows.length + ' 条</b></div>' +
      '<div class="r"><span>日期范围</span><b>' + esc(range[0]) + ' ~ ' + esc(range[1]) + '</b></div>' +
      '<div class="r"><span>其中支出合计</span><b>¥' + yuan(total) + '</b></div>' +
      '<div class="r"><span>当前已有</span><b>' + records.length + ' 条</b></div>' +
    '</div>' +
    '<div class="note-hint">' +
      '<b>合并导入</b>：按记录 ID 去重，只补进新的（本次会新增 ' + (rows.length - dup) + ' 条，跳过 ' + dup + ' 条重复）。<br>' +
      '<b>覆盖恢复</b>：用备份完全替换当前数据（当前 ' + records.length + ' 条会被替换掉）。<br>' +
      '无论选哪种，动手前都会自动存一份快照，恢复错了还能退回来。' +
    '</div>';
  $('panelFoot').hidden = false;
  showModal('panel'); $('panelClose').focus();
}
function closePanel(){
  var picker = $('panel').classList.contains('picker');
  hideModal('panel'); pending = null;
  $('panel').classList.remove('picker');
  $(picker ? 'categoryFilter' : 'restoreFileRow').focus();
}
