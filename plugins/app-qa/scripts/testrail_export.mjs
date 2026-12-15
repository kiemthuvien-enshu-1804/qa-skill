#!/usr/bin/env node
// Xuất Test Run TestRail → PDF (1 file / run): tổng quan, danh sách test, chi tiết từng test
// (Pre-Condition / Steps / Expected) + toàn bộ lịch sử kết quả, ảnh đính kèm nhúng ngay dưới kết quả.
// Chỉ ĐỌC TestRail. Chạy tại thư mục QA (cần playwright: npm install && npm run setup).
//
//   node testrail_export.mjs [--run 177,136] [--open] [--out exports/testrail_<YYYYMMDD>] [--no-images] [--max-width 1400] [--preview]
//
//   --run        chỉ các run này (mặc định: mọi run của project qa-config testrail.projectId)
//   --open       chỉ run chưa đóng
//   --no-images  không tải/nhúng ảnh (chỉ ghi số file đính kèm)
//   --max-width  thu ảnh về tối đa N px chiều ngang, nén JPEG (mặc định 1400) để PDF nhẹ
//   --preview    lưu thêm <out>/_preview/R<id>_p1.png (trang tổng quan) + _img.png (khối test có ảnh đầu tiên) để mở xem kiểm tra
//   --cache      thư mục cache ảnh đã tải (mặc định <tmp>/app-qa-testrail-att), chạy lại không tải lại
//
// Cuối mỗi run in: số test, số kết quả, att=<tổng> (img/khác/lỗi), pages, embedded=<số ảnh trong HTML>.
// Exit 3 nếu có ảnh tải lỗi hoặc số ảnh nhúng ≠ số ảnh tải được.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, list, loadConfig, env, cfgVal, die, launch, today } from './lib.mjs';

const args = parseArgs();
const cfg = loadConfig();
const tr = cfg.testrail || {};
const BASE = (env(tr.urlEnv || 'TESTRAIL_URL') || tr.url || '').replace(/\/$/, '');
const USER = env(tr.userEnv || 'TESTRAIL_USER');
const KEY = env(tr.keyEnv || 'TESTRAIL_KEY');
const PID = Number(args.project || cfgVal(tr.projectId) || env(tr.projectIdEnv || 'TESTRAIL_PROJECT_ID'));
if (!BASE || !USER || !KEY) die('Thiếu TESTRAIL_URL / TESTRAIL_USER / TESTRAIL_KEY (~/.app-qa/.env hoặc .env.local)');
if (!PID) die('Thiếu testrail.projectId trong qa-config.json');
const OUT = typeof args.out === 'string' ? args.out : path.join('exports', `testrail_${today().replace(/-/g, '')}`);
const CACHE = typeof args.cache === 'string' ? args.cache : path.join(os.tmpdir(), 'app-qa-testrail-att');
const MAXW = Number(args['max-width']) || 1400;
const IMAGES = !args['no-images'];
const TZ = cfg.timezone || 'Asia/Tokyo';
const LOCALE = cfg.locale || 'ja-JP';
fs.mkdirSync(OUT, { recursive: true });
if (IMAGES) fs.mkdirSync(CACHE, { recursive: true });
if (args.preview) fs.mkdirSync(path.join(OUT, '_preview'), { recursive: true });

const auth = 'Basic ' + Buffer.from(`${USER}:${KEY}`).toString('base64');
async function api(ep) {
  const r = await fetch(`${BASE}/index.php?/api/v2/${ep}`, { headers: { Authorization: auth }, signal: AbortSignal.timeout(60000) });
  const t = await r.text();
  if (!r.ok) throw new Error(`TestRail GET ${ep} → ${r.status}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : {};
}
async function getAll(ep, key) {
  const out = [];
  for (let off = 0; ; ) {
    const r = await api(`${ep}&limit=250&offset=${off}`);
    const items = Array.isArray(r) ? r : r[key] || [];
    out.push(...items);
    if (Array.isArray(r) || !r._links?.next || !items.length) break;
    off += items.length;
  }
  return out;
}
async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}
async function download(id) {
  const fp = path.join(CACHE, `${new URL(BASE).host}_${id}.bin`);
  if (fs.existsSync(fp) && fs.statSync(fp).size > 0) return fp;
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(`${BASE}/index.php?/api/v2/get_attachment/${id}`, { headers: { Authorization: auth }, signal: AbortSignal.timeout(120000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      fs.writeFileSync(fp, Buffer.from(await r.arrayBuffer()));
      return fp;
    } catch (e) { if (k === 2) console.error(`  ! attachment ${id}: ${e.message}`); }
  }
  return null;
}
const mimeOf = (b) =>
  b[0] === 0x89 && b[1] === 0x50 ? 'image/png'
  : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
  : b.subarray(0, 3).toString() === 'GIF' ? 'image/gif'
  : b.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const txt = (s) => esc(String(s ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, '[ảnh đính kèm]')).trim();
const dt = (u) => (u ? new Date(u * 1000).toLocaleString(LOCALE, { timeZone: TZ }) : '');

const statuses = await api('get_statuses');
const ST = Object.fromEntries(statuses.map((s) => [s.id, s]));
const color = (id) => (ST[id] ? '#' + Number(ST[id].color_dark).toString(16).padStart(6, '0') : '#999');
const stTag = (id) => `<span class="st" style="background:${color(id)}">${esc(ST[id]?.label || '?')}</span>`;
const users = {};
async function userName(id) {
  if (!id) return '';
  if (!(id in users)) users[id] = await api(`get_user/${id}`).then((u) => u.name).catch(() => `User ${id}`);
  return users[id];
}
const project = await api(`get_project/${PID}`);
let runs = await getAll(`get_runs/${PID}${args.open ? '&is_completed=0' : ''}`, 'runs');
const only = list(args.run).map((x) => x.replace(/^R/i, ''));
if (only.length) {
  const miss = only.filter((id) => !runs.some((r) => String(r.id) === id));
  for (const id of miss) runs.push(await api(`get_run/${id}`)); // run thuộc plan hoặc đã đóng
  runs = runs.filter((r) => only.includes(String(r.id)));
}
if (!runs.length) die('Không có run nào để xuất');

// Segoe UI/Arial trước để dấu tiếng Việt không bị tách; font Nhật làm fallback.
const CSS = `
*{box-sizing:border-box} body{font-family:"Segoe UI",Arial,"Hiragino Sans","Yu Gothic UI","Yu Gothic",Meiryo,"Noto Sans CJK JP",sans-serif;font-size:10px;color:#222;margin:0}
h1{font-size:18px;margin:0 0 4px} h2{font-size:13px;border-bottom:2px solid #333;padding-bottom:3px;margin:18px 0 8px}
.meta{color:#555;margin-bottom:10px} .meta span{margin-right:16px}
.bar{display:flex;height:14px;border-radius:3px;overflow:hidden;margin:6px 0}
.legend span{display:inline-block;margin-right:14px} .dot{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;vertical-align:-1px}
table{border-collapse:collapse;width:100%} th,td{border:1px solid #ccc;padding:3px 5px;vertical-align:top;text-align:left}
th{background:#eee} tr{page-break-inside:avoid}
.st{color:#fff;border-radius:3px;padding:1px 6px;white-space:nowrap;font-weight:600}
.tc{border:1px solid #ccc;border-radius:4px;margin:0 0 10px}
.tc .hd{background:#f3f3f3;padding:5px 8px;display:flex;justify-content:space-between;gap:8px;font-weight:600;page-break-after:avoid}
.tc .bd{padding:6px 8px} .lbl{font-weight:600;color:#444;margin-top:5px} pre{white-space:pre-wrap;word-break:break-word;margin:2px 0;font-family:inherit}
.res{border-left:3px solid #ccc;padding:2px 8px;margin:4px 0} .muted{color:#777}
.att{margin:6px 0;page-break-inside:avoid} .att img{display:block;max-width:100%;max-height:245mm;border:1px solid #bbb}
.att figcaption{color:#666;font-size:9px;margin-top:2px}`;

let problems = 0;

const browser = await launch('chromium');
try {
  for (const run of runs) {
    const tests = await getAll(`get_tests/${run.id}`, 'tests');
    const results = await getAll(`get_results_for_run/${run.id}`, 'results');
    const byTest = {};
    for (const r of results) (byTest[r.test_id] ||= []).push(r);
    for (const k in byTest) byTest[k].sort((a, b) => b.created_on - a.created_on);
    for (const r of results) await userName(r.created_by);

    // attachment_ids có thể lặp; ảnh chèn trong comment dạng attachments/get/<id> cũng tính
    for (const r of results)
      r.att = [...new Set([...(r.attachment_ids || []), ...[...String(r.comment || '').matchAll(/attachments\/get\/([\w-]+)/g)].map((m) => (/^\d+$/.test(m[1]) ? +m[1] : m[1]))])];
    const allAtt = [...new Set(results.flatMap((r) => r.att))];
    const meta = {}, file = {};
    const st = { img: 0, other: 0, missing: 0 };
    if (IMAGES && allAtt.length) {
      await pool([...new Set(results.filter((r) => r.att.length).map((r) => r.test_id))], 6, async (tid) => {
        const a = await api(`get_attachments_for_test/${tid}`).catch(() => []);
        for (const x of Array.isArray(a) ? a : a.attachments || []) meta[x.id] = x;
      });
      await pool(allAtt, 6, async (id) => { file[id] = await download(id); });
    }
    const attHtml = (ids) => (IMAGES ? ids.map((id) => {
      const name = esc(meta[id]?.name || `attachment ${id}`);
      if (!file[id]) { st.missing++; return `<div class="att muted">⚠ Không tải được: ${name}</div>`; }
      const b = fs.readFileSync(file[id]); const m = mimeOf(b);
      if (!m) { st.other++; return `<div class="att muted">📎 ${name} (${Math.round(b.length / 1024)} KB, không phải ảnh)</div>`; }
      st.img++; return `<figure class="att"><img src="data:${m};base64,${b.toString('base64')}"><figcaption>${name}</figcaption></figure>`;
    }).join('') : '');

    const counts = {};
    for (const t of tests) counts[t.status_id] = (counts[t.status_id] || 0) + 1;
    const total = tests.length || 1;
    const bar = Object.entries(counts).map(([id, n]) => `<div style="width:${(n / total) * 100}%;background:${color(id)}"></div>`).join('');
    const legend = Object.entries(counts).map(([id, n]) => `<span><i class="dot" style="background:${color(id)}"></i>${esc(ST[id]?.label)}: <b>${n}</b> (${Math.round((n / total) * 100)}%)</span>`).join('');
    const rows = tests.map((t, i) => {
      const last = byTest[t.id]?.[0];
      return `<tr><td>${i + 1}</td><td>T${t.id}</td><td>${esc(t.title)}</td><td>${stTag(t.status_id)}</td><td>${esc(users[last?.created_by] || '')}</td><td>${dt(last?.created_on)}</td><td>${esc(last?.defects || '')}</td></tr>`;
    }).join('');
    const details = tests.map((t) => {
      const f = (label, v) => (v ? `<div class="lbl">${label}</div><pre>${txt(v)}</pre>` : '');
      const steps = t.custom_steps_separated?.length
        ? `<div class="lbl">Steps</div><table><tr><th>#</th><th>Step</th><th>Expected</th></tr>${t.custom_steps_separated.map((s, i) => `<tr><td>${i + 1}</td><td><pre>${txt(s.content)}</pre></td><td><pre>${txt(s.expected)}</pre></td></tr>`).join('')}</table>`
        : f('Steps', t.custom_steps) + f('Expected Result', t.custom_expected);
      const res = (byTest[t.id] || []).filter((r) => r.status_id || r.comment || r.att.length).map((r) =>
        `<div class="res" style="border-color:${color(r.status_id)}">${r.status_id ? stTag(r.status_id) : ''} <span class="muted">${dt(r.created_on)} — ${esc(users[r.created_by] || '')}${r.version ? ' — build ' + esc(r.version) : ''}${r.defects ? ' — defects: ' + esc(r.defects) : ''}${r.att.length ? ` — ${r.att.length} file đính kèm` : ''}</span>${r.comment ? `<pre>${txt(r.comment)}</pre>` : ''}${attHtml(r.att)}</div>`).join('');
      return `<div class="tc" id="T${t.id}"><div class="hd"><span>T${t.id} · ${esc(t.title)}</span>${stTag(t.status_id)}</div><div class="bd">
        ${f('Pre-Condition', t.custom_preconds)}${steps}${res ? `<div class="lbl">Kết quả (mới nhất trước)</div>${res}` : '<div class="muted lbl">Chưa có kết quả</div>'}</div></div>`;
    }).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<h1>R${run.id} — ${esc(run.name)}</h1>
<div class="meta"><span>Project: ${esc(project.name)}</span><span>Trạng thái run: ${run.is_completed ? 'Completed' : 'Open'}</span><span>Tạo: ${dt(run.created_on)}</span><span>Xuất: ${new Date().toLocaleString(LOCALE, { timeZone: TZ })}</span></div>
<div class="meta"><a href="${esc(run.url)}">${esc(run.url)}</a>${run.description ? `<pre>${txt(run.description)}</pre>` : ''}</div>
<h2>Tổng quan — ${tests.length} test</h2><div class="bar">${bar}</div><div class="legend">${legend}</div>
<h2>Danh sách test</h2><table><tr><th>#</th><th>ID</th><th>Tiêu đề</th><th>Trạng thái</th><th>Người test</th><th>Thời gian</th><th>Defects</th></tr>${rows}</table>
<h2 style="page-break-before:always">Chi tiết test</h2>${details}</body></html>`.normalize('NFC');

    const safe = `R${run.id}_${run.name}`.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').slice(0, 120);
    const htmlPath = path.join(OUT, safe + '.html');
    fs.writeFileSync(htmlPath, html);
    const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
    await page.goto(pathToFileURL(path.resolve(htmlPath)).href, { timeout: 300000 });
    // thu nhỏ + nén ảnh (data: URI nên canvas không bị taint)
    const embedded = await page.evaluate(async (maxW) => {
      const imgs = [...document.querySelectorAll('.att img')];
      for (const img of imgs) {
        await img.decode().catch(() => {});
        const w = img.naturalWidth, h = img.naturalHeight; if (!w) continue;
        const k = Math.min(1, maxW / w);
        const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        img.src = c.toDataURL('image/jpeg', 0.82); await img.decode().catch(() => {});
      }
      return imgs.filter((i) => i.naturalWidth > 0).length;
    }, MAXW);
    if (args.preview) {
      const pv = path.join(OUT, '_preview', `R${run.id}`);
      await page.screenshot({ path: `${pv}_p1.png` });
      const has = await page.evaluate(() => { const e = document.querySelector('.att img')?.closest('.tc'); if (e) e.scrollIntoView(); return !!e; });
      if (has) await page.screenshot({ path: `${pv}_img.png` });
    }
    const pdfPath = path.join(OUT, safe + '.pdf');
    await page.pdf({
      path: pdfPath, format: 'A4', printBackground: true, timeout: 0,
      margin: { top: '12mm', bottom: '14mm', left: '10mm', right: '10mm' },
      displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: `<div style="font-size:8px;width:100%;text-align:center;color:#888">R${run.id} — <span class="pageNumber"></span>/<span class="totalPages"></span></div>`,
    });
    await page.close();
    fs.unlinkSync(htmlPath);
    const pages = (fs.readFileSync(pdfPath).toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
    const bad = st.missing > 0 || embedded !== st.img;
    if (bad) problems++;
    console.log(`${bad ? 'CHECK' : 'OK'} R${run.id}\t${tests.length} tests\t${results.length} results\tatt=${allAtt.length} (img ${st.img}, khác ${st.other}, lỗi ${st.missing})\tembedded=${embedded}\tpages=${pages || '?'}\t${(fs.statSync(pdfPath).size / 1e6).toFixed(1)} MB\t${pdfPath}`);
  }
} finally {
  await browser.close();
}
console.log(`# ${runs.length} run → ${OUT}${problems ? ` — ${problems} run cần kiểm tra (ảnh lỗi / số ảnh nhúng lệch)` : ''}`);
if (problems) process.exit(3);
