#!/usr/bin/env node
// Cài các agent App QA (subagent Claude Code) từ agents/app-qa/ của repo này.
//   node agents/install.mjs                         — cài agent vào ~/.claude/agents (dùng được ở mọi thư mục QA)
//   node agents/install.mjs --workspace <thư mục QA> — thêm: khối điều phối vào <QA>/CLAUDE.md, tắt plugin app-qa ở <QA>/.claude/settings.json
//   node agents/install.mjs --agents-dir <dir>      — cài agent vào thư mục khác (vd <QA>/.claude/agents, chỉ cho riêng dự án đó)
//   node agents/install.mjs --kit <dir>             — thư mục kit (scripts/, templates/); mặc định plugins/app-qa của repo này
//   node agents/install.mjs --uninstall [--workspace <QA>]   — gỡ agent appqa-* và khối điều phối
//   --dry-run: chỉ in việc sẽ làm
// Agent nguồn có 2 chỗ thay: {{COMMON}} = agents/app-qa/_common.md, {{KIT}} = đường dẫn tuyệt đối tới kit.
// Không đọc / ghi file key (~/.app-qa/.env, .env*).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, 'app-qa');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  const n = process.argv[i + 1];
  if (n && !n.startsWith('--')) { args[a.slice(2)] = n; i++; } else args[a.slice(2)] = true;
}
const DRY = !!args['dry-run'];
const slash = (p) => path.resolve(p).replace(/\\/g, '/');
const log = (s) => console.log((DRY ? '[dry-run] ' : '') + s);
const write = (f, s) => { if (!DRY) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); } };
const PLUGIN = 'app-qa@enshu-qa';
const BEGIN = '<!-- appqa-agents:begin';
const END = '<!-- appqa-agents:end -->';

const KIT = slash(args.kit || path.join(HERE, '..', 'plugins', 'app-qa'));
const AGENTS_DIR = path.resolve(args['agents-dir'] || path.join(os.homedir(), '.claude', 'agents'));
const WS = args.workspace && args.workspace !== true ? path.resolve(args.workspace) : null;
const sources = fs.readdirSync(SRC).filter((f) => /^appqa-.+\.md$/.test(f)).sort();

if (!fs.existsSync(path.join(KIT, 'scripts', 'doctor.mjs'))) {
  console.error(`Không thấy kit tại ${KIT} (thiếu scripts/doctor.mjs). Dùng --kit <thư mục>.`);
  process.exit(1);
}

if (args.uninstall) {
  for (const f of sources) {
    const to = path.join(AGENTS_DIR, f);
    if (fs.existsSync(to)) { if (!DRY) fs.unlinkSync(to); log(`- ${to}`); }
  }
  if (WS) {
    const md = path.join(WS, 'CLAUDE.md');
    if (fs.existsSync(md)) {
      const cur = fs.readFileSync(md, 'utf8');
      const i = cur.indexOf(BEGIN), j = cur.indexOf(END);
      if (i >= 0 && j > i) { write(md, (cur.slice(0, i) + cur.slice(j + END.length)).replace(/\n{3,}/g, '\n\n').trimStart()); log(`~ ${md} (bỏ khối điều phối)`); }
    }
    log(`Plugin ${PLUGIN} ở ${WS} vẫn tắt — bật lại trong .claude/settings.json nếu cần.`);
  }
  process.exit(0);
}

// 1. Agent
const common = fs.readFileSync(path.join(SRC, '_common.md'), 'utf8').replace(/\r\n/g, '\n').trim();
const fill = (s) => s.replace(/\r\n/g, '\n').replaceAll('{{COMMON}}', common).replaceAll('{{KIT}}', KIT);
let bad = 0;
for (const f of sources) {
  const out = fill(fs.readFileSync(path.join(SRC, f), 'utf8'));
  if (/\{\{[A-Z]+\}\}/.test(out)) { console.error(`! ${f}: còn placeholder chưa thay`); bad++; continue; }
  if (!/^---\nname: appqa-[a-z-]+\ndescription: .+\ntools: .+\n---\n/.test(out)) { console.error(`! ${f}: frontmatter sai`); bad++; continue; }
  const to = path.join(AGENTS_DIR, f);
  const existed = fs.existsSync(to);
  const same = existed && fs.readFileSync(to, 'utf8') === out;
  if (!same) write(to, out);
  log(`${same ? '=' : existed ? '~' : '+'} ${to}`);
}
// Agent appqa-* cũ không còn trong nguồn → gỡ
if (fs.existsSync(AGENTS_DIR)) for (const f of fs.readdirSync(AGENTS_DIR)) {
  if (/^appqa-.+\.md$/.test(f) && !sources.includes(f)) { if (!DRY) fs.unlinkSync(path.join(AGENTS_DIR, f)); log(`- ${path.join(AGENTS_DIR, f)} (không còn trong nguồn)`); }
}

// 2. Thư mục QA: khối điều phối trong CLAUDE.md + tắt plugin app-qa
if (WS) {
  if (!fs.existsSync(path.join(WS, 'qa-config.json'))) console.warn(`! ${WS} chưa có qa-config.json — chạy init.mjs trước (vẫn ghi CLAUDE.md).`);
  const block = fill(fs.readFileSync(path.join(SRC, 'workspace', 'CLAUDE.md'), 'utf8')).trim();
  const md = path.join(WS, 'CLAUDE.md');
  const cur = fs.existsSync(md) ? fs.readFileSync(md, 'utf8').replace(/\r\n/g, '\n') : '';
  const i = cur.indexOf(BEGIN), j = cur.indexOf(END);
  const next = i >= 0 && j > i ? cur.slice(0, i) + block + cur.slice(j + END.length) : (cur ? cur.trimEnd() + '\n\n' : '') + block + '\n';
  if (next !== cur) { write(md, next); log(`${cur ? '~' : '+'} ${md} (khối điều phối)`); } else log(`= ${md}`);

  const st = path.join(WS, '.claude', 'settings.json');
  const s = fs.existsSync(st) ? JSON.parse(fs.readFileSync(st, 'utf8')) : {};
  let changed = false;
  s.enabledPlugins ||= {};
  if (s.enabledPlugins[PLUGIN] !== false) { s.enabledPlugins[PLUGIN] = false; changed = true; }
  s.permissions ||= {}; s.permissions.deny ||= [];
  for (const d of ['Read(./.env)', 'Read(./.env.local)', 'Read(./.env.*.local)', 'Read(~/.app-qa/**)']) if (!s.permissions.deny.includes(d)) { s.permissions.deny.push(d); changed = true; }
  if (changed) { write(st, JSON.stringify(s, null, 2) + '\n'); log(`~ ${st} (tắt ${PLUGIN}, chặn đọc file key)`); } else log(`= ${st}`);
}

if (bad) process.exit(1);
console.log(`
Kit: ${KIT}
Đã cài ${sources.length} agent vào ${AGENTS_DIR}. Mở lại phiên Claude Code (hoặc /agents) để nạp.
${WS ? '' : 'Thêm --workspace <thư mục QA> để ghi khối điều phối vào CLAUDE.md và tắt plugin app-qa ở thư mục đó.\n'}Sửa agent ở agents/app-qa/ của repo rồi chạy lại lệnh này (không sửa bản đã cài).`);
