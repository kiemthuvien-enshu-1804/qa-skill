---
name: app-code-testcase
description: Sinh test case grey-box / white-box từ source code webapp (cả repo, file, hàm, diff hoặc pull request) để bổ sung cho bộ TC viết theo tài liệu — kiểm kê mọi nhánh (if/else, switch, guard, throw/catch, quyền, DB, gọi ngoài, flag, ngày giờ), gán MATCHED / SPEC-GAP / SPEC-CONFLICT / MISSING-IN-CODE, chọn kỹ thuật (branch, condition/MC-DC, BVA, EP, loop, exception, null, state, quyền, fault injection), Expected CHỈ lấy từ tài liệu / rule (thiếu căn cứ → Qxx, không suy từ code), ghi nghi vấn trong code, % branch có TC → <M>_CodeBased_<ngày>.md + CSV nháp → review → gộp vào TestCase.csv. Dùng khi được yêu cầu "sinh test case từ code / source / diff / PR", "white-box", "grey-box", "branch coverage", "tài liệu thiếu, đọc code để bổ sung TC".
---

# Sinh test case từ source code (rule 08)

**Đọc trước:** `<docs.repo>/<docs.testing>/RULES/08_*.md`. Nếu dự án không có thì đọc `${CLAUDE_PLUGIN_ROOT}/templates/rules/08_CodeBased_TestCase_Rules.md`. Đọc thêm rule `01_*.md` (gộp/chống trùng, bảng I × L, khoá truy vết). File rule là chuẩn; skill này nêu cách áp dụng trong kit.

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"
```

> Một câu cần nhớ: **code cho biết CẦN TEST GÌ, tài liệu cho biết KẾT QUẢ ĐÚNG LÀ GÌ.** Không bao giờ viết Expected theo hành vi hiện tại của code.

## 1. Thu thập đầu vào (hỏi người dùng những mục còn thiếu, đừng đoán)
- **Code**: repo trong `code.repos` của `qa-config.json` (đường dẫn, nhánh, stack). Không có thì hỏi đường dẫn repo / file. Chỉ đọc: không `checkout` đè nhánh người khác đang làm, không sửa file, không đọc `.env` hay file secret của app.
  - Cả chức năng: hỏi file / hàm / route trong phạm vi, hoặc tìm theo route / API của màn (`grep` tên route, controller, FormRequest, Policy).
  - Diff / PR: `git -C <repo> diff <base>...<head> --stat` rồi đọc diff các file đó; PR GitHub thì `gh pr diff <số>`. Chỉ lấy hàm bị sửa + hàm gọi trực tiếp.
  - Ghi commit đã đọc: `git -C <repo> log -1 --format="%h %ad"`.
- **Tài liệu**: như `app-testcase` (đặc tả, CH-xxx, Q&A) + `TESTCASE/<M>_TestDesign.md` và `<M>_TestCase.csv` nếu đã có — để dùng lại mã Rxx, Qxx, TD-xx và biết nhánh nào đã có TC black-box (`node "$S/tc_csv.mjs" list <csv>`).
- **Coding rule** của dự án (validation, message, format) nếu có trong repo docs / repo app.
- **Coverage report** của dev (`code.coverage`: clover.xml / lcov / coverage-final.json) nếu có. Chỉ đọc file có sẵn; chạy test suite của dev trên máy local chỉ khi người dùng cho phép, **không** chạy trên DB / môi trường dùng chung.
- **Mức test**: mặc định System (grey-box, chạy được bằng `app-run-test`). Unit / Integration chỉ khi người dùng yêu cầu (mục 6).

Không có tài liệu → vẫn làm, nhưng mọi Expected là `[CẦN XÁC NHẬN Qxx]`, báo rõ cho người dùng.

## 2. Thực hiện 7 bước của rule 08
Phạm vi → kiểm kê nhánh (`B-<hàm>-<số>`, `file:dòng`) → đối chiếu tài liệu (MATCHED / SPEC-GAP / SPEC-CONFLICT / MISSING-IN-CODE, đối chiếu ngược Rxx → code) → chọn kỹ thuật + sinh TC → ánh xạ ra mức System (tham số API, thao tác UI, TD-xx) hoặc `CHỈ UNIT` → nghi vấn trong code → tự kiểm.

Áp dụng trong kit:
- **Không trùng TC black-box**: nhánh đã có TC cùng điều kiện + Expected → ghi vào cột "TC đã có", không sinh mới. TC đã có nhưng thiếu một phía (else / biên / null) → chỉ sinh phía còn thiếu.
- **Mã TC** nối tiếp mã trong `<M>_TestCase.csv` của module. **Câu hỏi** viết theo rule 09, mã `Q-<M>-nn` lấy bằng `qa_questions.mjs next --module <M>`, ghi vào sổ `TESTCASE/QA_Questions.csv` (Trạng thái Nháp); câu đã có thì dùng lại mã. **TD** dùng lại TD-xx đã có, cần dữ liệu mới thì thêm TD mới (sẽ đưa cho `app-testdata`).
- **Nhánh phân quyền / truy cập theo ID / input số** → lấy cách test và mong đợi theo `05_Security_Checklist.md` (AZ02–AZ04, IN01…), Rule ghi thêm mã danh mục. Mục thuộc bộ `TC-SEC-COMMON-xx` thì chỉ tham chiếu.
- **SPEC-CONFLICT, thiếu kiểm tra quyền, nhánh bỏ qua kiểm tra (kiểu QR master)** → Risk I=3, đưa lên đầu Phần C/D để `review.specOwner` chốt sớm.
- Secret / hard-code key trong code: chỉ ghi `file:dòng` ở Phần D, **không chép giá trị**.

## 3. Đầu ra (bản nháp, trong `TESTCASE/`)
- `TESTCASE/<M>_CodeBased_<YYYYMMDD>.md`: bảng thông tin + Phần A–E đúng định dạng rule 08.
- `TESTCASE/<M>_CodeBased_TestCase.csv`: Phần B theo header **y hệt** CSV template trong `RULES/`, UTF-8 có BOM, ghi bằng script Node dùng `toCsv` của `${CLAUDE_PLUGIN_ROOT}/scripts/lib.mjs`. Steps / Expected đánh số 1-1, tối đa 6 bước, theo G1–G6 của rule 01. Remarks:
  `Rule: R03 | Nguồn: §3.2 | Màn: A01 | API: POST /orders | TD: TD-04 | Risk: I3L2 | Branch: B-store-03 | Code: app/Http/Controllers/OrderController.php:58 | Gen: AI`
  (SPEC-GAP: `Rule: CBxx | Nguồn: Qxx`, Expected `[CẦN XÁC NHẬN Qxx]`).

Kiểm bằng script trước khi báo xong:
```bash
node "$S/tc_csv.mjs" check "$T/TESTCASE/<M>_CodeBased_TestCase.csv" --template "$T/RULES/<template>.csv" --rules <Rxx, CBxx ở Phần A của file CodeBased>
node "$S/tc_csv.mjs" stats "$T/TESTCASE/<M>_CodeBased_TestCase.csv"
```
Rồi trả lời 7 câu CHECKLIST TỰ KIỂM của rule 08 ở cuối file `.md`. Riêng câu 2 (Expected suy từ code): đọc lại **từng** Expected, mỗi cái phải chỉ ra được câu tài liệu / Qxx đã chốt.

## 4. Review độc lập (bắt buộc trước khi gộp)
Gọi `app-testcase-review` trên `<M>_CodeBased_TestCase.csv`. Đưa thêm cho subagent đường dẫn rule 08 và file code đã đọc (không đưa Phần A–E), yêu cầu soát riêng: **Expected có căn cứ tài liệu hay suy từ code** (suy từ code → finding Cao C7), nhánh bị bỏ không lý do, TC trùng TC black-box. Sửa đến khi **ĐẠT**.

## 5. Gộp vào bộ TC của module (chỉ khi người dùng duyệt)
DỪNG, cho người dùng xem: số TC theo trạng thái nhánh, danh sách Qxx, nghi vấn Phần D. Khi được duyệt:
- TC có Expected đã có căn cứ (MATCHED / SPEC-CONFLICT / MISSING-IN-CODE) → nối vào `<M>_TestCase.csv` (giữ `Branch` / `Code` / `Gen: AI` trong Remarks), thêm rule `CBxx` / Qxx mới vào Phần A / B của TestDesign, ghi Phần G "bổ sung từ code @<commit>". Chạy lại `tc_csv.mjs check` + `rtm` như mục 4 của `app-testcase`.
- TC còn `[CẦN XÁC NHẬN Qxx]` → **ở lại file CodeBased**, không gộp, không import TestRail, không chạy. Khi Qxx được chốt → `app-impact` (loại "Qxx chốt") để điền Expected rồi mới gộp.
- Nghi vấn Phần D: không log bug. Báo cho `review.specOwner` / dev; TC tương ứng chạy và FAIL thì mới vào `app-bug-backlog`.
- Import TestRail / tạo Test Run: theo mục 6 của `app-testcase`.

## 6. Khi được yêu cầu viết unit test (đề xuất cho dev)
Theo mục "KHI ĐƯỢC YÊU CẦU VIẾT CODE UNIT TEST" của rule 08: viết vào `TESTCASE/<M>_CodeBased_UnitTest/` (PHPUnit / Pest, Vitest, pytest tuỳ `code.repos[].stack`), TC có Qxx chưa chốt → skip / todo kèm Qxx. **Không** đặt file vào repo app, không commit.

## Khi code thay đổi sau này
Diff / PR mới → `node "$S/tc_csv.mjs" impact "$T"/TESTCASE/*_TestCase.csv --code <file đổi>[,<file>]` để lấy TC có `Code:` trỏ tới file đó (L1) + TC liên quan (L2), rồi chạy lại skill này chỉ cho hàm bị sửa.

## Báo cáo cho người dùng
Đường dẫn file `.md` + CSV, tổng nhánh và số theo trạng thái (MATCHED / SPEC-GAP / SPEC-CONFLICT / MISSING-IN-CODE), số TC mới, số nhánh `CHỈ UNIT`, % branch có TC so với mục tiêu, danh sách Qxx cần `specOwner` chốt (nghi vấn bảo mật lên đầu), nghi vấn trong code, kết luận review.
