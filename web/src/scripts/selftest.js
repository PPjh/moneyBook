if(location.hash.indexOf('selftest') >= 0){
  var pass = 0, fail = [];
  function eq(a, b, name){ if(JSON.stringify(a) === JSON.stringify(b)) pass++; else fail.push(name + ' → ' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b)); }
  eq(toCents('12.34'), 1234, 'toCents 小数');
  eq(toCents('0.1'), 10, 'toCents 一位小数');
  eq(toCents('100'), 10000, 'toCents 整数');
  eq(toCents(''), 0, 'toCents 空');
  eq(toCents('abc'), 0, 'toCents 非法');
  eq(toCents(3.6), 4, 'toCents 数字入参按分处理');
  eq(yuan(1234), '12.34', 'yuan 基本');
  eq(yuan(123456789), '1,234,567.89', 'yuan 千分位');
  eq(yuan(-5), '-0.05', 'yuan 负数');
  eq(yuan(0), '0.00', 'yuan 零');
  eq(shiftMonth('2025-01', -1), '2024-12', 'shiftMonth 跨年往前');
  eq(shiftMonth('2025-12', 1), '2026-01', 'shiftMonth 跨年往后');
  eq(shiftMonth('2025-07', 6), '2026-01', 'shiftMonth 加半年');
  eq(monthLabel('2025-07'), '2025年7月', 'monthLabel');
  eq(daysInMonth('2024-02'), 29, 'daysInMonth 闰年');
  eq(daysInMonth('2025-02'), 28, 'daysInMonth 平年');
  var sample = [
    { type:'expense', cat:'餐饮', amount:3000 }, { type:'expense', cat:'餐饮', amount:1000 },
    { type:'expense', cat:'交通', amount:2000 }
  ];
  eq(sumCents(sample), 6000, 'sumCents');
  var ag = aggregate(sample);
  eq(ag.length, 2, 'aggregate 分类数');
  eq(ag[0].cat, '餐饮', 'aggregate 排序');
  eq(ag[0].cents, 4000, 'aggregate 金额');
  eq(Math.round(ag[0].pct), 67, 'aggregate 占比');
  eq(aggregate([]).length, 0, 'aggregate 空数组');
  eq(pinHash('1234','s') === pinHash('1234','s'), true, 'pinHash 稳定');
  eq(pinHash('1234','s') === pinHash('1234','t'), false, 'pinHash 加盐');
  eq(pinHash('1234','s') === pinHash('4321','s'), false, 'pinHash 区分密码');
  eq(ymd(new Date(2025, 6, 4)), '2025-07-04', 'ymd 补零');
  // 备份与恢复
  var bk = buildBackup();
  eq(bk.app, '轻记账', '备份带应用标识');
  eq(bk.count, records.length, '备份 count 与实际一致');
  eq(bk.records.length, records.length, '备份包含全部记录');
  eq('pin' in bk.config, false, '备份不含 PIN（文件外发不泄露密码）');
  eq(parseBackupText(JSON.stringify(bk)).ok, records.length > 0, '自家备份可回读（空账本会被拒绝）');
  var sample = JSON.stringify({ app:'轻记账', version:1, records:[
    { id:'a', date:'2025-07-04', amount:1200, type:'expense', cat:'餐饮', note:'午饭' }] });
  eq(parseBackupText(sample).ok, true, '备份文件可解析');
  eq(parseBackupText(sample).records.length, 1, '解析后条数一致');
  eq(parseBackupText(sample).records[0].amount, 1200, '解析后金额一致');
  var bare = parseBackupText(JSON.stringify([{ date:'2025-01-01', amount:1234, type:'expense', cat:'餐饮' }]));
  eq(bare.ok, true, '裸数组也能导入');
  eq(bare.records[0].amount, 1234, '裸数组金额按分解析');
  eq(parseBackupText('这不是 json').ok, false, '非 JSON 被拒绝');
  eq(parseBackupText('{"a":1}').ok, false, '缺少 records 被拒绝');
  eq(parseBackupText('{"records":[{"date":"bad","amount":1}]}').ok, false, '全为坏数据被拒绝');
  var partial = parseBackupText(JSON.stringify({ records:[
    { date:'2025-01-01', amount:100 }, { date:'x', amount:5 }, { date:'2025-01-02', amount:-1 }] }));
  eq(partial.ok, true, '部分坏数据仍可导入');
  eq(partial.bad, 2, '坏数据被计数跳过');
  eq(partial.records.length, 1, '只保留有效记录');
  var dupRows = normalizeRows([{ id:'a', date:'2025-01-01', amount:100 }, { id:'a', date:'2025-01-02', amount:200 }]);
  eq(dupRows.records.length, 2, '同 id 记录都保留');
  eq(dupRows.records[0].id !== dupRows.records[1].id, true, '重复 id 重新分配');
  var csv = toCSV();
  eq(csv.charCodeAt(0), 65279, 'CSV 带 BOM（Excel 中文不乱码）');
  eq(csv.indexOf('日期,类型,分类,金额(元),备注'), 1, 'CSV 表头正确');
  eq(csvCell('带,逗号') , '"带,逗号"', 'CSV 逗号转义');
  eq(csvCell('带"引号'), '"带""引号"', 'CSV 引号转义');
  eq(csvCell('普通'), '普通', 'CSV 普通字段不加引号');
  var pre = document.createElement('pre');
  pre.id = '__selftest';
  pre.textContent = (fail.length ? 'SELFTEST FAIL ' + fail.length + '/' + (pass+fail.length) + '\n' + fail.join('\n')
                                 : 'SELFTEST PASS ' + pass + '/' + pass);
  document.body.appendChild(pre);
  document.title = fail.length ? 'FAIL' : 'PASS';
}
