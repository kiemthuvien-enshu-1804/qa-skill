---
name: app-testcase
description: Thiết kế test case webapp theo hướng rủi ro từ tài liệu đặc tả trên git + mockup Claude Design — trích rule, câu hỏi, chọn kỹ thuật (BVA/EP/Decision Table/State/Pairwise), gộp & chống trùng, khoá truy vết (Rule/Nguồn/Màn/API/Field/TD) + RTM + coverage — xuất TestDesign.md + TestCase.csv theo template, qua review độc lập (app-testcase-review), rồi (khi được duyệt) import TestRail và tạo Test Run.
---

# Thiết kế test case (rule 01)

**Đọc trước:** `<docs.repo>/<docs.testing>/RULES/01_*.md`. Nếu dự án không có thì đọc `${CLAUDE_PLUGIN_ROOT}/templates/rules/01_TestCase_Rules.md`. File rule là chuẩn: vai trò, quy trình 4 bước, G1–G6, D1–D3, giới hạn độ chi tiết, priority, định dạng Phần A–F, checklist tự kiểm, yêu cầu coverage. Skill này chỉ nêu cách áp dụng.

## 1. Thu thập đầu vào (hỏi người dùng những mục còn thiếu, đừng đoán)
- **Phạm vi**: module, màn hình, mục tài liệu. Đối chiếu nhánh docs bằng `git -C <docs.repo> log -1 --format="%h %ad" -- <file>`, ghi commit (hash) và ngày của từng file tài liệu nguồn vào bảng thông tin. Commit này là mốc để `app-impact` so diff khi có change request.
- **Tài liệu**: file đặc tả chính, nhật ký thay đổi (CH-xxx), Q&A, requirement liên quan.
- **Mockup**: bản export trong `design.local` (HTML/MD/ảnh màn hình) đọc trực tiếp được. Link `design.url` dùng để ghi nguồn. Không đọc được mockup thì ghi `[Mockup không thể hiện]` vào Remarks, không bịa.
- **Câu hỏi QA đã có**: `node "$S/qa_questions.mjs" list "$T/TESTCASE/QA_Questions.csv" --module <M>` (và `--module COM`). Đã có `<M>_SpecReview_*.md` của `app-spec-review` thì đọc trước. Câu đã trả lời là căn cứ Expected; câu đang mở thì không viết TC theo giả định (mục 2).
- **TC đã có**: liệt kê `TESTCASE/*_TestCase.csv` (`node "$S/tc_csv.mjs" list <csv>`), không test lại.
- **Nhóm COMMON đã có**: tìm `COMMON-xx` trong các CSV hiện có, chỉ tham chiếu lại (D1).
- **Cách hiển thị validation** của từng màn hình (tất cả lỗi cùng lúc hay dừng ở lỗi đầu): đây là căn cứ cho ngoại lệ G2.
- **Role**: lấy từ tài liệu, đối chiếu thêm code BE nếu người dùng cho phép.

## 2. Thực hiện đúng 4 bước của rule
Bước 1 trích rule và câu hỏi, **chấm rủi ro I × L cho từng rule** (mục ĐÁNH GIÁ RỦI RO của rule, ghi căn cứ chấm ở Phần A) → Bước 2 chọn kỹ thuật → Bước 3 sinh TC, gộp và chống trùng → Bước 4 tự kiểm. Rule không có bước nào chưa cover thì giải thích lý do ở Phần D.

### Câu hỏi và điểm chưa rõ (rule 09)
Chỗ mơ hồ / thiếu / mâu thuẫn / tài liệu ≠ mockup → câu hỏi theo cấu trúc rule 09, thêm vào sổ `TESTCASE/QA_Questions.csv` (Trạng thái Nháp, mã `qa_questions.mjs next --module <M>`), Phần B của TestDesign chỉ tham chiếu mã. **Không viết TC theo giả định**: điểm chưa rõ quyết định PASS / FAIL → chưa viết TC, ghi "Điều kiện test chờ" ở Phần B; chỉ là chi tiết phụ → TC ghi "(… : chờ Q-<M>-nn)" trong Expected + `Q: Q-<M>-nn` trong Remarks. Kiểm sổ: `qa_questions.mjs check`.

### Bảo mật trong phạm vi chức năng
Header, cookie, login/reset, CSRF là phần chung của cả webapp, đã nằm trong bộ common `TC-SEC-COMMON-xx` và bộ riêng `TC-SEC-xxx` của `app-security-testcase`. Bộ của chức năng **không test lại** các mục này (D1), chỉ ghi `Tham chiếu: TC-SEC-COMMON-xx` / `TC-SEC-xxx`. Chỉ thêm TC khi chức năng có thành phần riêng, và lấy cách test + mong đợi theo danh mục `05_Security_Checklist.md`:
- Màn hình / API chỉ cho một số role → AZ02 (role thấp gọi thẳng API), cùng với case phân quyền G6.
- Tài nguyên truy cập theo ID (`/xxx/:id`) → AZ03 (ID của user khác), AZ04 (tenant khác) nếu multi-tenant.
- Field số / ID trong body → IN01 (`2147483648`, `-1`, `abc` → 400, không 500), gộp vào case validation negative.
- Field text được hiển thị lại ở màn hình khác → IN02 (`<'"xss0"'>` hiển thị dạng text).
- Upload / import / export → UP01–UP05, HDR07, IN06.

Remarks ghi cả mã rule của chức năng và mã danh mục, ví dụ `Rule: R12, AZ03`. Bộ `SEC` chưa có thì ghi đề xuất ở Phần F.

### Đổi vai / đổi tài khoản giữa luồng (bắt buộc)
Màn hình **hiển thị dữ liệu cá nhân** (hồ sơ, đơn hàng, lịch sử, thông tin liên hệ…) hoặc **màn hoàn tất** (thanh toán xong, đăng ký xong, gửi đơn xong…) phải có **ít nhất 1 TC đổi vai / đổi tài khoản giữa luồng trong cùng một tab** (không mở tab hay trình duyệt mới). Chọn cặp đổi phù hợp với role của chức năng:
- Khách vãng lai → đăng nhập thành viên giữa luồng.
- Thành viên A đăng xuất → đăng nhập B.
- Role cao → role thấp (vd admin → staff).

Sau khi đổi, đi qua ít nhất một trong các đường quay lại: **`returnTo` / redirect sau login**, **F5**, **Back** của trình duyệt. Mong đợi: không còn thấy dữ liệu của tài khoản / vai trước (kể cả trong form đã điền sẵn, cache, state phía client), màn hoàn tất không hiển thị lại hay gửi lại kết quả của người trước, `returnTo` không đưa sang trang mà vai mới không có quyền. Gộp các đường `returnTo` / F5 / Back vào cùng TC khi được (≤ 6 bước), tách TC khi mong đợi khác nhau. Remarks ghi `Rule: <mã> | Đổi vai giữa luồng`. Tài liệu không nói gì về hành vi này thì vẫn viết TC và thêm câu hỏi Qxx cho `specOwner`.

## 3. Đầu ra (theo mẫu đã dùng trong `TESTCASE/`)
- `TESTCASE/<M>_<Ten-chuc-nang>_TestDesign.md` gồm: bảng thông tin (link CSV, rule áp dụng, tài liệu nguồn kèm version/ngày, ngày lập), **0. Phạm vi** (trong / ngoài phạm vi kèm lý do, các đầu vào theo rule), **1. Dữ liệu kiểm thử TD-xx**, Phần A (rule), B (câu hỏi), D (ma trận truy vết), E (thống kê), F (đề xuất bổ sung), G (lịch sử thay đổi, để trống ở lần đầu), RTM + % coverage + requirement chưa test được + rủi ro. Phần A có thêm cột Màn / API.
- `TESTCASE/<M>_<Ten-chuc-nang>_TestCase.csv` (Phần C): header **y hệt** CSV template trong `RULES/`, mã hoá **UTF-8 có BOM**, xuống dòng trong ô bằng `\n` và đặt ô trong ngoặc kép.
  - Steps và Expected đánh số `1.` `2.` và tương ứng 1-1. Tối đa 6 bước.
  - Remarks ghi khoá truy vết: `Rule: <mã> | Nguồn: <mục tài liệu> | Màn: <mã màn> | API: <METHOD /path> | Field: <field> | TD: TD-xx | Risk: I<x>L<y> | Mockup: ...`, TC luồng chính P1 thêm `| Smoke`. Bắt buộc có `Rule`, `Nguồn`, `Risk`, và `Màn` hoặc `API`. Priority lấy theo bảng I × L của rule (TC = rule có điểm cao nhất mà nó phát hiện lỗi); lệch bảng thì ghi `Pri: <lý do>`. `Field` / `TD` khi có. Thiếu khoá thì `app-impact` sẽ bỏ sót TC khi có CR hoặc bug. Lệch tài liệu và mockup thì ghi `[Tài liệu ≠ Mockup] ... → xác nhận <specOwner>`.
  - Để trống `Actual Result`, `Status`, `Date Tested`, `Tested By`.
- Ghi file CSV bằng script Node (dùng `toCsv` trong `${CLAUDE_PLUGIN_ROOT}/scripts/lib.mjs`) thay vì gõ tay, để đảm bảo đúng ngoặc kép và BOM.

## 4. Tự kiểm bằng script (bắt buộc trước khi báo xong)
```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"
node "$S/tc_csv.mjs" check "$T/TESTCASE/<M>_TestCase.csv" --template "$T/RULES/<template>.csv" --rules R01,R02,...   # mã rule ở Phần A
node "$S/tc_csv.mjs" trace "$T/TESTCASE/<M>_TestCase.csv"    # → Phần D
node "$S/tc_csv.mjs" stats "$T/TESTCASE/<M>_TestCase.csv"    # → Phần E
node "$S/tc_csv.mjs" rtm   "$T"/TESTCASE/*_TestCase.csv --rules R01,R02,... --out "$T/TESTCASE/RTM.csv"   # → RTM + % coverage
```
Có FAIL hoặc WARN (thiếu `Màn:/API:`/`Risk:`, priority lệch bảng I × L, chưa có Smoke) thì sửa rồi chạy lại. `stats` cho số TC theo priority, Smoke, điểm rủi ro → Phần E. Sau đó trả lời 7 câu trong checklist của rule ngay trong TestDesign.md, và tự kiểm thêm: mỗi màn có dữ liệu cá nhân / màn hoàn tất trong phạm vi đã có ít nhất 1 TC đổi vai giữa luồng chưa.

## 5. Review độc lập (bắt buộc trước khi import)
Gọi `app-testcase-review`. Skill đó giao review cho một subagent mới, chỉ đưa tài liệu gốc + CSV, không đưa lập luận lúc viết. Kết quả nằm ở `TESTCASE/<M>_Review_<YYYYMMDD>.md`. Sửa theo finding rồi review vòng 2 đến khi kết luận **ĐẠT** (không còn finding Cao mở).

## 6. Đưa lên TestRail (chỉ khi người dùng yêu cầu và Review đã ĐẠT)
```bash
node "$S/testrail.mjs" sections                       # chọn section theo module/màn hình (vd "M2-A01 - ...")
node "$S/testrail.mjs" import-csv --file <csv> --section <id>          # dry-run: thêm / bỏ qua
node "$S/testrail.mjs" import-csv --file <csv> --section <id> --apply  # sau khi người dùng duyệt
node "$S/testrail.mjs" add-run --name "<testrail.runNamePrefix><chức năng>" --csv <csv> [--section <id cha>] --apply
```
TC đã có trong section (trùng TC ID ở đầu title) sẽ được bỏ qua. Chỉ ghi đè khi người dùng yêu cầu, bằng `--update`. Báo lại ID và link của Test Run.
Review còn CHƯA ĐẠT mà người dùng vẫn muốn import → làm theo mục *Cổng trước khi import TestRail* của `app-testcase-review` (ghi người quyết định vào file Review).

## Khi tài liệu thay đổi sau này
Không sửa TC trực tiếp. Dùng `app-impact` để xác định TC cần sửa / thêm / bỏ / chạy lại, rồi mới quay lại skill này.

## Báo cáo cho người dùng
Đường dẫn các file (TestDesign, CSV, RTM.csv, Review), số rule / TC / ảnh dự kiến, % coverage, kết luận review, danh sách câu hỏi mới (mã Q-<M>-nn, Cao trước) cần `specOwner` chốt và số TC / điều kiện test đang chờ câu hỏi, các điểm lệch tài liệu và mockup.
