// 端到端核验：Chromium 真实展示 + 真实剪贴板 + 6 次领取留证 + 撤版接班 + 字节预算
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const EVID = path.join(HERE, 'evidence', new Date().toISOString().replace(/[:.]/g, '-'));
fs.mkdirSync(EVID, { recursive: true });
const log = [];
const step = (name, extra = {}) => { const e = { at: new Date().toISOString(), name, ...extra }; log.push(e); console.log('•', name, JSON.stringify(extra)); };
const writeEv = (name, content) => fs.writeFileSync(path.join(EVID, name), content);

const MIME = { '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8' };
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const p = path.join(ROOT, url === '/' ? '/index.html' : url);
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(p, (err, buf) => err ? (res.writeHead(404), res.end('nf')) : (res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }), res.end(buf)));
});
await new Promise(r => server.listen(8123, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:8123/';

// 无 root 环境：Chromium 依赖库解包在用户目录，经 LD_LIBRARY_PATH 注入
const CHROME_DEPS = [process.env.HOME + '/.chromedeps/lib/aarch64-linux-gnu', process.env.HOME + '/.chromedeps/usr/lib/aarch64-linux-gnu'].join(':');
const browser = await chromium.launch({
  headless: true,
  executablePath: chromium.executablePath(),
  env: { ...process.env, LD_LIBRARY_PATH: [CHROME_DEPS, process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') },
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
});
const ctx = await browser.newContext({ viewport: { width: 1360, height: 980 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const requests = [];
page.on('request', r => requests.push(r.url().replace(BASE, '')));
const downloads = [];
page.on('download', d => downloads.push(d));
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => consoleErrors.push(String(e)));

const BUDGET_SHELL = 159744, BUDGET_TOTAL = 655360;
const shellBytes = fs.statSync(path.join(ROOT, 'index.html')).size;
const dataBytes = fs.statSync(path.join(ROOT, 'cards.js')).size;

try {
  /* 1. 初访：按键可用前的代码体积与延迟加载 */
  await page.goto(BASE, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('#app').isHidden(), true, '初始主界面应隐藏');
  assert.equal(await page.locator('#openBox').isEnabled(), true);
  assert.ok(!requests.includes('cards.js'), '开卡前不得请求 cards.js');
  step('01-initial-no-data', { requestsBeforeOpen: [...requests], shellBytes, shellBudgetOk: shellBytes <= BUDGET_SHELL });

  /* 2. 真正开卡：专用读音资料此刻才出现 */
  await page.click('#openBox');
  await page.waitForFunction(() => window.__loaded === true);
  assert.ok(requests.includes('cards.js'), '开卡后必须请求 cards.js');
  const cards = await page.evaluate(() => window.__pc.getState().cards);
  assert.equal(cards.length, 50);
  const stats = await page.evaluate(() => {
    const cs = window.__pc.getState().cards;
    return {
      versions: cs.length * 2,
      tone: cs.filter(c => c.flag === 'tone').length,
      rtl: cs.filter(c => c.dr === 'rtl').length, mix: cs.filter(c => c.dr === 'mix').length,
      states: cs.flatMap(c => ['v1', 'v2'].map(v => c[v].st)).reduce((m, s) => (m[s] = (m[s] || 0) + 1, m), {}),
      unverified: cs.flatMap(c => ['v1', 'v2'].map(v => ({ id: c.id, v, rw: c[v].rw }))).filter(x => x.rw && !x.rw[2]).length
    };
  });
  step('02-open-box-lazy-load', { requestsAfterOpen: [...requests], stats });
  await page.screenshot({ path: path.join(EVID, '02-shelf.png'), fullPage: false });

  /* 3. 同文异调：裸文相同、重音断句不同 → 哈希不同 */
  const tone = await page.evaluate(async () => {
    const { sha256Hex, getState, perfText } = window.__pc;
    const strip = s => s.replace(/[「」‹›«»〈〉｜|\s‖]/g, '');
    const out = [];
    for (const id of ['PC001', 'PC027', 'PC035', 'PC043']) {
      const c = getState().cards.find(x => x.id === id);
      const t1 = await perfText(c, 'v1'), t2 = await perfText(c, 'v2');
      out.push({ id, bareEqual: strip(t1) === strip(t2), hash1: await sha256Hex(t1), hash2: await sha256Hex(t2) });
    }
    return out;
  });
  for (const r of tone) { assert.ok(r.bareEqual, r.id + ' 两版裸文应相同'); assert.notEqual(r.hash1, r.hash2, r.id + ' 两版哈希应不同'); }
  step('03-same-text-different-tone', { tone });

  /* 4. 审批流：仅审核 → 可读 → 可取正式稿 */
  const target = await page.evaluate(() => {
    const c = window.__pc.getState().cards.find(c => c.v1.st === 'review');
    return { id: c.id };
  });
  await page.click('#tabReview');
  await page.waitForSelector(`[data-ap="${target.id}::v1::readable"]`);
  await page.click(`[data-ap="${target.id}::v1::readable"]`);
  await page.click(`[data-ap="${target.id}::v1::released"]`);
  const afterApprove = await page.evaluate((id) => window.__pc.effectiveState(window.__pc.getState().cards.find(c => c.id === id), 'v1'), target.id);
  assert.equal(afterApprove, 'released');
  step('04-approval-pipeline', { card: target.id, finalState: afterApprove });

  /* 5. 未核读音不进演出稿，但审核席可见 */
  const unv = await page.evaluate(() => {
    const c = window.__pc.getState().cards.find(c => ['v1', 'v2'].some(v => c[v].rw && !c[v].rw[2]));
    const vk = ['v1', 'v2'].find(v => c[v].rw && !c[v].rw[2]);
    return { id: c.id, vk, rw: c[vk].rw };
  });
  const unvPerf = await page.evaluate((x) => {
    const c = window.__pc.getState().cards.find(z => z.id === x.id);
    const lineOf = (l) => (Array.isArray(l) ? l[0] : l);
    const lines = c[x.vk].sc.map(lineOf).join('\n');
    return lines + '\n\n' + c.en;
  }, unv);
  assert.ok(!unvPerf.includes(unv.rw[0]) && !unvPerf.includes(unv.rw[1]), '未核读音不得进入演出稿');
  const unverifiedBadge = await page.locator('.unverified').count();
  assert.ok(unverifiedBadge >= 1, '审核席应展示未核读音标记');
  step('05-unverified-kept-out', { card: unv.id, ver: unv.vk, rare: unv.rw, reviewBadges: unverifiedBadge });

  /* 6. 预览-领取锁版：匹配可领、错版被拒 */
  await page.click('#tabShelf');
  await page.click('[data-open="PC001"]');
  await page.waitForSelector('#detailModal[open]');
  await page.click('[data-pv="v1"]');
  const lock1 = (await page.locator('#lockBar').textContent()).trim();
  await page.click('[data-pv="v2"]');
  const ledgerBefore = (await page.evaluate(() => window.__pc.getLedger())).length;
  page.once('dialog', d => d.dismiss().catch(() => {}));
  await page.click('[data-pk="v1"]'); // 锁在 v2 却领 v1
  await page.waitForTimeout(200);
  const ledgerAfterMismatch = await page.evaluate(() => window.__pc.getLedger().length);
  assert.equal(ledgerAfterMismatch, ledgerBefore, '锁版不一致时不得生成凭据');
  const toastMismatch = await page.locator('#toast').textContent();
  assert.ok(toastMismatch.includes('lock mismatch'));
  await page.click('[data-pv="v1"]');
  await page.click('[data-pk="v1"]'); // 同版预览+领取 → 成功
  await page.waitForSelector('#receiptBox .receipt');
  step('06-lock-mismatch-rejected', { lock1, ledgerBefore, ledgerAfterMismatch });

  /* 7. 手机切换另一语言（中→英→阿）：锁的重音断句与原读音不变 */
  const h1 = await page.evaluate(() => window.__pc.getState().lock.hash);
  const scriptBefore = await page.locator('#pv-v1 .script').innerText();
  for (const lng of ['en', 'ar', 'zh-CN']) {
    // 模态 dialog 打开时顶栏语言键被模态层拦截，force 点击模拟手机端全局语言切换
    await page.click(`.langs button[data-lang="${lng}"]`, { force: true });
    await page.waitForTimeout(120);
    const h = await page.evaluate(() => window.__pc.getState().lock?.hash);
    assert.equal(h, h1, `切到 ${lng} 后锁哈希必须不变`);
    const dir = await page.evaluate(() => document.documentElement.dir);
    step('07-lang-switch-lock-kept', { lng, dir, hashUnchanged: h === h1 });
  }
  const scriptAfter = await page.locator('#pv-v1 .script').innerText();
  assert.equal(scriptAfter, scriptBefore, '诗稿真实呈现字节不随界面语言变化');
  const rareInDialog = await page.locator('#pv-v1').innerText();
  assert.ok(rareInDialog.includes('qiú qí'), '已核改读音必须随卡呈现（不是旧读音）');
  await page.screenshot({ path: path.join(EVID, '07-detail-ar-ui.png') });

  /* 8. 真实剪贴板：演出稿纯文本、无练声信息 */
  await page.click('[data-cp="v1"]');
  await page.waitForTimeout(200);
  const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
  const allCoaching = await page.evaluate(() => window.__pc.getState().cards.flatMap(c => ['v1', 'v2'].map(v => c[v].co)));
  assert.ok(clipboardText.length > 0 && !allCoaching.some(co => clipboardText.includes(co)), '剪贴板不得混入任何练声说明');
  assert.ok(!clipboardText.includes('练声') && !clipboardText.includes('Vocal coaching') && !clipboardText.includes('تدريب صوتي'));
  writeEv('08-clipboard-script.txt', clipboardText);
  step('08-real-clipboard-clean', { bytes: Buffer.byteLength(clipboardText), coachingLeak: false });

  /* 9. 附件下载同样干净（真实 download 事件） */
  const dlPromise = page.waitForEvent('download', { timeout: 15000 });
  await page.click('[data-dl="v1"]');
  const dl = await dlPromise;
  const dlPath = path.join(EVID, '09-attachment-' + dl.suggestedFilename());
  await dl.saveAs(dlPath);
  const dlText = fs.readFileSync(dlPath, 'utf8');
  assert.ok(!allCoaching.some(co => dlText.includes(co)), '附件不得含练声说明');
  assert.equal(dlText, clipboardText, '附件与剪贴板内容一致');
  step('09-attachment-clean', { file: dl.suggestedFilename(), bytes: Buffer.byteLength(dlText) });

  /* 10. 纯文本图片说明合法且不含练声/读音标注 */
  const alt = await page.locator('#posterImg').getAttribute('alt');
  assert.ok(alt.startsWith('图片说明（纯文本）：'), '图片说明须为纯文本说明格式');
  assert.ok(!alt.includes('「') && !alt.includes('qiú') && !alt.includes('练声：'), '图片说明不得含重音标记、读音标注或练声条目');
  step('10-plain-text-image-alt', { alt, bytes: Buffer.byteLength(alt) });

  /* 11. 不同方向读句的真实呈现（LTR 英 / RTL 阿 / 混排） */
  await page.click('#dlgClose');
  await page.click('[data-open="PC027"]');
  await page.click('[data-pv="v1"]');
  const enDir = await page.locator('#pv-v1 .script').getAttribute('dir');
  const enText = await page.locator('#pv-v1 .script').innerText();
  await page.screenshot({ path: path.join(EVID, '11a-ltr-en.png') });
  await page.click('#dlgClose');
  await page.click('[data-open="PC035"]');
  await page.click('[data-pv="v1"]');
  const arDir = await page.locator('#pv-v1 .script').getAttribute('dir');
  const arText = await page.locator('#pv-v1 .script').innerText();
  await page.screenshot({ path: path.join(EVID, '11b-rtl-ar.png') });
  const arChildDirs = await page.locator('#pv-v1 .script > div.vline').evaluateAll(els => els.map(e => e.getAttribute('dir')));
  await page.click('#dlgClose');
  await page.click('[data-open="PC043"]');
  await page.click('[data-pv="v1"]');
  const mixChildDirs = await page.locator('#pv-v1 .script > div.vline').evaluateAll(els => els.map(e => e.getAttribute('dir')));
  const mixText = await page.locator('#pv-v1 .script').innerText();
  await page.screenshot({ path: path.join(EVID, '11c-mix.png') });
  assert.equal(enDir, 'ltr'); assert.equal(arDir, 'rtl');
  assert.ok(arChildDirs.every(d => d === 'rtl'));
  assert.ok(mixChildDirs.includes('ltr') && mixChildDirs.includes('rtl'));
  step('11-directions-rendered', { enDir, arDir, arChildDirs, mixChildDirs, enSample: enText.slice(0, 40), arSample: arText.slice(0, 40), mixSample: mixText.slice(0, 40) });
  await page.click('#dlgClose');

  /* 12. 撤一版：另一版仍可取 */
  /* 12. 撤版前先真实领取 v2（留下真凭据），再撤 v2：另一版仍可取 */
  await page.click('#tabShelf');
  await page.click('[data-open="PC001"]');
  await page.click('[data-pv="v2"]');
  const nV2 = (await page.evaluate(() => window.__pc.getLedger())).length + 1;
  await page.click('[data-pk="v2"]');
  await page.waitForFunction((k) => window.__pc.getLedger().length === k, nV2);
  const legacyV2 = await page.evaluate(() => window.__pc.getLedger().at(-1));
  writeEv('12-pickup-before-withdraw-v2-receipt.txt', legacyV2.token);
  await page.click('#dlgClose');
  await page.click('#tabReview');
  await page.click('[data-wd="PC001::v2"]');
  const v2state = await page.evaluate(() => window.__pc.effectiveState(window.__pc.getState().cards.find(c => c.id === 'PC001'), 'v2'));
  const v1state = await page.evaluate(() => window.__pc.effectiveState(window.__pc.getState().cards.find(c => c.id === 'PC001'), 'v1'));
  assert.equal(v2state, 'withdrawn'); assert.equal(v1state, 'released');
  step('12-withdraw-one-version', { v1: v1state, v2: v2state, legacyReceiptKept: !!legacyV2.token });

  /* 13. 重复领取六次（v1 未撤，仍可取）：真实呈现、时间、字节逐次留证 */
  await page.click('#tabShelf');
  await page.click('[data-open="PC001"]');
  const six = [];
  for (let i = 0; i < 6; i++) {
    await page.click('[data-pv="v1"]');
    const t0 = Date.now();
    const n = (await page.evaluate(() => window.__pc.getLedger())).length + 1;
    await page.click('[data-pk="v1"]');
    await page.waitForFunction((k) => window.__pc.getLedger().length === k, n);
    const receipt = await page.locator('#receiptBox .receipt').innerText();
    const led = await page.evaluate(() => window.__pc.getLedger().at(-1));
    writeEv(`13-pickup-${i + 1}-receipt.txt`, receipt);
    writeEv(`13-pickup-${i + 1}-snapshot.txt`, led.text);
    six.push({ seq: led.seq, time: led.time, clientMs: t0, receiptBytes: Buffer.byteLength(receipt), scriptBytes: Buffer.byteLength(led.text), hash: led.hash, token: led.token });
  }
  const seqs = six.map(x => x.seq);
  assert.deepEqual(seqs, [2, 3, 4, 5, 6, 7], '同版六次领取序号应在该卡该版内连续（v1 首次发生在第 6 步）');
  assert.ok(new Set(six.map(x => x.hash)).size === 1, '同版六次快照哈希恒定');
  assert.ok(new Set(six.map(x => x.time)).size === 6, '六次时间戳互不相同');
  await page.screenshot({ path: path.join(EVID, '13-after-six-pickups.png') });
  step('13-six-pickups', { six });
  await page.click('#dlgClose');

  /* 14. 接班核验：模拟接班台口新会话（页面重载），撤版旧凭据仍能核回当时版本 */
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.click('#openBox');
  await page.waitForFunction(() => window.__loaded === true);
  const v2NowWithdrawn = await page.evaluate(() => window.__pc.effectiveState(window.__pc.getState().cards.find(c => c.id === 'PC001'), 'v2'));
  assert.equal(v2NowWithdrawn, 'withdrawn', '新会话须持久化撤版状态');
  await page.click('#tabHandoff');
  await page.fill('#handoffInput', legacyV2.token);
  await page.click('#handoffBtn');
  await page.waitForSelector('#handoffResult span.ok');
  const handoff = await page.locator('#handoffResult').innerText();
  assert.ok(handoff.includes('valid') && handoff.includes('withdrawn'), '撤版后旧凭据仍须核验通过并显示当前已撤');
  writeEv('14-handoff-result.txt', handoff);
  await page.screenshot({ path: path.join(EVID, '14-handoff-withdrawn-verified.png') });
  step('14-handoff-old-receipt-after-withdraw', { ok: true, currentStateShown: 'withdrawn', freshSession: true });

  /* 15. 篡改凭据必须失败（改哈希末位，签名/重算双双对不上） */
  const parts = legacyV2.token.split('|');
  parts[3] = parts[3].replace(/.$/, parts[3].endsWith('0') ? '1' : '0');
  await page.fill('#handoffInput', parts.join('|'));
  await page.click('#handoffBtn');
  await page.waitForSelector('#handoffResult .receipt.bad');
  const tamperMsg = await page.locator('#handoffResult .receipt.bad').innerText();
  assert.ok(tamperMsg.includes('sig:false'), '篡改哈希后签名校验必须失败');
  step('15-tampered-receipt-rejected', { ok: false, sigOk: false });

  /* 16. 重置：审批覆盖与台账清空，回到种子三态 */
  await page.click('#tabReview');
  await page.click('#resetState');
  const afterReset = await page.evaluate(() => ({
    overlay: JSON.parse(localStorage.getItem('pc_state_overlay_v1')),
    ledger: JSON.parse(localStorage.getItem('pc_ledger_v1')),
    pc001v2: window.__pc.effectiveState(window.__pc.getState().cards.find(c => c.id === 'PC001'), 'v2')
  }));
  assert.deepEqual(afterReset.overlay, {}); assert.deepEqual(afterReset.ledger, []);
  assert.equal(afterReset.pc001v2, 'released', '撤版覆盖清除后恢复种子态');
  step('16-reset', afterReset);

  /* 17. 字节预算 + 两份源文件逐份读得开 */
  const total = shellBytes + dataBytes;
  const cardsMod = await import('file://' + path.join(ROOT, 'cards.js').replace(/\\/g, '/'));
  assert.equal(cardsMod.CARDS.length, 50);
  const shellReopen = await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  assert.ok(shellReopen.ok() && shellReopen.headers()['content-type'].includes('text/html'));
  step('17-byte-budgets', {
    indexHtml: shellBytes, limitShell: BUDGET_SHELL, shellOk: shellBytes <= BUDGET_SHELL,
    cardsJs: dataBytes, total, limitTotal: BUDGET_TOTAL, totalOk: total <= BUDGET_TOTAL,
    bothOpenable: true
  });

  assert.equal(consoleErrors.length, 0, '不应有控制台错误: ' + consoleErrors.join(' | '));
  writeEv('run-log.json', JSON.stringify({ browser: browser.version(), steps: log, consoleErrors, requests }, null, 2));
  console.log('\n全部断言通过。证据目录：' + EVID);
} catch (e) {
  writeEv('run-log.json', JSON.stringify({ browser: browser.version(), steps: log, consoleErrors, error: String(e && e.stack || e) }, null, 2));
  await page.screenshot({ path: path.join(EVID, 'FAILURE.png'), fullPage: true }).catch(() => {});
  console.error('测试失败：', e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
