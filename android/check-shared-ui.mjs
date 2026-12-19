import { renderPage, readAsset } from '../web/compose.mjs';
/* Real-browser parity and native-adapter contract checks. This does not emulate Android's OS APIs. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const output = join(root, 'app/build/ui-checks'); mkdirSync(output, { recursive: true });
const source = renderPage();
const categoryImageName = 'category-toy.png';
const categoryImageBytes = readFileSync(join(root, '../web', categoryImageName));
assert.equal(categoryImageBytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),true,'custom category asset remains a PNG');
const categoryImageDimensions = {width:categoryImageBytes.readUInt32BE(16),height:categoryImageBytes.readUInt32BE(20)};
const adapter = readFileSync(join(root, 'app/src/main/web/native-adapter.js'), 'utf8');
const activity = readFileSync(join(root, 'app/src/main/java/io/github/ppjh/moneybook/MainActivity.java'), 'utf8');
const authentication = readFileSync(join(root, 'app/src/main/java/io/github/ppjh/moneybook/BiometricAuth.java'), 'utf8');
const ledger = readFileSync(join(root, 'app/src/main/java/io/github/ppjh/moneybook/Ledger.java'), 'utf8');
const nativeCategories = field => [...ledger.match(new RegExp('String\\[\\] '+field+' = \\{([\\s\\S]*?)\\};'))[1].matchAll(/"([^"]*)"/g)].map(match=>match[1]);
for (const text of [source, adapter, activity, authentication]) {
  assert.doesNotMatch(text, /系统指纹设置|biometricSettings|ACTION_BIOMETRIC_ENROLL|ACTION_SECURITY_SETTINGS/,
    'bundled settings, lock gate and bridge must not expose fingerprint settings or enrollment navigation');
}
assert.match(activity, /throw new IllegalStateException\("未检测到可用指纹"\)/);
assert.match(authentication, /: "未检测到可用指纹"/);
const version = readFileSync(join(root, 'app/build.gradle'), 'utf8').match(/versionName '([^']+)'/)[1];
const date = new Date(), month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const rows = [
  { id:'existing-native-a', type:'expense', amount:3800, cat:'餐饮', note:'午餐 · 一碗热腾腾的面', date:month+'-18', ts:10 },
  { id:'existing-native-b', type:'expense', amount:1800, cat:'饮品', note:'下午的一杯拿铁', date:month+'-18', ts:9 },
  { id:'existing-native-c', type:'income', amount:850000, cat:'工资', note:'认真生活的底气', date:month+'-16', ts:8 }
];
const config = { theme:'light', snapOn:false, autoExport:'off', backupTarget:'folder', budgets:{[month]:400000}, lastCat:{expense:'餐饮',income:'工资'}, lastFolderBackup:0, lastExport:0, lockDelay:60000, pin:null };
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/native/' || path === '/web/') {
    const native = path === '/native/';
    const html = native ? source.replace('<script>', '<script nonce="test-nonce" src="native-adapter.js"></script><script nonce="test-nonce">') : source;
    const headers = {'content-type':'text/html; charset=utf-8','cache-control':'no-store'};
    if(native) headers['content-security-policy'] = "default-src 'none'; script-src 'nonce-test-nonce'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
    response.writeHead(200, headers).end(html); return;
  }
  if (path === '/native/native-adapter.js') { response.writeHead(200, {'content-type':'text/javascript'}).end(adapter); return; }
  const name = path.split('/').pop();
  if (['icon-192.png','icon-512.png','icon-maskable-512.png',categoryImageName,'manifest.json','sw.js'].includes(name)) {
    response.writeHead(200, {'content-type':name.endsWith('.png')?'image/png':name.endsWith('.js')?'text/javascript':'application/json'}).end(readAsset(name)); return;
  }
  response.writeHead(404).end();
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({headless:true, channel:process.env.MONEYBOOK_BROWSER_CHANNEL || 'msedge'});
const results = [], errors = [];
async function pickCategory(page,name){
  await page.locator('#categoryFilter').click();
  await page.locator('#panelBody [data-choice="'+name+'"]').click();
}
async function context(native, pin = null, options = {}) {
  const ctx = await browser.newContext({viewport:options.viewport || {width:390,height:844},deviceScaleFactor:options.deviceScaleFactor || 1,hasTouch:!!options.hasTouch,isMobile:!!options.hasTouch,colorScheme:'light',reducedMotion:'reduce'});
  await ctx.addInitScript(({native,rows,config,pin,version,noPointer}) => {
    if(noPointer)Object.defineProperty(window,'PointerEvent',{configurable:true,value:undefined});
    if(!native) {
      if(!localStorage.getItem('jz.records.v1')) {
        localStorage.setItem('jz.records.v1',JSON.stringify(rows)); localStorage.setItem('jz.config.v1',JSON.stringify(config));
      } return;
    }
    const state = JSON.parse(sessionStorage.getItem('native-harness') || 'null') || {records:rows,config,pin,biometric:{enabled:!!pin,migrating:!!pin,available:true,deviceCredential:true,description:'使用系统指纹验证；可用手机锁屏密码备用'},locked:!!pin,snapshots:[],folder:{selected:true,name:'轻记账备份',granted:true,error:''},files:[]};
    state.locked = state.biometric.enabled; // Every page start needs a new native session.
    window.__nativeHarness = state;
    // Simulate Entry's canonical read without silently bulk-writing old physical SQLite rows.
    const canonicalRows=rows=>rows.map(row=>row.type==='expense'&&row.cat==='玩具'?{...row,cat:'手办'}:row);
    const save = () => sessionStorage.setItem('native-harness',JSON.stringify(state));
    const requireUnlocked=()=>{if(state.locked)throw Error('请先使用指纹解锁账本');};
    // Harness only: this represents a native OS callback, not a production page API.
    window.__completeNativeBiometric=success=>{
      if(!success)return false;
      state.biometric.enabled=true;state.biometric.migrating=false;state.pin=null;state.locked=false;save();
      window.MoneyBookPlatform.resume(false);return true;
    };
    function call(op,a) {
      if(op==='info') return {version};
      if(op==='get') {
        if(a.key==='jz.records.v1') return JSON.stringify(canonicalRows(state.records));
        if(a.key==='jz.config.v1') return JSON.stringify({...state.config,pin:null,biometric:state.biometric}); return null;
      }
      if(op==='set') {
        requireUnlocked();
        if(a.key==='jz.records.v1') { if(a.expected!==JSON.stringify(canonicalRows(state.records))) throw Error('账本已更新'); state.records=JSON.parse(a.value); }
        else { state.config=JSON.parse(a.value); delete state.config.pin; delete state.config.biometric; } save(); return true;
      }
      if(op==='theme'||op==='ready') return true;
      if(op==='lock'){state.locked=state.biometric.enabled;save();return true;}
      if(op==='biometricInfo')return state.biometric;
      if(op==='folder') return state.folder;
      if(op==='snapshots') return state.snapshots;
      if(op==='snapshot') {
        requireUnlocked();
        const snapshot={nativeId:'snapshot-'+Date.now(),ts:Date.now(),date:new Date().toISOString().slice(0,10),reason:a.reason,n:state.records.length,total:5600,rows:JSON.parse(JSON.stringify(canonicalRows(state.records))),config:{budgets:state.config.budgets}};
        state.snapshots.unshift(snapshot);state.snapshots=state.snapshots.slice(0,10);save();return snapshot;
      }
      if(op==='retainSnapshots') {requireUnlocked();state.snapshots=state.snapshots.filter(s=>a.keep.includes(s.nativeId));save();return true;}
      if(op==='import') {
        requireUnlocked();
        if(a.expected!==JSON.stringify(canonicalRows(state.records)))throw Error('账本已更新');
        const before=state.records.length;
        if(a.mode==='replace'){state.records=canonicalRows(a.rows);state.config.budgets=a.config.budgets||{};}
        else {const have=new Set(state.records.map(r=>r.id));state.records.push(...canonicalRows(a.rows).filter(r=>!have.has(r.id)));}
        save();return {ok:true,before,after:state.records.length,added:state.records.length-before,budgetSaved:true};
      }
      throw Error('Unsupported operation: '+op);
    }
    window.MoneyBookNative = {
      call:(op,args)=>{try{return JSON.stringify({ok:true,value:call(op,JSON.parse(args))});}catch(e){return JSON.stringify({ok:false,error:e.message});}},
      request:(id,op,args)=>setTimeout(()=>{
        try {
          const a=JSON.parse(args);let value=true;
          if(state.cancelNext){state.cancelNext=false;throw Error('已取消');}
          if(op==='biometricAuth') {
            if(state.failAuth)throw Error('系统验证失败，原设置保持不变');
            if(a.action!=='unlock')requireUnlocked();
            if(a.action==='enable'&&!state.biometric.available)throw Error('未检测到可用指纹');
            state.biometric.enabled=a.action!=='disable';state.biometric.migrating=false;state.pin=null;state.locked=false;
            value=state.biometric;save();window.MoneyBookPlatform.resume(false);
          } else {
            requireUnlocked();
            if(!['backup','chooseFolder','forgetFolder','saveFile','importFile'].includes(op))throw Error('不支持的异步操作');
          }
          if(op==='backup') {
            if(state.failBackup)throw Error('设备存储空间不足');
            state.files.push({text:JSON.stringify({records:canonicalRows(state.records),config:{budgets:state.config.budgets}})});
            state.config.lastFolderBackup=Date.now();state.config.lastExport=state.config.lastFolderBackup;
          }
          if(op==='chooseFolder'){state.folder={selected:true,name:'新备份目录',granted:true,error:''};state.config.backupTarget='folder';state.config.lastFolderBackup=0;value=state.folder;}
          if(op==='forgetFolder'){state.folder={selected:false,name:'',granted:false};state.config.backupTarget='download';}
          if(op==='saveFile')state.files.push(a);
          if(op==='importFile')value=state.importText;
          save();window.__moneybookResolve(id,{ok:true,value});
        }catch(e){save();window.__moneybookResolve(id,{ok:false,error:e.message});}
      },0)
    };
  },{native,rows:options.rows || rows,config:{...config,...options.config},pin,version,noPointer:!!options.noPointer});
  const page = await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  const response=await page.goto(origin+(native?'/native/':'/web/'),{waitUntil:'networkidle'});
  return {ctx,page,response};
}
try {
  for(const path of ['/web/','/native/']){
    const response=await fetch(origin+path+categoryImageName);
    assert.equal(response.status,200,'custom category image is explicitly served for '+path);
    assert.equal(response.headers.get('content-type'),'image/png');
    assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'),createHash('sha256').update(categoryImageBytes).digest('hex'),'served image bytes match the local PNG');
  }
  // Compare a busy month with a smaller previous month, including the same category on both sides.
  for(const nativeStats of [false,true]){
    const sample=[];
    function entry(ym,type,cat,amount){
      sample.push({id:'stat-'+sample.length,type,cat,amount,date:ym+'-01',ts:sample.length+1,note:''});
    }
    const ymAt=i=>new Date(Date.UTC(date.getFullYear(),date.getMonth()-i,1)).toISOString().slice(0,7);
    for(let i=5;i>=1;i--){
      entry(ymAt(i),'expense','餐饮',[0,320000,520000,270000,425000,390000][i]);
      entry(ymAt(i),'income','工资',[0,620000,450000,515000,580000,540000][i]);
    }
    for(const [name,amount] of [['居住',180000],['餐饮',48000],['餐饮',33000],['餐饮',19000],['交通',42000],['手办',35000],['理财',26000],['饮品',10000],['会员',7000]])entry(month,'expense',name,amount);
    entry(month,'income','工资',630000);entry(month,'income','理财',20000);
    const {page,ctx}=await context(nativeStats,null,{rows:sample});
    await page.locator('#toggleSearch').click();await page.locator('#searchInput').fill('>99999');
    await page.locator('#allMonths').check();
    await page.locator('button[data-view="stats"]').click();
    assert.equal(await page.locator('#stTotal').innerText(),'4,000.00');
    assert.equal(await page.locator('#stPer').innerText(),'444.44');
    assert.match(await page.locator('.stat-change').innerText(),/增加.*800\.00.*25%/);
    assert.equal(await page.locator('#rankBox .ri').count(),7);
    assert.match(await page.locator('#rankBox .ri').first().innerText(),/居住/);
    assert.match(await page.locator('.legend').innerText(),/其余3类/);
    assert.match(await page.locator('#trendReadout').innerText(),/2,500\.00/);
    if(nativeStats)await page.screenshot({path:join(output,version+'-stats.png')});
    await page.locator('[data-range="12"]').click();
    assert.equal(await page.locator('.tcol').count(),12);
    const timeline=()=>page.locator('.tcol').evaluateAll(cols=>cols.map(c=>c.dataset.month));
    const initial=await timeline();
    await page.locator('.tcol').nth(9).locator('i').first().click();
    assert.match(await page.locator('#trendReadout').innerText(),/-700\.00/);
    assert.equal(await page.locator('#stTotal').innerText(),'5,200.00');
    assert.equal(await page.locator('#monthPicker').inputValue(),ymAt(2));
    assert.equal(await page.locator('#stTop').innerText(),'餐饮');
    assert.equal(await page.locator('#rankBox .ri').count(),1);
    assert.match(await page.locator('#rankBox').innerText(),/5,200\.00/);
    assert.deepEqual(await timeline(),initial);
    assert.equal(await page.locator('.tcol[aria-pressed=true]').getAttribute('data-month'),ymAt(2));
    if(nativeStats)await page.screenshot({path:join(output,version+'-selected-month.png')});
    await page.locator('#statSeg [data-type="income"]').click();
    assert.equal(await page.locator('#stTop').innerText(),'工资');
    await page.locator('.tcol').nth(10).click();
    assert.match(await page.locator('#rankBox').innerText(),/6,200\.00/);
    await page.locator('#rankBox .ri').click();
    assert.equal(await page.locator('#listBox .rec').count(),1);
    assert.match(await page.locator('#listBox .rec').innerText(),/6,200\.00/);
    await page.locator('button[data-view="stats"]').click();
    await page.locator('.tcol').first().click();
    assert.equal(await page.locator('#rankCard').isVisible(),false);
    assert.equal(await page.locator('#donutCard .legend').count(),0);
    await page.locator('[data-range="6"]').click();
    assert.equal(await page.locator('.tcol[aria-pressed=true]').getAttribute('data-month'),initial[0]);
    await page.locator('#statSeg [data-type="expense"]').click();
    await page.locator('#todayBtn').click();
    await page.locator('[data-sort="count"]').click();
    assert.match(await page.locator('#rankBox .ri').first().innerText(),/餐饮/);
    assert.match(await page.locator('#rankBox .ri').first().innerText(),/33\.3%/);
    if(nativeStats){
      await page.locator('#rankBox').scrollIntoViewIfNeeded();
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('#toast')).opacity==='0');
      await page.screenshot({path:join(output,version+'-rank.png')});
    }
    await page.locator('#rankBox .ri').first().click();
    assert.equal(await page.locator('#listBox .rec').count(),3);
    assert.equal(await page.locator('#allMonths').isChecked(),false);
    assert.equal(await page.locator('#searchInput').inputValue(),'');
    await page.locator('button[data-view="stats"]').click();
    await page.locator('#statSeg [data-type="income"]').click();
    assert.equal(await page.locator('#stTotal').innerText(),'6,500.00');
    await page.locator('.legend [data-stat-cat="理财"]').click();
    assert.equal(await page.locator('#listBox .rec').count(),1);
    assert.match(await page.locator('#listBox .rec .amt').innerText(),/200\.00/);
    await page.locator('button[data-view="stats"]').click();
    await page.locator('#nextM').click();
    assert.equal(await page.locator('#rankCard').isVisible(),false);
    assert.equal(await page.locator('#stPer').innerText(),'—');
    await ctx.close();
  }
  results.push('Statistics: monthly comparison, six/twelve months, negative balances, one-tap synchronized months, stable timeline, count shares, type-specific details, empty months');
  const web = await context(false), native = await context(true), p = native.page;
  for (const [type, field] of [['expense','EXPENSE'],['income','INCOME']]) {
    const icons = nativeCategories(field+'_EMOJI');
    assert.deepEqual(await p.evaluate(type=>window.__jz.CATS[type],type),nativeCategories(field).map((name,index)=>[name,icons[index]]),type+' categories and icons match native ledger');
  }
  const layout = await p.evaluate(() => {
    const box = selector => { const r=document.querySelector(selector).getBoundingClientRect(); return {top:r.top,height:r.height}; };
    return {header:box('.topbar'),summary:box('.summary'),budget:box('.budget-card'),overview:box('.overview'),details:box('.list-heading'),record:box('.rec')};
  });
  results.push({mobileLayout:layout});
  assert.ok(layout.header.height <= 54, 'mobile header should stay compact');
  assert.ok(layout.summary.height <= 110, 'monthly label and amount share a compact row');
  assert.ok(layout.budget.height <= 120, 'budget amount and caption share a row');
  assert.ok(layout.overview.height <= 238, 'combined cards must be smaller than 1.1.1 (268px)');
  assert.ok(layout.details.top <= 365, 'collapsed search must not reserve a full search row');
  assert.ok(layout.record.height>=52 && layout.record.height<=60, 'slightly smaller rows retain a comfortable touch target');
  for(const name of ['details','calendar','search','statistics','entry','dark']) {
    if(name==='calendar')for(const x of [web,native]){
      await x.page.locator('#toggleCalendar').click();
      await x.page.locator('[data-date="'+month+'-18"]').click();
      assert.equal(await x.page.locator('#calendarExpense').innerText(),'¥56.00');
      assert.equal(await x.page.locator('#listCount').innerText(),'2 笔记录');
    }
    if(name==='search')for(const x of [web,native]){await x.page.locator('#toggleSearch').click();await x.page.locator('#searchInput').fill('午餐');}
    if(name==='statistics')for(const x of [web,native])await x.page.locator('[data-view="stats"]').click();
    if(name==='entry')for(const x of [web,native]){await x.page.locator('[data-view="list"]').click();await x.page.locator('#fab').click();}
    if(name==='dark')for(const x of [web,native]){await x.page.locator('#sheetCancel').click();await x.page.locator('[data-view="me"]').click();await x.page.locator('#themeSelect').selectOption('dark');await x.page.locator('[data-view="list"]').click();}
    await Promise.all([web.page,native.page].map(page=>page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(Array.from(document.images,img=>img.decode()));
      await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));
    })));
    if(name==='entry')await Promise.all([web.page,native.page].map(page=>page.waitForTimeout(600)));
    const a=await web.page.screenshot({path:join(output,'web-'+name+'.png')}),b=await p.screenshot({path:join(output,'android-'+name+'.png')});
    assert.equal(createHash('sha256').update(a).digest('hex'),createHash('sha256').update(b).digest('hex'),name+' screenshot must match Web pixel-for-pixel in the same browser');
    results.push(name+': shared Web/native-adapter screenshots are pixel-identical at 390 × 844');
    if(name==='calendar')for(const x of [web,native])await x.page.locator('#toggleCalendar').click();
    if(name==='search')for(const x of [web,native]){await x.page.locator('#clearSearch').click();await x.page.locator('#closeSearch').click();}
  }
  for(const x of [web,native]) {
    const page=x.page;
    assert.equal(await page.locator('#searchPopover').isVisible(),false);
    await page.locator('#toggleSearch').click();
    assert.equal(await page.locator('#searchInput').evaluate(el=>el===document.activeElement),true);
    await page.locator('#searchInput').fill('午餐');
    assert.equal(await page.locator('#listCount').innerText(),'1 笔记录');
    assert.equal(await page.locator('#sumExp').innerText(),'¥56.00','search never changes the monthly amount');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#searchPopover').isVisible(),false);
    assert.equal(await page.locator('#toggleSearch').evaluate(el=>el.classList.contains('has-query')),true);
    assert.match(await page.locator('#filterInfo').innerText(),/午餐/);
    await page.locator('#toggleSearch').click();assert.equal(await page.locator('#searchInput').inputValue(),'午餐');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#searchPopover').isVisible(),false);
    assert.equal(await page.locator('#toggleSearch').evaluate(el=>el===document.activeElement),true);
    await page.locator('#toggleSearch').click();await page.locator('#summaryLabel').click();
    assert.equal(await page.locator('#searchPopover').isVisible(),false,'outside click dismisses popup');
    await page.locator('#toggleSearch').click();await page.locator('#clearSearch').click();
    assert.equal(await page.locator('#listCount').innerText(),'3 笔记录');
    assert.equal(await page.locator('#toggleSearch').evaluate(el=>el.classList.contains('has-query')),false);
    await page.keyboard.press('Tab');await page.keyboard.press('Tab');
    assert.equal(await page.locator('#searchPopover').isVisible(),false,'keyboard can leave the non-modal search popup');
    await page.locator('#toggleSearch').click();await page.locator('[data-view="stats"]').click();
    assert.equal(await page.locator('#searchPopover').isVisible(),false,'switching pages dismisses search');
    await page.locator('[data-view="list"]').click();
    if(x===native) {
      await page.locator('#toggleSearch').click();
      assert.equal(await page.evaluate(()=>window.MoneyBookPlatform.back()),true,'native back first closes search');
      assert.equal(await page.locator('#searchPopover').isVisible(),false);
    }
  }
  results.push('search popup: hidden by default, focus, live filtering, active marker, Enter/Escape/outside/Tab/view-change dismissal, query preservation, clear and native back');
  const amountRows=[
    {id:'low',type:'expense',amount:9999,cat:'维修',note:'灯具',date:month+'-01',ts:1},
    {id:'equal',type:'expense',amount:10000,cat:'维修',note:'家电',date:month+'-02',ts:2},
    {id:'high',type:'expense',amount:10001,cat:'维修',note:'水管',date:month+'-03',ts:3},
    {id:'income',type:'income',amount:20000,cat:'工资',note:'',date:month+'-04',ts:4},
    {id:'old',type:'expense',amount:50000,cat:'维修',note:'历史',date:'2025-01-01',ts:5}
  ];
  for(const isNative of [false,true]){
    const test=await context(isNative,null,{rows:amountRows}), page=test.page;
    await page.locator('#toggleSearch').click();
    assert.match(await page.locator('#searchHelp').innerText(),/>100/,'amount syntax is explained where users search');
    for(const [query,count] of [['>100',2],['>=100',3],['<100',1],['<=100',2],['=100',1],['大于100',2],['维修 >100',1],['>=100 <200',2],['>100.01',1]]){
      await page.locator('#searchInput').fill(query);
      assert.equal(await page.locator('#listCount').innerText(),count+' 笔记录','amount comparison '+query);
      assert.equal(await page.locator('#sumExp').innerText(),'¥300.00','monthly summary stays unfiltered');
    }
    await page.locator('#searchInput').fill('>100.001');
    assert.equal(await page.locator('#listCount').innerText(),'0 笔记录');
    assert.match(await page.locator('#filterInfo').innerText(),/格式有误/,'malformed conditions show an inline error, never unfiltered results');
    await page.locator('#searchInput').fill('>100');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#searchPopover').isVisible(),false);
    assert.match(await page.locator('#filterInfo').innerText(),/条件：“>100”/,'collapsed search retains visible conditions');
    await page.locator('#allMonths').check();
    assert.equal(await page.locator('#listCount').innerText(),'3 笔记录','amount searches can include older months');
    await page.locator('#listSeg button[data-filter="expense"]').click();
    await pickCategory(page,'维修');
    assert.equal(await page.locator('#listCount').innerText(),'2 笔记录','amount, month, type and category filters compose');
    await page.locator('#toggleSearch').click();
    if(isNative)await page.screenshot({path:join(output,version+'-amount-search.png')});
    await page.locator('#clearSearch').click();
    assert.equal(await page.locator('#listCount').innerText(),'4 笔记录','clearing amount keeps other filters');
    assert.equal(await page.evaluate(()=>window.__jz.buildBackup().records.length),5,'search never changes ledger data');
    await test.ctx.close();
  }
  results.push('amount conditions: >/>=/</<=/=, Chinese aliases, exact-cent boundaries, combined keywords/ranges/type/category/month, invalid input errors, clear and collapsed markers; Web/native unchanged data and monthly totals');
  for(const x of [web,native]) {
    const page=x.page;
    await page.locator('#fab').click();
    await page.locator('#cats button[data-cat="维修"]').click();
    await page.locator('#amt').fill('12.5+3');await page.locator('#note').fill('维修测试 · 修水管');
    if(x===native)await page.screenshot({path:join(output,version+'-repair-category.png')});
    await page.locator('#sheetSave').click();
    await pickCategory(page,'维修');
    assert.equal(await page.locator('#listBox .rec').count(),1,'repair filter excludes existing entries');
    assert.match(await page.locator('#listBox .rec .ico').innerText(),/🔧/);
    assert.match(await page.locator('#listBox .rec .amt').innerText(),/15\.50/);
    await page.locator('#listBox .rec').click();
    assert.equal(await page.locator('#cats button[data-cat="维修"]').evaluate(el=>el.classList.contains('on')),true,'editing preserves repair category');
    await page.locator('#amt').fill('20');await page.locator('#sheetSave').click();
    await page.locator('button[data-view="stats"]').click();
    assert.match(await page.locator('#rankBox .ri').filter({hasText:'维修'}).innerText(),/20\.00/,'repair included in expense ranking');
    assert.match(await page.locator('#donutCard').innerText(),/维修/,'repair included in chart legend');
    const backup=await page.evaluate(()=>window.__jz.buildBackup());
    assert.equal(backup.records.find(r=>r.cat==='维修').amount,2000,'repair category and amount retained by JSON backup');
    await page.locator('button[data-view="list"]').click();
    await pickCategory(page,'');
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await page.locator('#listCount').innerText(),'4 笔记录','new repair and original rows survive reopen');
    assert.equal(await page.locator('#listBox .rec').filter({hasText:'维修测试'}).count(),1);
  }
  results.push('repair expense: Web/native category and icon parity, add/edit/filter, chart/ranking, JSON backup and reopen preserve new and existing rows');
  assert.equal(await p.evaluate(()=>window.__nativeHarness.records.length),4);
  assert.equal(await p.evaluate(()=>window.__nativeHarness.records.find(r=>r.id==='existing-native-a').amount),3800);
  await p.reload({waitUntil:'networkidle'});assert.equal(await p.locator('#listCount').innerText(),'4 笔记录');
  results.push('existing native IDs/amounts preserved; add and reload use the native storage adapter');
  await p.locator('[data-view="me"]').click();await p.locator('#backupNowRow').click();
  await p.waitForFunction(()=>window.__nativeHarness.files.length===1);
  const success=await p.evaluate(()=>window.__nativeHarness.config.lastFolderBackup);assert.ok(success>0);
  await p.evaluate(()=>window.__nativeHarness.failBackup=true);await p.locator('#backupNowRow').click();
  await p.waitForFunction(()=>document.getElementById('toast').textContent.includes('备份失败'));
  assert.equal(await p.evaluate(()=>window.__nativeHarness.config.lastFolderBackup),success);
  await p.evaluate(()=>{window.__nativeHarness.cancelNext=true;});await p.locator('#backupFolderRow').click();
  await p.waitForFunction(()=>!document.getElementById('backupFolderRow').disabled);
  assert.match(await p.locator('#backupFolderInfo').innerText(),/轻记账备份/);
  results.push('native fixed-folder route: write success, failure leaves success time, cancelling preserves old folder');
  await p.evaluate(({month})=>{window.__nativeHarness.importText=JSON.stringify({records:[{id:'imported',type:'income',amount:123400,cat:'工资',note:'导入',date:month+'-18',ts:1}],config:{budgets:{[month]:900000},pin:'must-not-import'}});},{month});
  await p.locator('#restoreFileRow').click();await p.waitForFunction(()=>document.getElementById('panel').classList.contains('show'));
  await p.locator('#panelReplace').click();assert.equal(await p.evaluate(()=>window.__nativeHarness.records[0].id),'imported');
  assert.equal(await p.evaluate(month=>window.__nativeHarness.config.budgets[month],month),900000);
  results.push('native document import -> shared preview -> confirmed native replacement includes budgets');
  await web.ctx.close();await native.ctx.close();
  async function openNewEntry(page){
    await page.locator('#fab').click();
    await page.waitForFunction(()=>document.activeElement===document.getElementById('amt'));
  }
  async function checkCategoryImage(page,container,label,size){
    const image=container.locator('img.category-image');
    assert.equal(await image.count(),1,label+' contains exactly one custom image');
    const actual=await image.evaluate(async el=>{
      await el.decode();
      const style=getComputedStyle(el),box=el.getBoundingClientRect();
      return {complete:el.complete,naturalWidth:el.naturalWidth,naturalHeight:el.naturalHeight,src:el.currentSrc,objectFit:style.objectFit,width:box.width,height:box.height};
    });
    assert.equal(actual.complete,true,label+' image loads');
    assert.ok(actual.naturalWidth>0&&actual.naturalHeight>0,label+' image has decoded pixels');
    assert.deepEqual([actual.naturalWidth,actual.naturalHeight],[categoryImageDimensions.width,categoryImageDimensions.height],label+' keeps original pixel dimensions');
    assert.equal(actual.src,new URL(categoryImageName,page.url()).href,label+' uses the fixed local image URL');
    assert.equal(new URL(actual.src).origin,origin,label+' stays on the same origin');
    assert.equal(actual.objectFit,'contain',label+' preserves the portrait aspect ratio');
    assert.ok(Math.abs(actual.width-size)<0.5&&Math.abs(actual.height-size)<0.5,label+' uses its bounded icon slot');
  }
  async function checkExpenseCategory(isNative, scenario,theme='light'){
    const {category,icon,note,image,previous,next,png}=scenario;
    const test=await context(isNative,null,{hasTouch:!!png&&theme==='dark',config:{theme}}), page=test.page;
    const choice=()=>page.locator('#cats .cat[data-cat="'+category+'"]');
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    if(isNative&&png)assert.match(await test.response.headerValue('content-security-policy'),/img-src 'self' data:/,'native harness retains its same-origin image CSP');
    await openNewEntry(page);
    assert.equal(await page.locator('#cats .cat').count(),22,'new expenses offer exactly 22 active categories');
    const names=await page.locator('#cats .cat').evaluateAll(els=>els.map(el=>el.dataset.cat));
    assert.deepEqual(names.slice(names.indexOf(category)-1,names.indexOf(category)+2),[previous,category,next],category+' has the expected adjacent categories');
    if(category==='生鲜')assert.deepEqual(names.slice(0,2),['餐饮','生鲜'],'fresh produce follows dining in the picker');
    if(png){
      await checkCategoryImage(page,choice(),'picker / '+theme,28);
      assert.ok((await choice().boundingBox()).height<=74,'portrait image cannot enlarge the category button');
      const otherIcons=await page.locator('#cats .cat').evaluateAll((els,custom)=>els.filter(el=>el.dataset.cat!==custom).map(el=>[el.dataset.cat,el.querySelector('.e').textContent,el.querySelectorAll('img').length]),category);
      const expected=await page.evaluate(custom=>window.__jz.CATS.expense.filter(c=>c[0]!==custom).map(c=>[c[0],c[1],0]),category);
      assert.deepEqual(otherIcons,expected,'other expense categories keep their emoji icons');
      assert.equal(await page.evaluate(custom=>window.__jz.CATS.expense.find(c=>c[0]===custom)[1],category),icon,'metadata retains its text fallback');
    } else assert.ok((await choice().innerText()).includes(icon),category+' uses its registered icon');
    await page.locator('#typeSeg button[data-type="income"]').click();
    assert.equal(await choice().count(),0,'income categories do not gain '+category);
    if(png)assert.equal(await page.locator('#cats img.category-image').count(),0,'income picker retains emoji icons only');
    await page.locator('#typeSeg button[data-type="expense"]').click();
    await choice().click();
    await page.locator('#amt').fill('36.80');
    if(png){
      await page.evaluate(()=>{window.__customImageBlurCount=0;document.getElementById('amt').addEventListener('blur',()=>window.__customImageBlurCount++);});
      // The decorative image ignores pointer events, so hit its position as a user would.
      const imageBox=await choice().locator('img').boundingBox();
      const x=imageBox.x+imageBox.width/2,y=imageBox.y+imageBox.height/2;
      if(theme==='dark')await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'amt','choosing the image preserves amount focus');
      assert.equal(await page.evaluate(()=>window.__customImageBlurCount),0,'image pointer selection does not blur the amount');
      await checkCategoryImage(page,choice(),'selected picker / '+theme,28);
    }
    await page.locator('#note').fill(note);
    if(isNative)await page.screenshot({path:join(output,version+'-'+image+(theme==='dark'?'-dark':'')+'.png')});
    await page.locator('#sheetSave').click();
    await pickCategory(page,category);
    assert.equal(await page.locator('#listBox .rec').count(),1,category+' filter excludes existing categories');
    if(png){
      await checkCategoryImage(page,page.locator('#listBox .rec .ico'),'ledger / '+theme,30);
      assert.ok((await page.locator('#listBox .rec').boundingBox()).height<=60,'image cannot enlarge the compact ledger row');
    }else assert.ok((await page.locator('#listBox .rec .ico').innerText()).includes(icon));
    assert.match(await page.locator('#listBox .rec .amt').innerText(),/36\.80/);
    const entryId=await page.locator('#listBox .rec').getAttribute('data-id');
    await page.locator('#listBox .rec').click();
    assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),category,'editing keeps '+category+' selected');
    if(png)await checkCategoryImage(page,choice(),'editing picker / '+theme,28);
    assert.equal(await page.locator('#amt').inputValue(),'36.80');
    await page.locator('#amt').fill('42.15');await page.locator('#sheetSave').click();
    assert.equal(await page.locator('#sumExp').innerText(),'¥98.15',category+' contributes to the monthly expense total');
    await page.locator('button[data-view="stats"]').click();
    assert.match(await page.locator('#rankBox .ri').filter({hasText:category}).innerText(),/42\.15/,category+' appears in expense ranking');
    if(png){
      const rank=page.locator('#rankBox .ri').filter({hasText:category});
      await checkCategoryImage(page,rank,'ranking / '+theme,20);
      assert.ok((await rank.boundingBox()).height<=60,'image cannot enlarge ranking rows');
    }
    assert.ok((await page.locator('#donutCard .legend').innerText()).includes(category),category+' appears in chart legend');
    const exported=await page.evaluate(()=>{
      const backup=window.__jz.buildBackup();
      return {backup,parsed:window.__jz.parseBackupText(JSON.stringify(backup)),csv:window.__jz.toCSV()};
    });
    const entry=exported.backup.records.find(r=>r.id===entryId);
    assert.deepEqual([entry.id,entry.type,entry.amount,entry.cat,entry.note],[entryId,'expense',4215,category,note],'JSON backup keeps the edited '+category+' entry and its identity');
    assert.equal(exported.parsed.ok,true,'JSON backup can be read again');
    assert.equal(exported.parsed.records.find(r=>r.id===entryId).cat,category);
    assert.equal(exported.parsed.records.find(r=>r.id===entryId).amount,4215);
    assert.ok(exported.csv.includes('支出,'+category+',42.15,'+note),'CSV preserves '+category+' category, amount and note');
    assert.deepEqual(exported.backup.records.filter(r=>r.id!==entryId).sort((a,b)=>a.id.localeCompare(b.id)),rows.slice().sort((a,b)=>a.id.localeCompare(b.id)),'new and edited '+category+' never changes original records');
    await page.locator('button[data-view="list"]').click();
    await page.reload({waitUntil:'networkidle'});
    assert.equal(await page.locator('#listCount').innerText(),'4 笔记录',category+' and the three original records survive reopening');
    assert.equal(await page.locator('#listBox .rec').filter({hasText:note}).getAttribute('data-id'),entryId);
    if(png)await checkCategoryImage(page,page.locator('#listBox .rec').filter({hasText:note}).locator('.ico'),'reopened ledger / '+theme,30);
    const reopened=await page.evaluate(()=>window.__jz.buildBackup().records);
    assert.equal(reopened.find(r=>r.id===entryId).cat,category);
    assert.equal(reopened.find(r=>r.id===entryId).amount,4215);
    assert.deepEqual(reopened.filter(r=>r.id!==entryId).sort((a,b)=>a.id.localeCompare(b.id)),rows.slice().sort((a,b)=>a.id.localeCompare(b.id)),'original records remain intact after reopen');
    await test.ctx.close();
  }
  for(const scenario of [
    {category:'生鲜',icon:'🥬',previous:'餐饮',next:'零食',note:'生鲜测试 · 蔬菜水果',image:'shengxian-entry'},
    {category:'会员',icon:'💳',previous:'娱乐',next:'手办',note:'会员测试 · 视频续费',image:'membership-entry'},
    {category:'手办',icon:'🧸',previous:'会员',next:'学习',note:'手办测试 · 收藏展示',image:'toy-image',png:true}
  ]){
    for(const isNative of [false,true]){
      await checkExpenseCategory(isNative,scenario);
      if(scenario.png)await checkExpenseCategory(isNative,scenario,'dark');
    }
    results.push(scenario.category+' expense: 22 active categories, expected icon and picker position, no income addition, add/edit/filter, monthly total/chart/ranking, JSON/CSV backup and reopen preserve new and original entries on Web/native');
  }
  results.push('custom category PNG: original pixels and fixed same-origin URL, native harness image CSP, 28/30/20px contain slots, light/dark picker/detail/edit/rank/reopen, other emoji unchanged and image selection preserves amount focus; PWA Service Worker offline coverage is in browser-check.mjs, not an Android device claim');
  for(const isNative of [false,true]){
    const legacyWithoutId={type:'expense',amount:3300,cat:'玩具',note:'无 ID 旧玩具',date:'2026-01-04',ts:0};
    const legacyId='legacy-1fd3n6ckgc7qe'; // Original pre-rename legacy hash, not recomputed from 手办.
    const mixed=[
      {id:'old-toy',type:'expense',amount:12345,cat:'玩具',note:'旧玩具记录',date:month+'-01',ts:1},
      {id:'new-figure',type:'expense',amount:2550,cat:'手办',note:'新手办记录',date:month+'-02',ts:2},
      {id:'income-toy',type:'income',amount:7000,cat:'玩具',note:'收入自定义类别',date:month+'-03',ts:3},
      {id:legacyId,...legacyWithoutId}
    ];
    const expected=mixed.map(row=>row.type==='expense'&&row.cat==='玩具'?{...row,cat:'手办'}:row).sort((a,b)=>a.id.localeCompare(b.id));
    const test=await context(isNative,null,{rows:mixed,config:{lastCat:{expense:'玩具',income:'工资'}}}),page=test.page;
    if(isNative)assert.equal(await page.evaluate(()=>window.__nativeHarness.records.find(r=>r.id==='old-toy').cat),'玩具','native canonical reads do not bulk-write the old physical row');
    assert.equal(await page.locator('#listBox .rec[data-id="income-toy"] .mid .c').innerText(),'玩具','unknown income category remains unchanged');
    assert.equal(await page.locator('#listBox .rec[data-id="income-toy"] img.category-image').count(),0,'custom image is expense-only');
    await openNewEntry(page);
    assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),'手办','old remembered toy category selects figure');
    assert.equal(await page.locator('#cats .cat[data-cat="玩具"]').count(),0,'picker exposes no old toy category');
    await checkCategoryImage(page,page.locator('#cats .cat[data-cat="手办"]'),'legacy default picker',28);
    await page.locator('#sheetCancel').click();
    await page.locator('#listSeg button[data-filter="expense"]').click();
    await pickCategory(page,'手办');
    assert.equal(await page.locator('#panelBody [data-choice="玩具"]').count(),0,'expense filters unify old toy with figure');
    assert.equal(await page.locator('#listBox .rec').count(),2);
    assert.deepEqual(await page.locator('#listBox .rec .mid .c').allInnerTexts(),['手办','手办']);
    for(const id of ['old-toy','new-figure'])await checkCategoryImage(page,page.locator('#listBox .rec[data-id="'+id+'"] .ico'),'unified '+id+' ledger',30);
    assert.equal(await page.locator('#sumExp').innerText(),'¥148.95');
    await page.locator('button[data-view="stats"]').click();
    const rank=page.locator('#rankBox .ri').filter({hasText:'手办'});
    assert.equal(await rank.count(),1,'statistics aggregate both names into one expense category');
    assert.match(await rank.innerText(),/148\.95/);
    await checkCategoryImage(page,rank,'unified legacy ranking',20);
    assert.ok((await page.locator('#donutCard .legend').innerText()).includes('手办'));
    const backup=await page.evaluate(()=>window.__jz.buildBackup());
    assert.deepEqual(backup.records.slice().sort((a,b)=>a.id.localeCompare(b.id)),expected,'canonical backup keeps original IDs, amounts, timestamps, dates and notes');
    assert.equal(JSON.stringify(backup).includes(categoryImageName),false,'ledger backups store category text, not image markup or paths');
    const csv=await page.evaluate(()=>window.__jz.toCSV());
    assert.ok(csv.includes('支出,手办,123.45,旧玩具记录')&&csv.includes('支出,手办,25.50,新手办记录'));
    assert.ok(csv.includes('支出,手办,33.00,无 ID 旧玩具'));
    assert.ok(csv.includes('收入,玩具,70.00,收入自定义类别'));
    await page.locator('button[data-view="me"]').click();
    const legacyText=JSON.stringify({records:mixed.map(row=>row.id===legacyId?legacyWithoutId:row)});
    if(isNative){
      await page.evaluate(text=>{window.__nativeHarness.importText=text;},legacyText);
      await page.locator('#restoreFileRow').click();
    }else await page.locator('#fileInput').setInputFiles({name:'legacy-toy-fixture.json',mimeType:'application/json',buffer:Buffer.from(legacyText)});
    await page.waitForFunction(()=>document.getElementById('panel').classList.contains('show'));
    await page.locator('#panelMerge').click();
    assert.deepEqual(await page.evaluate(()=>window.__jz.buildBackup().records.slice().sort((a,b)=>a.id.localeCompare(b.id))),expected,'merging an old-name backup does not duplicate stable IDs');
    await page.locator('button[data-view="list"]').click();
    await page.reload({waitUntil:'networkidle'});
    assert.deepEqual(await page.evaluate(()=>window.__jz.buildBackup().records.slice().sort((a,b)=>a.id.localeCompare(b.id))),expected,'canonical names and identities survive reopen');
    await checkCategoryImage(page,page.locator('#listBox .rec[data-id="old-toy"] .ico'),'reopened legacy ledger',30);
    await test.ctx.close();
  }
  results.push('toy-to-figure compatibility: old expense names and remembered defaults canonicalize to figure, selector/filter/chart/PNG and backups unify both names, old backup merge deduplicates IDs, amounts/dates/timestamps/notes and unknown income names preserved; native fixture keeps old physical row until a real write');
  for(const isNative of [false,true]){
    for(const mode of ['mouse','touch','mouse-fallback']){
      const test=await context(isNative,null,{hasTouch:mode==='touch',noPointer:mode==='mouse-fallback',config:{lastCat:{expense:'水电',income:'工资'}}}), page=test.page;
      const choose=selector=>mode==='touch'?page.locator(selector).tap():page.locator(selector).click();
      if(mode==='mouse-fallback')assert.equal(await page.evaluate(()=>typeof window.PointerEvent),'undefined');
      await openNewEntry(page);
      assert.equal(await page.locator('#cats .cat').count(),22,'new expenses offer exactly 22 active categories');
      assert.equal(await page.locator('#cats .cat[data-cat="水电"],#cats .cat[data-cat="宠物"]').count(),0,'retired categories cannot return through lastCat');
      assert.match(await page.locator('#cats .cat[data-cat="理财"]').innerText(),/📈/);
      await page.locator('#amt').fill('123.45');
      await page.evaluate(()=>{
        window.__amountBlurCount=0;
        document.getElementById('amt').addEventListener('blur',()=>window.__amountBlurCount++);
        document.getElementById('amt').setSelectionRange(2,2);
      });
      await choose('#cats .cat[data-cat="理财"]');
      assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),'理财');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'amt','category selection preserves amount focus: '+mode);
      assert.equal(await page.locator('#amt').inputValue(),'123.45');
      assert.equal(await page.locator('#amt').evaluate(el=>el.selectionStart),2,'selecting a category does not reset the amount cursor');
      await choose('#typeSeg button[data-type="income"]');
      await choose('#typeSeg button[data-type="expense"]');
      assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),'理财','finance exists for both income and expense');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'amt','type selection preserves amount focus: '+mode);
      assert.equal(await page.evaluate(()=>window.__amountBlurCount),0,'mouse/touch selection must not blur and reopen the keyboard: '+mode);
      if(isNative&&mode==='touch')await page.screenshot({path:join(output,version+'-finance-entry.png')});
      await page.locator('#sheetSave').click();
      await openNewEntry(page);await page.locator('#amt').fill('25.00');
      await choose('#typeSeg button[data-type="income"]');
      await choose('#cats .cat[data-cat="理财"]');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'amt');
      await page.locator('#sheetSave').click();
      const finance=await page.evaluate(()=>window.__jz.buildBackup().records.filter(r=>r.cat==='理财'));
      assert.deepEqual(finance.map(r=>[r.type,r.amount]).sort(),[['expense',12345],['income',2500]],'income/expense finance save independently');
      await openNewEntry(page);
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('cat')),true,'Tab can leave amount for categories');
      await page.keyboard.press('Space');
      assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#cats .cat.on')),true,'Space activation keeps keyboard focus on its category');
      await page.keyboard.press('Tab');await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#cats .cat.on')),true,'Enter activation is not forced back to amount');
      await page.locator('#typeSeg button[data-type="income"]').focus();await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(()=>document.activeElement.dataset.type),'income','keyboard type activation keeps its button focus');
      await page.locator('#note').fill('正常备注');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'note');
      await choose('#cats .cat[data-cat="奖金"]');
      assert.notEqual(await page.evaluate(()=>document.activeElement.id),'amt','category choice from note does not steal focus back to amount');
      await page.locator('#date').focus();
      assert.equal(await page.evaluate(()=>document.activeElement.id),'date','date remains normally focusable');
      await page.locator('#sheetCancel').click();
      await page.locator('#fab').click();await page.locator('#note').focus();
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(()=>document.activeElement.id),'note','delayed initial autofocus must not override a quickly chosen field');
      await test.ctx.close();
    }
  }
  results.push('finance and entry focus: Web/native mouse, real touchscreen.tap and no-PointerEvent mousedown fallback; 22 new categories, finance income/expense saves, zero amount blur/cursor reset on category/type selection, keyboard Tab/Space/Enter, note/date and guarded delayed focus; real Android IME still needs phone verification');
  for(const isNative of [false,true]){
    for(const retired of ['水电','宠物']){
      const historic=[{id:'old-water',type:'expense',amount:1100,cat:'水电',note:'旧水电',date:month+'-01',ts:1},{id:'old-pet',type:'expense',amount:2200,cat:'宠物',note:'旧宠物',date:month+'-02',ts:2}];
      const test=await context(isNative,null,{rows:historic,config:{lastCat:{expense:retired,income:'工资'}}}), page=test.page;
      await openNewEntry(page);
      assert.equal(await page.locator('#cats .cat[data-cat="水电"],#cats .cat[data-cat="宠物"]').count(),0,'remembered retired category is not a new-entry option');
      await page.locator('#sheetCancel').click();
      await page.locator('#categoryFilter').click();
      const choices=await page.locator('#panelBody [data-choice]').evaluateAll(nodes=>nodes.map(n=>n.dataset.choice));
      assert.deepEqual(choices.slice().sort(),[...new Set(['',...nativeCategories('EXPENSE'),...nativeCategories('INCOME'),'水电','宠物'])].sort());
      if(isNative)await page.screenshot({path:join(output,version+'-category-picker.png'),animations:'disabled'});
      await page.locator('[data-choice="会员"]').click();
      assert.equal(await page.locator('#listCount').innerText(),'0 笔记录');
      await page.locator('#allMonths').check();
      assert.equal(await page.locator('#categoryFilter').innerText(),'会员');
      await page.locator('#allMonths').uncheck();
      await pickCategory(page,retired);
      assert.equal(await page.locator('#listBox .rec').count(),1,'historical retired category remains filterable');
      const oldId=await page.locator('#listBox .rec').getAttribute('data-id');
      await page.locator('#listBox .rec').click();
      assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),retired,'editing preserves retired category');
      await page.locator('#typeSeg button[data-type="expense"]').click();
      assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),retired,'clicking current expense type cannot silently recategorize a retired entry');
      await page.locator('#typeSeg button[data-type="expense"]').focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('#cats .cat.on').getAttribute('data-cat'),retired,'keyboard activation of unchanged type preserves retired category');
      await page.locator('#amt').fill('99.00');await page.locator('#sheetSave').click();
      let backup=await page.evaluate(()=>window.__jz.buildBackup());
      assert.equal(backup.records.find(r=>r.id===oldId).cat,retired);
      assert.equal(backup.records.find(r=>r.id===oldId).amount,9900);
      assert.deepEqual(backup.records.map(r=>[r.id,r.cat]).sort(),historic.map(r=>[r.id,r.cat]).sort(),'editing legacy categories never changes identities or silently recategorizes records');
      await page.reload({waitUntil:'networkidle'});
      backup=await page.evaluate(()=>window.__jz.buildBackup());
      assert.equal(backup.records.find(r=>r.id===oldId).amount,9900,'edited retired record survives reopen and backup');
      await openNewEntry(page);
      assert.equal(await page.locator('#cats .cat[data-cat="水电"],#cats .cat[data-cat="宠物"]').count(),0,'editing retired record cannot reintroduce it into next new entry');
      await test.ctx.close();
    }
  }
  results.push('retired water/pet categories: remembered defaults cannot return to new entries; old IDs/categories stay editable/filterable and survive reload/JSON backup on Web and native adapter');
  const phoneLayouts = [];
  async function checkPhone(page, name, compact = true) {
    const metrics = await page.evaluate(() => {
      const box = selector => { const r=document.querySelector(selector).getBoundingClientRect();return {top:r.top,height:r.height,left:r.left,right:r.right}; };
      const selectors=['#sumExp','#sumInc','#sumBal','#sumCnt','#budgetValue','#budgetCaption','#budgetUsage','#budgetDaily','#categoryFilter','.check-label'];
      return {width:innerWidth,header:box('.topbar'),summary:box('.summary'),budget:box('.budget-card'),overview:box('.overview'),details:box('.list-heading'),
        record:document.querySelector('.rec')?box('.rec'):null,
        filters:['.filter-seg','#categoryFilter','.check-label'].map(box),
        amounts:selectors.map(selector=>{const el=document.querySelector(selector);return {selector,...box(selector),fits:el.scrollWidth<=el.clientWidth+1};})};
    });
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow: '+name);
    assert.ok(metrics.header.height<=54,'single-row header: '+name);
    assert.ok(Math.max(...metrics.filters.map(x=>x.top))-Math.min(...metrics.filters.map(x=>x.top))<=1,'all filters must share one row: '+name);
    for(const cell of metrics.amounts) {
      assert.ok(cell.fits,cell.selector+' must wrap rather than clip: '+name);
      assert.ok(cell.left>=0 && cell.right<=metrics.width+1,cell.selector+' stays onscreen: '+name);
    }
    if(compact) {
      assert.ok(metrics.overview.height<=244,'compact cards: '+name);
      assert.ok(metrics.details.top<=365,'details remain near the top: '+name);
    }
    if(metrics.record)assert.ok(metrics.record.height>=52 && metrics.record.height<=60,'record rows remain compact and tappable: '+name);
    return metrics;
  }
  for(const width of [320,344,360,375,380,381,390,412,430,480,600,639]) {
    const test=await context(true), page=test.page;
    await page.setViewportSize({width,height:width<=380?740:844});
    phoneLayouts.push(await checkPhone(page,width+'px'));
    if([360,390].includes(width))await page.screenshot({path:join(output,version+'-'+width+'px.png')});
    await page.locator('#toggleSearch').click();
    const popup=await page.locator('#searchPopover').boundingBox();
    assert.ok(popup.x>=0 && popup.x+popup.width<=width,'search popup remains inside phone screen');
    assert.equal(await page.locator('#searchInput').evaluate(el=>el===document.activeElement),true);
    if(width===360)await page.screenshot({path:join(output,version+'-search.png')});
    await page.locator('#searchInput').fill('x'.repeat(80));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'long query stays onscreen');
    await page.locator('#clearSearch').click();await page.locator('#closeSearch').click();
    assert.equal(await page.locator('.rec .mid .c').first().evaluate(el=>getComputedStyle(el).fontSize),'14px');
    assert.equal(await page.locator('.rec .mid .n').first().evaluate(el=>getComputedStyle(el).fontSize),'11.5px');
    assert.equal(await page.locator('.rec .amt').first().evaluate(el=>getComputedStyle(el).fontSize),'15px');
    await page.locator('#allMonths').check();await page.locator('#allMonths').uncheck();
    await pickCategory(page,'饮品');assert.equal(await page.locator('#listCount').innerText(),'1 笔记录');
    await pickCategory(page,'');
    await page.locator('#editBudget').click();
    assert.equal(await page.locator('#budgetInput').isVisible(),true,'budget editor visible at '+width);
    assert.ok((await page.locator('#budgetForm').boundingBox()).width>(await page.locator('.budget-card').boundingBox()).width-40,'budget editor spans the entire card');
    await page.locator('#cancelBudget').click();
    await page.addStyleTag({content:':root{--safe-t:28px;--safe-b:24px}'});
    assert.equal(await page.locator('.topbar').evaluate(el=>getComputedStyle(el).paddingTop),'6px','native host must not add CSS safe-area padding a second time');
    assert.equal(await page.locator('.tabbar').evaluate(el=>getComputedStyle(el).paddingBottom),'9px','native navigation safe area must not be duplicated');
    await page.locator('[data-view="stats"]').click();
    assert.ok((await page.locator('.stat-hero').boundingBox()).height<=215,'compact statistics at '+width);
    assert.ok(await page.locator('#v-stats').evaluate(el=>el.scrollWidth<=el.clientWidth),'statistics fit at '+width);
    await page.locator('[data-view="list"]').click();await page.locator('#fab').click();
    assert.equal(await page.locator('#sheetSave').isVisible(),true,'entry save visible at '+width);
    await test.ctx.close();
  }
  results.push({phoneLayouts});
  const short=await context(true,null,{viewport:{width:360,height:480}});
  await short.page.locator('#toggleSearch').click();
  assert.equal(await short.page.locator('#searchInput').evaluate(el=>{
    const r=el.getBoundingClientRect();return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el;
  }),true,'search input remains reachable in a short viewport');
  await short.ctx.close();
  for(const width of [320,360,390]) {
    for(const scenario of ['empty','overspent','large']) {
      const exampleRows=scenario==='empty'?[]:scenario==='overspent'?[{...rows[0],amount:800000}]:[{...rows[0],amount:99999999999},{...rows[2],amount:99999999999}];
      const test=await context(true,null,{viewport:{width,height:740},rows:exampleRows,config:{budgets:scenario==='empty'?{}:{[month]:600000}}});
      await checkPhone(test.page,width+'px / '+scenario,scenario!=='large');
      if(scenario==='overspent')assert.match(await test.page.locator('#budgetCaption').innerText(),/已超出预算/);
      if(scenario==='large')assert.equal(await test.page.locator('#sumExp').innerText(),'¥999,999,999.99');
      if(width===360&&scenario==='empty')await test.page.screenshot({path:join(output,version+'-empty.png')});
      await test.ctx.close();
    }
  }
  for(const [width,scale] of [[360,3.375],[390,2.75]]) {
    const test=await context(true,null,{viewport:{width,height:740},deviceScaleFactor:scale});
    await test.page.addStyleTag({content:'.summary .big,.summary .split b,.budget-value,.brandmark strong{font-weight:700}'});
    await checkPhone(test.page,width+'px / density '+scale+' / bold');
    await test.ctx.close();
  }
  for(const width of [640,768,960,1440]) {
    const test=await context(false,null,{viewport:{width,height:1000}});
    assert.equal(await test.page.locator('.overview').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2,'desktop keeps two cards at '+width);
    assert.ok((await test.page.locator('.summary').boundingBox()).height>=225,'desktop summary is not forced into phone layout');
    if(width===1440)await test.page.screenshot({path:join(output,version+'-desktop.png')});
    await test.ctx.close();
  }
  const safeWeb=await context(false);
  await safeWeb.page.addStyleTag({content:':root{--safe-t:28px;--safe-b:24px}'});
  assert.equal(await safeWeb.page.locator('.topbar').evaluate(el=>getComputedStyle(el).paddingTop),'34px','PWA must retain its own safe area');
  await safeWeb.ctx.close();
  results.push('320–639px: compact cards and single-row filters; zero/unset, overspent, large amounts, bold and two density factors; 640/768/960/1440px desktop preserved');
  results.push('Android CSS avoids duplicate safe areas while PWA retains them');
  const bio=await context(true), bp=bio.page;
  await bp.locator('[data-view="me"]').click();
  assert.equal(await bp.locator('#pinSwitch').getAttribute('aria-label'),'指纹解锁');
  assert.equal(await bp.locator('#changePinRow').isVisible(),false);
  assert.equal(await bp.locator('#biometricSettingsRow').count(),0,'fingerprint settings row is removed, not just hidden');
  assert.equal(await bp.evaluate(()=>typeof window.MoneyBookPlatform.biometricSettings),'undefined','no settings navigation API');
  await bp.screenshot({path:join(output,version+'-biometric-settings.png')});
  await bp.evaluate(()=>window.__nativeHarness.cancelNext=true);await bp.locator('#pinSwitch').click();
  await bp.waitForFunction(()=>!document.getElementById('pinSwitch').disabled);
  assert.equal(await bp.locator('#pinSwitch').getAttribute('aria-checked'),'false','cancel does not enable protection');
  await bp.evaluate(()=>{
    window.__nativeHarness.biometric.available=false;
    window.__nativeHarness.biometric.description='未检测到可用指纹';
    window.MoneyBookPlatform.resume(false);
  });await bp.locator('#pinSwitch').click();
  await bp.waitForFunction(()=>!document.getElementById('pinSwitch').disabled);
  assert.equal(await bp.locator('#pinSwitch').getAttribute('aria-checked'),'false','unenrolled device cannot enable fingerprint');
  assert.match(await bp.locator('#toast').textContent(),/^未检测到可用指纹/,'unavailable fingerprint only shows a concise notice');
  assert.equal(await bp.locator('#lockSettingHint').textContent(),'未检测到可用指纹');
  assert.doesNotMatch(await bp.locator('#v-me').textContent(),/系统指纹设置|请先录入|请在系统设置/);
  await bp.screenshot({path:join(output,version+'-fingerprint-unavailable.png')});
  assert.equal(await bp.evaluate(()=>new Promise(resolve=>{
    window.__moneybookResolve=(id,result)=>resolve(result.ok);
    window.MoneyBookNative.request('removed-settings-check','biometricSettings','{}');
  })),false,'removed bridge request is rejected');
  await bp.reload({waitUntil:'networkidle'});await bp.locator('button[data-view="me"]').click();
  await bp.evaluate(()=>{
    window.__nativeHarness.biometric.available=true;
    window.__nativeHarness.biometric.description='使用系统指纹验证；可用手机锁屏密码备用';
  });await bp.locator('#pinSwitch').click();
  await bp.waitForFunction(()=>document.getElementById('pinSwitch').getAttribute('aria-checked')==='true');
  await bp.evaluate(()=>window.__nativeHarness.failAuth=true);await bp.locator('#pinSwitch').click();
  await bp.waitForFunction(()=>!document.getElementById('pinSwitch').disabled);
  assert.equal(await bp.locator('#pinSwitch').getAttribute('aria-checked'),'true','failed disable preserves protection');
  await bp.evaluate(()=>window.__nativeHarness.failAuth=false);await bp.locator('#pinSwitch').click();
  await bp.waitForFunction(()=>document.getElementById('pinSwitch').getAttribute('aria-checked')==='false');
  assert.equal(await bp.evaluate(()=>window.__nativeHarness.records.length),3);
  await bio.ctx.close();
  const legacy=await context(true,{value:'legacy-app-pin'},{config:{lockDelay:0}}), lp=legacy.page;
  assert.equal(await lp.locator('#lock').isVisible(),false,'APK never shows the application PIN keyboard');
  assert.equal(await lp.locator('#pad button').count(),0);
  assert.equal(await lp.evaluate(()=>document.getElementById('app').inert),true,'ledger remains inert while native gate is locked');
  assert.equal(await lp.evaluate(()=>window.__completeNativeBiometric(false)),false);
  assert.equal(await lp.evaluate(()=>window.__nativeHarness.biometric.migrating),true,'failed auth cannot migrate old PIN');
  assert.equal(await lp.evaluate(()=>JSON.parse(window.MoneyBookNative.call('pinDisable','{}')).ok),false,'obsolete PIN bridge is not available');
  assert.equal(await lp.evaluate(()=>JSON.parse(window.MoneyBookNative.call('set',JSON.stringify({key:'jz.records.v1',value:'[]',expected:JSON.stringify(window.__nativeHarness.records)}))).ok),false,'locked writes remain denied by native boundary');
  await lp.evaluate(()=>window.__completeNativeBiometric(true));
  assert.equal(await lp.evaluate(()=>document.getElementById('app').inert),false);
  assert.equal(await lp.evaluate(()=>window.__nativeHarness.pin),null);
  assert.equal(await lp.evaluate(()=>window.__nativeHarness.biometric.migrating),false);
  assert.equal(await lp.evaluate(()=>window.__nativeHarness.records.length),3);
  await lp.evaluate(()=>{hiddenAt=Date.now()-1000;document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal(await lp.evaluate(()=>window.__nativeHarness.locked),false,'browser visibility cannot immediately relock a fresh native authentication');
  await lp.reload({waitUntil:'networkidle'});
  assert.equal(await lp.evaluate(()=>document.getElementById('app').inert),true,'reopen requires a fresh native verification');
  await lp.evaluate(()=>window.__completeNativeBiometric(true));
  await lp.evaluate(()=>window.MoneyBookPlatform.resume(true));
  assert.equal(await lp.evaluate(()=>window.__nativeHarness.locked),true,'background relock keeps native operations protected');
  results.push('native biometric adapter: no fingerprint settings row, native button or enrollment route; unavailable only shows a notice; cancel/enable/failed disable/disable, legacy PIN migration without data loss, locked writes, reopen and background relock; OS prompt itself still needs a real device');
  await legacy.ctx.close();assert.deepEqual(errors,[]);
  writeFileSync(join(output,'results.json'),JSON.stringify({version,results,errors},null,2));
  const summary=results.map(result=>result.phoneLayouts?{phoneLayouts:result.phoneLayouts.map(({width,overview,details})=>({width,cardsHeight:overview.height,detailsTop:details.top}))}:result);
  console.log(JSON.stringify({version,results:summary,errors},null,2));
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
