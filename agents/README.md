# Agent App QA (subagent Claude Code)

Bản agent của plugin `app-qa`: thay vì bật plugin và gọi skill, mỗi máy cài 7 subagent `appqa-*`. Phiên Claude chính trong thư mục QA làm **điều phối viên** theo khối hướng dẫn trong `CLAUDE.md` của thư mục đó. Script, template và rule mặc định vẫn dùng chung ở `plugins/app-qa/` (gọi là **kit**).

| Agent | Thay cho skill | Rule |
|---|---|---|
| `appqa-spec-reviewer` | `app-spec-review` | 09 |
| `appqa-testcase-designer` | `app-testcase` (DESIGN, TESTRAIL), `app-code-testcase` (CODE), `app-testdata` (DATA) | 01, 08 |
| `appqa-testcase-reviewer` | `app-testcase-review` (chính agent là phiên review độc lập) | 06 |
| `appqa-test-runner` | `app-run-test` | 02 |
| `appqa-bug-manager` | `app-bug-backlog` (LOG), `app-verify-bug` (VERIFY) | 03, 04 |
| `appqa-impact-analyst` | `app-impact` | 07 |
| `appqa-security-tester` | `app-security-testcase` | 05 |
| điều phối viên (phiên chính + `CLAUDE.md`) | `app-qa` | |

## Cài đặt (mỗi máy)
```bash
git pull                                              # trong repo này
node agents/install.mjs                               # agent → ~/.claude/agents
node agents/install.mjs --workspace <thư mục QA>      # mỗi thư mục QA webapp: khối điều phối vào CLAUDE.md, tắt plugin app-qa ở đó
```
Mở lại phiên Claude Code trong thư mục QA. Kiểm bằng `/agents` (thấy 7 agent `appqa-*`), rồi nói như cũ: *"review tài liệu M3"*, *"viết test case chức năng X"*, *"chạy test run R123"*… Gọi thẳng một agent: `@appqa-test-runner …`.

- Agent cài ở `~/.claude/agents` chứa **đường dẫn tuyệt đối** tới kit trên máy đó, nên mỗi người tự chạy `install.mjs`; không commit bản đã cài. Chuyển repo sang chỗ khác thì chạy lại.
- Chỉ dùng cho một dự án: `--agents-dir <thư mục QA>/.claude/agents` (thêm thư mục đó vào `.gitignore` của thư mục QA).
- Gỡ: `node agents/install.mjs --uninstall [--workspace <thư mục QA>]`. Plugin vẫn tắt; bật lại bằng `"app-qa@enshu-qa": true` trong `.claude/settings.json`.
- `--dry-run` để xem trước.

## Khác gì so với skill
- **Duyệt:** agent không hỏi người dùng được. Gặp bước cần duyệt, agent dừng và trả mục **CHỜ DUYỆT** (phạm vi + kết quả dry-run). Điều phối viên trình người dùng, rồi giao lại cho agent kèm dòng `DUYỆT: <phạm vi>`. Không có dòng đó thì agent không chạy `--apply`.
- **Thiếu thông tin:** agent không đoán; trả mục **CẦN NGƯỜI DÙNG** để điều phối viên hỏi.
- **Review độc lập:** `appqa-testcase-reviewer` luôn là phiên riêng, chỉ nhận đường dẫn tài liệu / CSV, không nhận lập luận của designer.
- Agent không gọi agent khác; mục **BƯỚC TIẾP THEO** trong báo cáo cho điều phối viên biết giao việc gì tiếp.

## Sửa agent
- Nguồn: `agents/app-qa/appqa-*.md`; phần quy ước chung chèn vào mọi agent: `agents/app-qa/_common.md`; khối điều phối: `agents/app-qa/workspace/CLAUDE.md`.
- `{{KIT}}` và `{{COMMON}}` được thay khi cài. Sửa nguồn rồi chạy lại `install.mjs`; không sửa bản đã cài.
- Rule vẫn ở `plugins/app-qa/templates/rules/` (và `RULES/` của dự án được ưu tiên). Sửa rule không cần cài lại agent.
- Trong lúc plugin `app-qa` còn giữ, skill và agent là hai bản riêng: sửa quy trình ở agent thì không tự cập nhật skill. Khi agent đã chạy ổn: xoá `plugins/app-qa/skills/`, bỏ `app-qa` khỏi `.claude-plugin/marketplace.json`, và đổi `init.mjs` để không bật plugin nữa.
