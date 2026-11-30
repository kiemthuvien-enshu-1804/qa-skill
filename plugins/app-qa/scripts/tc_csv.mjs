#!/usr/bin/env node
// Kiểm / tra cứu / truy vết file TestCase CSV (template "CSV Import Template for Docs - Test Case Text").
//   node tc_csv.mjs check <file.csv> [--template <template.csv>] [--rules R01,R02,...]   → lỗi định dạng + rule chưa có TC
//   node tc_csv.mjs list  <file.csv>                                                    → TC ID / Priority / Tên
//   node tc_csv.mjs trace <file.csv>                                                    → ma trận Rule → TC (từ cột Remarks "Rule: R01, R02")
//   node tc_csv.mjs stats <file.csv>                                                    → số TC theo Priority / Module, số ảnh dự kiến
//   node tc_csv.mjs rtm   <a.csv> [b.csv ...] [--rules R01,R02] [--results <runs/ | results.json>[,...]] [--bugs <bugs.json>]
//                         [--out TESTCASE/RTM.csv]                                       → RTM đầy đủ (Req/Rule ↔ nguồn ↔ màn/API/field/TD ↔ TC ↔ kết quả ↔ bug)
//   node tc_csv.mjs impact <a.csv> [b.csv ...] [--rule R03,R05] [--tc TC-01] [--screen A01] [--api "POST /orders"] [--field email]
//                         [--td TD-02] [--source "3.2"] [--req REQ-01] [--cr CH-012] [--limit 5] [--json out.json]
//                                                                                        → TC bị ảnh hưởng: L1 trực tiếp, L2 liên quan (hồi quy)
//
// Khoá truy vết trong cột Remarks, ngăn bằng "|" (khoá nào không có thì bỏ qua):
//   Rule: R03, AZ03 | Req: REQ-01 | Màn: A01 | API: POST /orders | Field: email, phone | TD: TD-02 | Nguồn: §3.2 | CR: CH-012 | Mockup: ...
// --bugs: file JSON từ `backlog.mjs issues --type Bug --all --json <file>` (TC ID được tìm trong tiêu đề + mô tả bug).
// Exit 1 nếu check có lỗi.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, list, parseCsv, toCsv, die, readJson, writeJson } from './lib.mjs';

const args = parseArgs();
const [cmd, ...files] = args._;
const file = files[0];
if (!file || !fs.existsSync(file)) die('Usage: tc_csv.mjs check|list|trace|stats|rtm|impact <file.csv> [...]');
const raw = fs.readFileSync(file, 'utf8');
const { head, rows } = parseCsv(raw);
const DEFAULT_HEAD = ['Test Case ID', 'Test Case Name', 'Feature ID', 'Feature Name', 'Module', 'Priority', 'Pre-Condition', 'Steps', 'Expected Result', 'Actual Result', 'Status', 'Date Tested', 'Tested By', 'Remarks'];
// Mã rule nằm sau "Rule:" tới dấu "|" — tiền tố tuỳ module (R01, E08, P04, K04…).
const rulesOf = (r) => {
  const m = String(r.Remarks || '').match(/Rule\s*:\s*([^|\n]*)/i);
  return m ? [...new Set([...m[1].matchAll(/\b[A-Z]{1,4}\d{2,3}[a-z]?\b/g)].map((x) => x[0]))] : [];
};
const stepCount = (s) => String(s || '').split(/\r?\n/).filter((l) => /^\s*\d+[.)]/.test(l)).length || (String(s).trim() ? 1 : 0);

// ---- Khoá truy vết trong Remarks ----
const KEY_ALIAS = { rule: 'rule', req: 'req', requirement: 'req', 'màn': 'screen', 'man': 'screen', screen: 'screen', api: 'api', field: 'field', td: 'td', 'nguồn': 'source', nguon: 'source', source: 'source', cr: 'cr', 'tham chiếu': 'ref', ref: 'ref' };
const TRACE_KEYS = ['rule', 'req', 'source', 'screen', 'api', 'field', 'td', 'cr'];
const norm = (s) => String(s).trim().toLowerCase().replace(/\s+/g, ' ');
function traceOf(r) {
  const t = Object.fromEntries(TRACE_KEYS.map((k) => [k, []]));
  for (const seg of String(r.Remarks || '').split(/\||\n/)) {
    const m = seg.match(/^\s*([^:：]{1,20})\s*[:：]\s*(.*)$/);
    if (!m) continue;
    const k = KEY_ALIAS[norm(m[1])];
    if (!k || k === 'ref') continue;
    const vals = k === 'source' ? [m[2].trim()] : m[2].split(/[,;、]/).map((x) => x.trim());
    t[k].push(...vals.filter(Boolean));
  }
  t.rule = rulesOf(r);
  for (const k of TRACE_KEYS) t[k] = [...new Set(t[k])];
  return t;
}
const loadRows = (fs_) => fs_.flatMap((f) => {
  if (!fs.existsSync(f)) die(`Không thấy file: ${f}`);
  return parseCsv(fs.readFileSync(f, 'utf8')).rows.map((r) => ({ ...r, _file: path.basename(f), _t: traceOf(r) }));
});
const byId = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
const prioRank = (p) => ({ P1: 1, P2: 2, P3: 3 }[p] || 9);

if (cmd === 'list') { for (const r of rows) console.log(`${r['Test Case ID']}\t${r.Priority}\t${r['Test Case Name']}`); process.exit(0); }

if (cmd === 'trace') {
  const m = new Map();
  for (const r of rows) for (const rule of rulesOf(r)) m.set(rule, [...(m.get(rule) || []), r['Test Case ID']]);
  const keys = [...m.keys()].sort(byId);
  console.log('| Mã rule | TC cover |\n| --- | --- |');
  for (const k of keys) console.log(`| ${k} | ${m.get(k).join(', ')} |`);
  process.exit(0);
}

if (cmd === 'stats') {
  const by = (k) => rows.reduce((a, r) => ((a[r[k] || '-'] = (a[r[k] || '-'] || 0) + 1), a), {});
  console.log(`Tổng TC: ${rows.length} · Ảnh dự kiến (1 ảnh/TC): ${rows.length}`);
  console.log('Priority:', JSON.stringify(by('Priority')));
  console.log('Module:', JSON.stringify(by('Module')));
  console.log(`Bước trung bình: ${(rows.reduce((a, r) => a + stepCount(r.Steps), 0) / (rows.length || 1)).toFixed(1)}`);
  process.exit(0);
}

// ---- RTM ----
function findResults(p) {
  if (!fs.existsSync(p)) return [];
  if (fs.statSync(p).isFile()) return [p];
  return fs.readdirSync(p, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? findResults(path.join(p, d.name)) : d.name === 'results.json' ? [path.join(p, d.name)] : []));
}
function latestResults(spec) {
  const latest = new Map(); // TC → { status, at, run }
  for (const f of list(spec).flatMap(findResults)) {
    let j; try { j = readJson(f); } catch { continue; }
    const at = j.startedAt || fs.statSync(f).mtime.toISOString();
    for (const r of j.results || []) {
      const prev = latest.get(r.id);
      if (!prev || prev.at <= at) latest.set(r.id, { status: r.status, at, run: path.basename(path.dirname(f)) });
    }
  }
  return latest;
}
const isOpenBug = (b) => !/closed|完了|close|done|resolved?$/i.test(b.status || '');
function bugsByTc(bugFile, ids) {
  const m = new Map();
  if (!bugFile || bugFile === true) return m;
  const bugs = readJson(bugFile);
  for (const b of Array.isArray(bugs) ? bugs : []) {
    const text = `${b.summary || ''}\n${b.description || ''}`;
    for (const id of ids) {
      const re = new RegExp(`(^|[^\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
      if (re.test(text)) m.set(id, [...(m.get(id) || []), b]);
    }
  }
  return m;
}

if (cmd === 'rtm') {
  const all = loadRows(files);
  const res = latestResults(args.results);
  const bugs = bugsByTc(args.bugs, all.map((r) => r['Test Case ID']).filter(Boolean));
  const HEAD = ['Rule', 'Req', 'Nguồn', 'Màn', 'API', 'Field', 'TD', 'CR', 'Test Case ID', 'Test Case Name', 'Module', 'Priority', 'File', 'Kết quả gần nhất', 'Lần chạy', 'Bug', 'Bug mở'];
  const out = [];
  for (const r of all) {
    const t = r._t, id = r['Test Case ID'], lr = res.get(id), bs = bugs.get(id) || [];
    for (const rule of t.rule.length ? t.rule : ['(không rule)']) out.push({
      Rule: rule, Req: t.req.join(', '), 'Nguồn': t.source.join(' / '), 'Màn': t.screen.join(', '), API: t.api.join(', '), Field: t.field.join(', '), TD: t.td.join(', '), CR: t.cr.join(', '),
      'Test Case ID': id, 'Test Case Name': r['Test Case Name'], Module: r.Module, Priority: r.Priority, File: r._file,
      'Kết quả gần nhất': lr?.status || 'Chưa chạy', 'Lần chạy': lr?.run || '', Bug: bs.map((b) => `${b.key} [${b.status}]`).join(', '), 'Bug mở': bs.filter(isOpenBug).map((b) => b.key).join(', '),
    });
  }
  out.sort((a, b) => byId(a.Rule, b.Rule) || byId(a['Test Case ID'], b['Test Case ID']));
  if (args.out && args.out !== true) { fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true }); fs.writeFileSync(args.out, toCsv(HEAD, out)); }

  // Tổng hợp theo rule
  const rules = [...new Set([...list(args.rules), ...out.map((o) => o.Rule)])].sort(byId);
  const st = rules.map((rule) => {
    const tcs = out.filter((o) => o.Rule === rule);
    const s = tcs.map((o) => o['Kết quả gần nhất']);
    const verdict = !tcs.length ? 'CHƯA CÓ TC' : s.some((x) => x === 'FAIL') ? 'FAIL' : s.some((x) => x === 'BLOCKED') ? 'BLOCKED' : s.every((x) => x === 'PASS') ? 'PASS' : s.every((x) => x === 'Chưa chạy') ? 'Chưa chạy' : 'Chạy một phần';
    return { rule, tcs, verdict, open: [...new Set(tcs.flatMap((o) => (o['Bug mở'] ? o['Bug mở'].split(', ') : [])))] };
  });
  console.log('| Mã rule | Nguồn | Màn / API | TC cover | Kết quả | Bug mở |\n| --- | --- | --- | --- | --- | --- |');
  for (const x of st) {
    const u = (k) => [...new Set(x.tcs.map((o) => o[k]).filter(Boolean))].join(', ');
    console.log(`| ${x.rule} | ${u('Nguồn')} | ${[u('Màn'), u('API')].filter(Boolean).join(' · ')} | ${x.tcs.map((o) => `${o['Test Case ID']}(${o['Kết quả gần nhất']})`).join(', ') || '-'} | ${x.verdict} | ${x.open.join(', ') || '-'} |`);
  }
  const real = st.filter((x) => x.rule !== '(không rule)');
  const pct = (n) => (real.length ? ((n / real.length) * 100).toFixed(1) : '0.0') + '%';
  console.log(`\nRule: ${real.length} · Có TC: ${real.filter((x) => x.tcs.length).length} (${pct(real.filter((x) => x.tcs.length).length)})`
    + ` · Đã chạy hết: ${pct(real.filter((x) => x.tcs.length && x.tcs.every((o) => o['Kết quả gần nhất'] !== 'Chưa chạy')).length)}`
    + ` · PASS hết: ${pct(real.filter((x) => x.verdict === 'PASS').length)} · Còn bug mở: ${real.filter((x) => x.open.length).length} rule`);
  const miss = real.filter((x) => !x.tcs.length).map((x) => x.rule);
  if (miss.length) console.log(`Rule chưa có TC: ${miss.join(', ')}`);
  const noRule = all.filter((r) => !r._t.rule.length && !/^COMMON/i.test(r['Test Case ID'] || '')).map((r) => r['Test Case ID']);
  if (noRule.length) console.log(`TC không truy vết được (Remarks thiếu "Rule:"): ${noRule.join(', ')}`);
  const noScreen = all.filter((r) => r._t.rule.length && !r._t.screen.length && !r._t.api.length).length;
  if (noScreen) console.log(`${noScreen} TC chưa ghi "Màn:" hoặc "API:" — impact theo màn/API sẽ bỏ sót các TC này`);
  if (args.out && args.out !== true) console.log(`→ ${args.out}`);
  process.exit(0);
}

// ---- Impact ----
if (cmd === 'impact') {
  const all = loadRows(files);
  const f = { rule: list(args.rule), tc: list(args.tc), screen: list(args.screen), api: list(args.api), field: list(args.field), td: list(args.td), source: list(args.source), req: list(args.req), cr: list(args.cr) };
  if (!Object.values(f).some((v) => v.length)) die('impact cần ít nhất 1 bộ lọc: --rule --tc --screen --api --field --td --source --req --cr');
  const has = (vals, want) => want.some((w) => vals.some((v) => norm(v) === norm(w)));
  const L1 = new Map(); // id → lý do
  const add = (m, r, why) => { const id = r['Test Case ID']; m.set(id, { r, why: [...new Set([...(m.get(id)?.why || []), why])] }); };
  for (const r of all) {
    const t = r._t;
    if (f.tc.includes(r['Test Case ID'])) add(L1, r, 'TC chỉ định');
    if (has(t.rule, f.rule)) add(L1, r, `Rule ${t.rule.filter((x) => has([x], f.rule)).join(',')}`);
    if (has(t.req, f.req)) add(L1, r, `Req ${f.req.join(',')}`);
    if (has(t.cr, f.cr)) add(L1, r, `CR ${f.cr.join(',')}`);
    if (f.source.some((s) => t.source.some((v) => norm(v).includes(norm(s))))) add(L1, r, `Nguồn ${f.source.join(',')}`);
    // field chỉ tính trực tiếp khi trùng cả màn/API (nếu có lọc màn/API) — tránh kéo cả "email" ở màn khác
    const scopeOk = (!f.screen.length && !f.api.length) || has(t.screen, f.screen) || has(t.api, f.api);
    if (f.field.length && has(t.field, f.field) && scopeOk) add(L1, r, `Field ${t.field.filter((x) => has([x], f.field)).join(',')}`);
    if (!f.field.length && has(t.screen, f.screen)) add(L1, r, `Màn ${f.screen.join(',')}`);
    if (!f.field.length && has(t.api, f.api)) add(L1, r, `API ${f.api.join(',')}`);
    if (has(t.td, f.td)) add(L1, r, `TD ${t.td.filter((x) => has([x], f.td)).join(',')}`);
  }
  // L2: chia sẻ rule / màn / API / TD với TC ở L1 (hồi quy)
  const seed = { rule: new Set(), screen: new Set(), api: new Set(), td: new Set() };
  for (const { r } of L1.values()) for (const k of Object.keys(seed)) r._t[k].forEach((v) => seed[k].add(norm(v)));
  const L2 = new Map();
  for (const r of all) {
    if (L1.has(r['Test Case ID'])) continue;
    const t = r._t, why = [];
    for (const [k, label] of [['rule', 'cùng rule'], ['api', 'cùng API'], ['screen', 'cùng màn'], ['td', 'cùng dữ liệu']]) {
      const hit = t[k].filter((v) => seed[k].has(norm(v)));
      if (hit.length) why.push(`${label} ${hit.join(',')}`);
    }
    if (why.length) L2.set(r['Test Case ID'], { r, why });
  }
  const weight = (x) => (x.why.some((w) => w.startsWith('cùng rule')) ? 0 : x.why.some((w) => w.startsWith('cùng API')) ? 1 : 2);
  const sortL = (m, w = () => 0) => [...m.values()].sort((a, b) => prioRank(a.r.Priority) - prioRank(b.r.Priority) || w(a) - w(b) || byId(a.r['Test Case ID'], b.r['Test Case ID']));
  const l1 = sortL(L1), l2 = sortL(L2, weight);
  const row = (x) => `| ${x.r['Test Case ID']} | ${x.r.Priority} | ${x.r['Test Case Name']} | ${x.r._t.rule.join(', ')} | ${x.why.join('; ')} | ${x.r._file} |`;
  console.log(`## L1 — Ảnh hưởng trực tiếp (${l1.length}): xem lại nội dung TC + bắt buộc chạy lại`);
  console.log('| TC | Pri | Tên | Rule | Lý do | File |\n| --- | --- | --- | --- | --- | --- |');
  l1.forEach((x) => console.log(row(x)));
  console.log(`\n## L2 — Liên quan (${l2.length}): ứng viên hồi quy, ưu tiên P1 → cùng rule → cùng API → cùng màn`);
  console.log('| TC | Pri | Tên | Rule | Liên quan | File |\n| --- | --- | --- | --- | --- | --- |');
  l2.forEach((x) => console.log(row(x)));
  const limit = Number(args.limit) || 0;
  const reg = limit ? l2.slice(0, limit) : l2;
  const byMod = {};
  for (const x of [...l1, ...reg]) (byMod[x.r.Module || x.r._file] ||= []).push(x.r['Test Case ID']);
  console.log(`\n## Đề xuất chạy lại (L1 + ${limit ? `${reg.length}/${l2.length} TC L2 đầu` : 'toàn bộ L2'})`);
  for (const [m, ids] of Object.entries(byMod)) console.log(`${m}: --only ${ids.join(',')}`);
  const untraced = all.filter((r) => !r._t.screen.length && !r._t.api.length && !L1.has(r['Test Case ID'])).length;
  if (untraced && (f.screen.length || f.api.length)) console.log(`\nLưu ý: ${untraced} TC chưa ghi "Màn:/API:" nên không xét được theo màn/API — rà tay hoặc bổ sung Remarks.`);
  if (args.json && args.json !== true) writeJson(args.json, { filters: f, L1: l1.map((x) => ({ id: x.r['Test Case ID'], priority: x.r.Priority, file: x.r._file, why: x.why })), L2: l2.map((x) => ({ id: x.r['Test Case ID'], priority: x.r.Priority, file: x.r._file, why: x.why })), rerun: byMod });
  process.exit(0);
}

if (cmd !== 'check') die('Lệnh: check | list | trace | stats | rtm | impact');
const errs = [], warns = [];
if (!raw.startsWith('﻿')) warns.push('File không có UTF-8 BOM — Excel/TestRail có thể đọc sai tiếng Việt/Nhật');
let tplHead = DEFAULT_HEAD;
if (args.template && fs.existsSync(args.template)) tplHead = parseCsv(fs.readFileSync(args.template, 'utf8')).head;
if (head.join('|') !== tplHead.join('|')) errs.push(`Header khác template:\n  có:   ${head.join(', ')}\n  cần:  ${tplHead.join(', ')}`);
const seen = new Map();
let noScope = 0;
for (const [i, r] of rows.entries()) {
  const id = r['Test Case ID'], at = `dòng ${i + 2} (${id || '?'})`;
  if (!id) errs.push(`${at}: thiếu Test Case ID`);
  else if (seen.has(id)) errs.push(`${at}: trùng ID với dòng ${seen.get(id)}`);
  else seen.set(id, i + 2);
  if (!r['Test Case Name']) errs.push(`${at}: thiếu Test Case Name`);
  if (!/^P[1-3]$/.test(r.Priority || '')) errs.push(`${at}: Priority phải là P1/P2/P3 (đang: "${r.Priority}")`);
  const n = stepCount(r.Steps);
  if (!n) errs.push(`${at}: thiếu Steps`);
  else if (n > 6) errs.push(`${at}: ${n} bước — tối đa 6 bước/case`);
  if (!String(r['Expected Result'] || '').trim()) errs.push(`${at}: thiếu Expected Result`);
  if (/hệ thống xử lý đúng|hoạt động bình thường|hiển thị đúng\s*$/i.test(r['Expected Result'] || '')) warns.push(`${at}: Expected chung chung — ghi cụ thể message / giá trị`);
  if (!rulesOf(r).length && !/^COMMON/i.test(id)) warns.push(`${at}: Remarks chưa ghi "Rule: Rxx" — không truy vết được`);
  else { const t = traceOf(r); if (!t.screen.length && !t.api.length) noScope++; }
  for (const k of ['Actual Result', 'Status', 'Date Tested', 'Tested By']) if (String(r[k] || '').trim()) warns.push(`${at}: cột "${k}" nên để trống khi thiết kế (kết quả ghi ở TestRail)`);
}
if (noScope) warns.push(`${noScope} TC chưa ghi "Màn:" hoặc "API:" trong Remarks — phân tích ảnh hưởng (impact) theo màn/API sẽ bỏ sót`);
const want = list(args.rules);
if (want.length) {
  const covered = new Set(rows.flatMap(rulesOf));
  const miss = want.filter((r) => !covered.has(r));
  if (miss.length) errs.push(`Rule chưa có TC cover: ${miss.join(', ')} (nếu cố ý → giải thích ở Phần D)`);
}
for (const w of warns) console.log('WARN ' + w);
for (const e of errs) console.log('FAIL ' + e);
console.log(`\n${rows.length} TC · ${errs.length} lỗi · ${warns.length} cảnh báo`);
process.exit(errs.length ? 1 : 0);
