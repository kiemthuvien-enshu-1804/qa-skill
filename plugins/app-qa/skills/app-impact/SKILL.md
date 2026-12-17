---
name: app-impact
description: Truy vết và phân tích ảnh hưởng cho webapp — dựng RTM đầy đủ (Req/Rule ↔ mục tài liệu ↔ màn/API/field/TD ↔ TC ↔ kết quả chạy gần nhất ↔ bug) và, khi có change request (CH-xxx, commit docs), bug được fix hoặc câu hỏi Qxx được chốt, xác định TC cần SỬA / THÊM / BỎ / CHẠY LẠI, dữ liệu TD và kết quả PASS cũ bị vô hiệu → <M>_Impact_<...>.md → DỪNG chờ duyệt → cập nhật CSV/TestDesign. Dùng khi được yêu cầu "RTM", "truy vết", "change request", "spec thay đổi", "ảnh hưởng tới đâu", "cần test lại gì", và trong app-verify-bug để chọn phạm vi hồi quy.
---

# Truy vết & phân tích ảnh hưởng (rule 07)

**Đọc trước:** `<docs.repo>/<docs.testing>/RULES/07_*.md` (không có thì `${CLAUDE_PLUGIN_ROOT}/templates/rules/07_Impact_Rules.md`). Rule là chuẩn cho quy trình 5 bước và định dạng output.

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"
```

## Khoá truy vết (điều kiện để mọi thứ dưới đây chạy được)
Cột Remarks của TC ghi các khoá, ngăn bằng `|` (do `app-testcase` ghi khi thiết kế):
```
Rule: R03, AZ03 | Req: REQ-01 | Màn: A01 | API: POST /orders | Field: email | TD: TD-02 | Nguồn: §3.2 | CR: CH-012 | Mockup: ...
```
`Rule` và `Nguồn` là bắt buộc; `Màn` hoặc `API` là bắt buộc để xét ảnh hưởng theo màn/API. CSV cũ thiếu khoá → `rtm` báo số TC thiếu; đề xuất bổ sung Remarks (dựa vào Steps / Pre-Condition) trước khi tin kết quả impact.

## 1. RTM (dựng / cập nhật)
```bash
node "$S/backlog.mjs" issues --type Bug --all --json runs/bugs.json          # nguồn bug (chỉ đọc)
node "$S/tc_csv.mjs" rtm "$T"/TESTCASE/*_TestCase.csv --results runs --bugs runs/bugs.json --out "$T/TESTCASE/RTM.csv" [--rules R01,R02,...]
```
- `RTM.csv` mỗi dòng = 1 cặp Rule × TC, kèm nguồn, màn, API, field, TD, CR, kết quả chạy gần nhất (từ mọi `runs/**/results.json`), bug và bug còn mở. Mở bằng Excel để lọc.
- Bảng in ra màn hình (theo rule) đưa vào Phần D / RTM của TestDesign. Số liệu: % rule có TC, % đã chạy hết, % PASS hết, số rule còn bug mở.
- Bug được nối với TC khi tiêu đề / mô tả bug chứa TC ID (`app-bug-backlog` luôn ghi TC liên quan), nên không cần bảng nối riêng.

## 2. Phân tích ảnh hưởng
### Đầu vào là CR / thay đổi tài liệu
1. Xác định commit: commit lúc thiết kế TC (bảng thông tin TestDesign) → HEAD hiện tại của `docs.branch`:
   `git -C <docs.repo> log --oneline <cũ>..HEAD -- <file đặc tả>` rồi `git -C <docs.repo> diff <cũ>..HEAD -- <file>`. Có mã CH-xxx thì đọc mục tương ứng trong nhật ký thay đổi. Mockup đổi → so bản export `design.local` (git diff hoặc ảnh).
2. Liệt kê thay đổi (Phần A của rule 07) và ánh xạ sang rule sửa / mới / bỏ qua cột Nguồn của Phần A trong TestDesign.
3. Chạy impact với **mọi** CSV (thay đổi API / dữ liệu dùng chung lan sang module khác):
   ```bash
   node "$S/tc_csv.mjs" impact "$T"/TESTCASE/*_TestCase.csv --rule R03,R07 --source "3.2" --api "POST /orders" --field email --json runs/impact_<CR>.json
   ```

### Đầu vào là thay đổi code (diff / PR)
1. `git -C <repo app> diff <base>...<head> --stat` (hoặc `gh pr diff <số> --name-only`) → danh sách file đổi.
2. `node "$S/tc_csv.mjs" impact "$T"/TESTCASE/*_TestCase.csv --code <file1>,<file2> [--api <API trong diff>] --limit <review.regressionLimit>`. Chỉ TC có `Code:` trong Remarks (sinh bởi `app-code-testcase`) khớp theo file; TC black-box khớp qua `--api` / `--screen`.
3. Hàm bị sửa có nhánh mới / nhánh đổi điều kiện → `app-code-testcase` cho riêng các hàm đó (TC THÊM / SỬA).

### Đầu vào là bug
1. `node "$S/backlog.mjs" issue <KEY> --comments`: TC liên quan + comment fix của dev (sửa màn / API / field nào).
2. `node "$S/tc_csv.mjs" impact "$T"/TESTCASE/*_TestCase.csv --tc <TC liên quan> [--api <API dev sửa>] [--screen <màn dev sửa>] --limit <review.regressionLimit>`
3. Bug được kết luận là lỗi spec/mockup (`[Lỗi spec/mockup]…`) → xử lý như một CR.

### Đầu vào là Qxx được chốt
1. Câu trả lời đã ghi vào sổ (`qa_questions.mjs set … --status "Đã trả lời"`, xem `app-spec-review` mục 5).
2. `node "$S/qa_questions.mjs" pending "$T/TESTCASE/QA_Questions.csv" "$T"/TESTCASE/*_TestCase.csv "$T"/TESTCASE/*_CodeBased_TestCase.csv "$T"/TESTCASE/*_TestDesign.md` → nơi đang chờ câu đó.
3. `node "$S/tc_csv.mjs" impact "$T"/TESTCASE/*_TestCase.csv --q Q-<M>-nn --rule <rule gắn với câu hỏi>`: TC có `Q:` / "chờ Q-…" → SỬA; "Điều kiện test chờ" ở Phần B TestDesign và TC `[CẦN XÁC NHẬN]` ở file CodeBased → THÊM; TC viết trái với câu trả lời → SỬA.
4. Áp dụng xong → `qa_questions.mjs set --id Q-<M>-nn --status Đóng --doc "<commit / CH-xxx | Chưa>"`.

## 3. Phân loại và xuất file
Đọc L1 / L2 do script đưa ra, rồi **tự đánh giá từng TC** (script chỉ khoanh vùng, không biết nội dung có còn đúng không): SỬA / THÊM / BỎ / CHẠY LẠI / GIỮ, TD-xx cần đổi, kết quả PASS bị vô hiệu, bug liên quan. Xuất `TESTCASE/<M>_Impact_<CH-xxx|BUGKEY>_<YYYYMMDD>.md` theo Phần A–F của rule 07.

**DỪNG**, cho người dùng xem bảng Phần B + phạm vi chạy lại, chờ "Duyệt" / yêu cầu sửa.

## 4. Áp dụng (chỉ phần đã duyệt)
1. Sửa / thêm TC trong CSV bằng script Node (`toCsv` của `lib.mjs`), Remarks thêm `CR: CH-xxx`. TC BỎ: xoá khỏi CSV, ghi vào Phần G; **không** xoá trên TestRail — liệt kê để người dùng tự quyết.
2. Cập nhật TestDesign: Phần A (rule sửa/mới/bỏ, nguồn mới + commit), D, E và thêm dòng vào **Phần G - Lịch sử thay đổi**.
3. `tc_csv.mjs check` + `rtm --out` lại.
4. TC sửa/thêm → `app-testcase-review` (có thể chỉ review các TC đó). ĐẠT rồi mới `testrail.mjs import-csv --update` (dry-run → duyệt → `--apply`).
5. TD-xx đổi → `app-testdata`. Chạy lại phạm vi Phần E → `app-run-test` với `--only`.

## Báo cáo cho người dùng
Đường dẫn file Impact + RTM.csv; số TC SỬA / THÊM / BỎ / CHẠY LẠI; dòng `--only` theo module; kết quả PASS bị vô hiệu; câu hỏi cần `specOwner` chốt.
