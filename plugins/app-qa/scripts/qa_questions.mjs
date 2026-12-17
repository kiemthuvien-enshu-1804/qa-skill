#!/usr/bin/env node
// Sổ câu hỏi QA chung của dự án (rule 09): <docs.testing>/TESTCASE/QA_Questions.csv
//   node qa_questions.mjs init    <QA_Questions.csv>                                  → tạo file trống (header chuẩn, UTF-8 BOM) nếu chưa có
//   node qa_questions.mjs next    <csv> --module M2 [--n 3]                            → mã tiếp theo: Q-M2-08 (…)
//   node qa_questions.mjs check   <csv> [--lang ja|vi|vi+ja]                           → thiếu phần bắt buộc, mã trùng/sai dạng, trạng thái sai, quá hạn
//   node qa_questions.mjs list    <csv> [--status "Đã gửi"] [--module M2] [--priority Cao] [--overdue]
//   node qa_questions.mjs export  <csv> [--status Nháp] [--module M2] [--lang vi+ja] [--out file.md]
//                                                                                     → bảng để gửi specOwner (không có cột nội bộ)
//   node qa_questions.mjs set     <csv> --id Q-M2-03[,Q-M2-04] --status "Đã gửi"|"Đã trả lời"|Đóng|Huỷ
//                                 [--answer "<nguyên văn>"] [--by "<người trả lời>"] [--date YYYY-MM-DD] [--doc "<commit/CH | Chưa>"] [--note "..."]
//   node qa_questions.mjs pending <csv> <a_TestCase.csv> [b.csv ...]                  → TC đang chờ câu hỏi nào; câu đã trả lời mà TC chưa cập nhật
//   node qa_questions.mjs stats   <csv>
// Exit 1 nếu check có lỗi.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, list, parseCsv, toCsv, die, today } from './lib.mjs';

const HEAD = ['Q ID', 'Module', 'Loại', 'Ưu tiên', 'Hạn', 'Trạng thái', 'Tài liệu', 'Vị trí', 'Trích nguyên văn', 'Hiện trạng',
  'Câu hỏi', 'Câu hỏi (JA)', 'Ảnh hưởng', 'Người hỏi', 'Ngày hỏi', 'Trả lời', 'Người trả lời', 'Ngày trả lời', 'Cập nhật tài liệu', 'Nguồn', 'Ghi chú'];
const TYPES = ['AMB', 'MISS', 'CONF', 'MOCK', 'UNTEST', 'TRACE', 'STALE'];
const PRIS = ['Cao', 'TB', 'Thấp'];
const STATUSES = ['Nháp', 'Đã gửi', 'Đã trả lời', 'Đóng', 'Huỷ'];
const OPEN = ['Nháp', 'Đã gửi'];
const ID_RE = /^Q-([A-Z0-9_]+)-(\d{2,})$/i;
const REF_RE = /Q-[A-Z0-9_]+-\d{2,}/gi;
const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFC');
const statusOf = (s) => STATUSES.find((x) => norm(x) === norm(s) || norm(x).replace('huỷ', 'hủy') === norm(s)) || s;

const args = parseArgs();
const [cmd, file, ...more] = args._;
if (!cmd || !file) die('Usage: qa_questions.mjs init|next|check|list|export|set|pending|stats <QA_Questions.csv> [...]');

if (cmd === 'init') {
  if (fs.existsSync(file)) { console.log(`Đã có ${file} — không ghi đè`); process.exit(0); }
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, toCsv(HEAD, []));
  console.log(`→ ${file}`);
  process.exit(0);
}
if (!fs.existsSync(file)) die(`Không thấy ${file} — tạo bằng: qa_questions.mjs init ${file}`);
const { head = HEAD, rows } = parseCsv(fs.readFileSync(file, 'utf8'));
const save = () => fs.writeFileSync(file, toCsv(head, rows));
const lang = args.lang && args.lang !== true ? String(args.lang) : (() => {
  try { return JSON.parse(fs.readFileSync('qa-config.json', 'utf8').replace(/^﻿/, '')).review?.questionLanguage || 'vi'; } catch { return 'vi'; }
})();
const priRank = (p) => { const i = PRIS.indexOf(p); return i < 0 ? 9 : i; };
const overdue = (r) => OPEN.includes(statusOf(r['Trạng thái'])) && /^\d{4}-\d{2}-\d{2}$/.test(r['Hạn'] || '') && r['Hạn'] < today();
const filter = () => {
  const st = list(args.status).map(statusOf), mod = list(args.module).map(norm), pr = list(args.priority);
  return rows.filter((r) => (!st.length || st.includes(statusOf(r['Trạng thái'])))
    && (!mod.length || mod.includes(norm(r.Module)))
    && (!pr.length || pr.includes(r['Ưu tiên']))
    && (!args.overdue || overdue(r)))
    .sort((a, b) => priRank(a['Ưu tiên']) - priRank(b['Ưu tiên']) || String(a['Hạn']).localeCompare(String(b['Hạn'])) || String(a['Q ID']).localeCompare(String(b['Q ID']), 'en', { numeric: true }));
};
const cell = (s) => String(s ?? '').replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|');

if (cmd === 'next') {
  const m = String(args.module || '').trim();
  if (!m || m === 'true') die('next cần --module <M> (vd M2, COM)');
  let max = 0;
  for (const r of rows) { const x = String(r['Q ID']).match(ID_RE); if (x && norm(x[1]) === norm(m)) max = Math.max(max, +x[2]); }
  const n = Math.max(1, Number(args.n) || 1);
  console.log(Array.from({ length: n }, (_, i) => `Q-${m}-${String(max + i + 1).padStart(2, '0')}`).join(', '));
  process.exit(0);
}

if (cmd === 'check') {
  const errs = [], warns = [];
  const miss = HEAD.filter((h) => !head.includes(h));
  if (miss.length) errs.push(`Thiếu cột: ${miss.join(', ')}`);
  const seen = new Map();
  for (const [i, r] of rows.entries()) {
    const id = r['Q ID'], at = `dòng ${i + 2} (${id || '?'})`, st = statusOf(r['Trạng thái']);
    if (!ID_RE.test(id || '')) errs.push(`${at}: mã phải dạng Q-<M>-<nn>`);
    else if (seen.has(id.toUpperCase())) errs.push(`${at}: trùng mã với dòng ${seen.get(id.toUpperCase())}`);
    else seen.set(id.toUpperCase(), i + 2);
    if (!TYPES.includes(r['Loại'])) errs.push(`${at}: Loại phải là ${TYPES.join('/')} (đang: "${r['Loại']}")`);
    if (!PRIS.includes(r['Ưu tiên'])) errs.push(`${at}: Ưu tiên phải là ${PRIS.join('/')}`);
    if (!STATUSES.includes(st)) errs.push(`${at}: Trạng thái phải là ${STATUSES.join('/')}`);
    if (st === 'Huỷ') { if (!r['Ghi chú']) warns.push(`${at}: Huỷ nhưng chưa ghi lý do / mã câu trùng ở Ghi chú`); continue; }
    for (const k of ['Tài liệu', 'Vị trí', 'Hiện trạng', 'Ảnh hưởng', 'Hạn']) if (!String(r[k] || '').trim()) errs.push(`${at}: thiếu "${k}"`);
    if (!String(r['Trích nguyên văn'] || '').trim()) errs.push(`${at}: thiếu "Trích nguyên văn" (thiếu hẳn mô tả → ghi "Không có mô tả ở <mục đã tìm>")`);
    const q = lang === 'ja' ? r['Câu hỏi (JA)'] : r['Câu hỏi'];
    if (!String(q || '').trim()) errs.push(`${at}: thiếu câu hỏi (${lang === 'ja' ? 'Câu hỏi (JA)' : 'Câu hỏi'})`);
    if (lang === 'vi+ja' && !String(r['Câu hỏi (JA)'] || '').trim()) errs.push(`${at}: review.questionLanguage = vi+ja nhưng thiếu "Câu hỏi (JA)"`);
    if (q && !/(^|\s|\n)(A[)）.:]|Ａ)/.test(q)) warns.push(`${at}: câu hỏi chưa có phương án A) B)… — nên viết câu đóng`);
    if (r['Hạn'] && !/^\d{4}-\d{2}-\d{2}$/.test(r['Hạn'])) warns.push(`${at}: Hạn nên dạng YYYY-MM-DD (đang: "${r['Hạn']}")`);
    if (st !== 'Nháp' && !r['Ngày hỏi']) warns.push(`${at}: trạng thái ${st} nhưng chưa có Ngày hỏi`);
    if (['Đã trả lời', 'Đóng'].includes(st)) for (const k of ['Trả lời', 'Người trả lời', 'Ngày trả lời']) if (!String(r[k] || '').trim()) errs.push(`${at}: ${st} nhưng thiếu "${k}"`);
    if (st === 'Đóng' && !String(r['Cập nhật tài liệu'] || '').trim()) warns.push(`${at}: Đóng nhưng chưa ghi "Cập nhật tài liệu" (commit/CH, hoặc "Chưa")`);
    if (overdue(r)) warns.push(`${at}: QUÁ HẠN ${r['Hạn']} (${st}, ưu tiên ${r['Ưu tiên']})`);
  }
  for (const w of warns) console.log('WARN ' + w);
  for (const e of errs) console.log('FAIL ' + e);
  console.log(`\n${rows.length} câu hỏi · ${errs.length} lỗi · ${warns.length} cảnh báo`);
  process.exit(errs.length ? 1 : 0);
}

if (cmd === 'list') {
  const rs = filter();
  console.log('| Mã | Loại | Ưu tiên | Hạn | Trạng thái | Vị trí | Câu hỏi | Ảnh hưởng |\n| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rs) console.log(`| ${r['Q ID']} | ${r['Loại']} | ${r['Ưu tiên']} | ${r['Hạn']}${overdue(r) ? ' ⚠' : ''} | ${r['Trạng thái']} | ${cell(r['Vị trí'])} | ${cell(r['Câu hỏi'] || r['Câu hỏi (JA)'])} | ${cell(r['Ảnh hưởng'])} |`);
  console.log(`\n${rs.length} câu`);
  process.exit(0);
}

if (cmd === 'export') {
  if (!args.status) args.status = 'Nháp';
  const rs = filter();
  const qcols = lang === 'ja' ? [['Câu hỏi (JA)', '質問']] : lang === 'vi+ja' ? [['Câu hỏi', 'Câu hỏi'], ['Câu hỏi (JA)', '質問']] : [['Câu hỏi', 'Câu hỏi']];
  const labels = lang === 'ja' ? { id: 'No.', pos: '該当箇所', quote: '記載内容', due: '回答期限' } : { id: 'Mã', pos: 'Vị trí', quote: 'Trích nguyên văn', due: 'Hạn' };
  const cols = [labels.id, labels.pos, labels.quote, ...qcols.map((x) => x[1]), labels.due];
  const out = [`| ${cols.join(' | ')} |`, `| ${cols.map(() => '---').join(' | ')} |`];
  for (const r of rs) out.push(`| ${r['Q ID']} | ${cell(r['Vị trí'])} | ${cell(r['Trích nguyên văn'])} | ${qcols.map(([k]) => cell(r[k] || (k === 'Câu hỏi (JA)' && r['Câu hỏi'] ? `(chưa dịch) ${r['Câu hỏi']}` : ''))).join(' | ')} | ${r['Hạn']} |`);
  const text = out.join('\n') + '\n';
  if (args.out && args.out !== true) { fs.writeFileSync(args.out, '﻿' + text); console.log(`→ ${args.out} (${rs.length} câu)`); } else console.log(text);
  process.exit(0);
}

if (cmd === 'set') {
  const ids = list(args.id).map((x) => x.toUpperCase());
  if (!ids.length) die('set cần --id Q-<M>-<nn>[,...]');
  const st = args.status && args.status !== true ? statusOf(args.status) : '';
  if (st && !STATUSES.includes(st)) die(`--status phải là ${STATUSES.join(' / ')}`);
  const d = args.date && args.date !== true ? String(args.date) : today();
  const notFound = ids.filter((id) => !rows.some((r) => String(r['Q ID']).toUpperCase() === id));
  if (notFound.length) die(`Không có mã: ${notFound.join(', ')}`);
  for (const r of rows.filter((x) => ids.includes(String(x['Q ID']).toUpperCase()))) {
    if (st) r['Trạng thái'] = st;
    if (st === 'Đã gửi' && !r['Ngày hỏi']) r['Ngày hỏi'] = d;
    if (args.answer && args.answer !== true) { r['Trả lời'] = String(args.answer); if (!r['Ngày trả lời']) r['Ngày trả lời'] = d; }
    if (st === 'Đã trả lời' && !r['Ngày trả lời']) r['Ngày trả lời'] = d;
    if (args.by && args.by !== true) r['Người trả lời'] = String(args.by);
    if (args.doc && args.doc !== true) r['Cập nhật tài liệu'] = String(args.doc);
    if (args.note && args.note !== true) r['Ghi chú'] = [r['Ghi chú'], String(args.note)].filter(Boolean).join('\n');
    console.log(`${r['Q ID']} → ${r['Trạng thái']}`);
  }
  save();
  process.exit(0);
}

if (cmd === 'pending') {
  if (!more.length) die('pending cần thêm file TestCase CSV / CodeBased CSV / TestDesign.md');
  const byId = new Map(rows.map((r) => [String(r['Q ID']).toUpperCase(), r]));
  const refs = new Map(); // id → [ "TC-01 (file)" ]
  for (const f of more) {
    if (!fs.existsSync(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    if (/\.csv$/i.test(f)) {
      for (const r of parseCsv(text).rows) {
        const ids = new Set([...`${r['Expected Result'] || ''}\n${r.Remarks || ''}`.matchAll(REF_RE)].map((m) => m[0].toUpperCase()));
        for (const id of ids) (refs.get(id) || refs.set(id, []).get(id)).push(`${r['Test Case ID']} (${path.basename(f)})`);
      }
    } else for (const m of text.matchAll(REF_RE)) { const id = m[0].toUpperCase(); const a = refs.get(id) || refs.set(id, []).get(id); if (!a.includes(path.basename(f))) a.push(path.basename(f)); }
  }
  const answered = [], waiting = [], unknown = [];
  for (const [id, where] of refs) {
    const r = byId.get(id);
    if (!r) unknown.push(`${id}: ${where.join(', ')}`);
    else if (statusOf(r['Trạng thái']) === 'Đã trả lời') answered.push(`| ${id} | ${r['Ưu tiên']} | ${where.join(', ')} | ${cell(r['Trả lời']).slice(0, 80)} |`);
    else if (OPEN.includes(statusOf(r['Trạng thái']))) waiting.push(`| ${id} | ${r['Ưu tiên']} | ${r['Trạng thái']}${overdue(r) ? ' ⚠ quá hạn' : ''} | ${where.join(', ')} |`);
  }
  console.log(`## Đã trả lời — cần cập nhật TC qua app-impact (${answered.length})\n| Mã | Ưu tiên | Nơi tham chiếu | Trả lời |\n| --- | --- | --- | --- |`);
  answered.forEach((x) => console.log(x));
  console.log(`\n## Đang chờ (${waiting.length})\n| Mã | Ưu tiên | Trạng thái | Nơi tham chiếu |\n| --- | --- | --- | --- |`);
  waiting.forEach((x) => console.log(x));
  if (unknown.length) console.log(`\nWARN Mã không có trong sổ (ghi vào sổ hoặc sửa tham chiếu):\n${unknown.map((x) => '  ' + x).join('\n')}`);
  process.exit(0);
}

if (cmd === 'stats') {
  const count = (k, vals) => vals.map((v) => `${v} ${rows.filter((r) => (k === 'Trạng thái' ? statusOf(r[k]) : r[k]) === v).length}`).join(' · ');
  console.log(`Tổng: ${rows.length}`);
  console.log(`Trạng thái: ${count('Trạng thái', STATUSES)}`);
  const open = rows.filter((r) => OPEN.includes(statusOf(r['Trạng thái'])));
  console.log(`Đang mở theo ưu tiên: ${PRIS.map((p) => `${p} ${open.filter((r) => r['Ưu tiên'] === p).length}`).join(' · ')} · quá hạn ${open.filter(overdue).length}`);
  console.log(`Loại: ${count('Loại', TYPES)}`);
  const mods = [...new Set(rows.map((r) => r.Module).filter(Boolean))].sort();
  for (const m of mods) { const rs = rows.filter((r) => r.Module === m); console.log(`  ${m}: ${rs.length} câu, mở ${rs.filter((r) => OPEN.includes(statusOf(r['Trạng thái']))).length}`); }
  process.exit(0);
}

die('Lệnh: init | next | check | list | export | set | pending | stats');
