---
name: app-run-test
description: Chạy test case webapp theo Test Run trên TestRail — viết file chạy Playwright từ TestCase.csv, thực hiện đúng từng bước, chụp 1 ảnh evidence/TC ({TC_ID}_{PASS|FAIL|BLOCKED}.png), retry/dừng theo rule, rồi (khi được duyệt) ghi kết quả + ảnh lên TestRail. Case không tự động được thì đánh MANUAL để kiểm bằng Claude in Chrome. Cũng dùng khi được yêu cầu "xuất/export test run (TestRail) ra PDF", "báo cáo kết quả test PDF".
---

# Chạy test (rule 02)

**Đọc trước:** `RULES/02_*.md` của dự án (nếu không có thì `${CLAUDE_PLUGIN_ROOT}/templates/rules/02_RunTest_Rules.md`).

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"
```

## 1. Chuẩn bị
- Test Run: lấy từ người dùng hoặc tra bằng `node "$S/testrail.mjs" runs --open`. Danh sách TC: `node "$S/testrail.mjs" tests --run <R>`.
- **Build** của môi trường test (footer, API version hoặc người dùng cung cấp). Không biết thì ghi `[CẦN BỔ SUNG]`.
- Dữ liệu theo `TESTDATA/<M>/README.md` đã sẵn sàng. TC thuộc mục "Không chuẩn bị được" thì đánh NA, ghi lý do.
- `node "$S/doctor.mjs"`: tài khoản trong `accounts` phải có mật khẩu.

## 2. Viết file chạy `e2e/<M>.run.mjs`
```bash
cp "$S/run_template.mjs" e2e/<M>.run.mjs
```
Với mỗi TC trong CSV, viết `tc(id, name, async (t) => {...}, { account })` **bám đúng Steps / Expected**:
- Mỗi bước trong CSV là một khối lệnh, comment số bước. Dùng đúng dữ liệu ghi trong TC / TD.
- Expected: dùng `t.expectText` / `expectVisible` / `expectHidden` / `expectUrl`, hoặc `t.fail('<thực tế cụ thể>')`. Ghi rõ nội dung message hay giá trị thấy được.
- `t.focus(locator)` để vùng kết quả nằm trọn trong ảnh. Nếu kết quả là toast thì truyền `{ toast: true }`.
- Không xác minh được expected (expected mơ hồ, thiếu dữ liệu): `t.na('lý do')`, tương ứng テスト不要・不可能.
- Expected có phần "(… : chờ Q-<M>-nn)" (rule 09): chỉ kiểm phần đã rõ; phần đang chờ câu hỏi không tính FAIL, ghi điều quan sát được vào Actual kèm mã câu hỏi. TC có `[CẦN XÁC NHẬN …]` thì không chạy.
- Bước Playwright không làm được (mail thật, OTP, kéo thả, đánh giá bằng mắt, thiết bị thật): `tc.manual(id, name, 'lý do')`.
- Selector ưu tiên role/label/text như người dùng thấy. Không sửa code app để thêm selector.
- Giữ file `e2e/` lại để verify và regression chạy y hệt.
- **TC bảo mật** (Module `SEC`, hoặc TC có mã danh mục `HDR/CK/AU/RS/RG/AZ/IN/UP/CS` trong Remarks): dùng `scripts/sec_checks.mjs` (xem bước 3.5 của `app-security-testcase`; bộ common thì chạy thẳng `scripts/sec_common.run.mjs`). Kiểm header/cookie/status bằng `sec.fetch` / `sec.probe`, kết thúc bằng `sec.report(...)` để ảnh evidence là bảng OK/NG. Tuân thủ "Phạm vi an toàn" của rule 05: chỉ chạy env thuộc `security.allowedEnvs`, brute force tối đa ngưỡng + 2 request, chỉ dùng payload dò.

## 3. Chạy
Thứ tự chạy theo rule 02 mục 7: Smoke → P1 → P2 → P3, điểm rủi ro cao trước. Lấy thứ tự và các dòng `--only` bằng:
```bash
node "$S/tc_csv.mjs" plan "<docs.repo>/<docs.testing>/TESTCASE/<M>_TestCase.csv" [--max <số TC chạy được>]   # --max chỉ khi người dùng đồng ý cắt giảm
```
```bash
RUN=runs/$(date +%Y%m%d-%H%M)-<M>
APPQA_ROOT="${CLAUDE_PLUGIN_ROOT}" node e2e/<M>.run.mjs --env test --out $RUN --build <build> --only <Smoke>        # Smoke FAIL → dừng, báo người dùng
APPQA_ROOT="${CLAUDE_PLUGIN_ROOT}" node e2e/<M>.run.mjs --env test --out $RUN --build <build> [--only <phần còn lại theo plan>] [--headed]
```
Chạy nhiều lần vào cùng `$RUN` thì `results.json` được gộp theo TC ID. TC bị cắt giảm liệt kê trong báo cáo, không ghi TestRail.
Runner đã thực hiện sẵn các quy tắc của rule: retry 1 lần khi có sự cố, **dừng sau 3 BLOCKED liên tiếp** (exit 2), FAIL thì vẫn chạy tiếp, ảnh không ghi đè (`_r2`). Kết quả nằm ở `$RUN/results.json`, `$RUN/report.md`, `$RUN/evidence/`.
- Bị dừng vì BLOCKED thì báo người dùng nguyên nhân (môi trường, dữ liệu, login). Không tự sửa môi trường.
- **Mở xem ảnh của mọi case FAIL / BLOCKED** (Read file png) để xác nhận ảnh thể hiện đúng hiện tượng. Thấy runner kết luận sai (selector sai chứ không phải bug) thì sửa file chạy và chạy lại case đó (ảnh `_r2`), không sửa kết quả bằng tay.
- Case MANUAL: soạn danh sách kèm bước để người dùng hoặc tester kiểm bằng Claude in Chrome. Ảnh của tester đặt cùng `$RUN/evidence/` theo cùng quy tắc tên, rồi bổ sung vào `results.json`.

## 4. Ghi TestRail (sau khi người dùng duyệt)
```bash
node "$S/testrail.mjs" results --run <R> --from $RUN/results.json            # dry-run
node "$S/testrail.mjs" results --run <R> --from $RUN/results.json --apply    # PASS/FAIL/BLOCKED/NA + ảnh + comment
```
Map trạng thái theo `testrail.statusIds` (Entoly: BLOCKED và NA đều là 「テスト不要・不可能」). MANUAL và NOT_RUN không được ghi.

## 5. Xuất Test Run ra PDF (khi được yêu cầu "export / xuất run test ra PDF")
Chỉ đọc TestRail, không cần duyệt. Mỗi run thành một PDF gồm: tổng quan (thanh tỷ lệ trạng thái), bảng danh sách test (trạng thái, người test, thời gian, defects), chi tiết từng test (Pre-Condition / Steps / Expected) và toàn bộ lịch sử kết quả (mới nhất trước). **Ảnh đính kèm được nhúng ngay dưới kết quả**, thu nhỏ còn tối đa 1400px ngang và nén JPEG.
```bash
node "$S/testrail_export.mjs" [--run <R>,<R>] [--open] [--out exports/testrail_<YYYYMMDD>] [--no-images] [--preview]
```
- Không có `--run` thì xuất mọi run của `testrail.projectId`. `--open` chỉ lấy run chưa đóng. `--run` nhận được cả run đã đóng hoặc run trong plan.
- Ảnh được cache ở `<tmp>/app-qa-testrail-att`, nên chạy lại không phải tải lại.
- Mỗi run in một dòng `OK|CHECK R<id> … att=<tổng> (img/khác/lỗi) embedded=<n> pages=<n>`. Nếu có ảnh tải lỗi, hoặc số ảnh nhúng khác số ảnh tải được, thì dòng đó là `CHECK` và script thoát với exit 3. Khi đó báo người dùng các file đính kèm bị lỗi, không tự bỏ qua.
- **Kiểm tra trước khi báo xong:** chạy với `--preview`, rồi mở (Read) `<out>/_preview/R<id>_p1.png` (trang tổng quan) và `R<id>_img.png` (khối test có ảnh đầu tiên) của **từng run**. Phải thấy dấu tiếng Việt không bị tách, chữ Nhật hiển thị đủ, badge trạng thái có màu, ảnh nằm đúng dưới kết quả. Xem xong thì xoá `_preview/`.
- Báo lại cho người dùng: thư mục output; bảng run × số test × số ảnh × số trang × dung lượng; các file đính kèm không phải ảnh (chỉ ghi tên); và các run không có file đính kèm.

## Báo cáo
Bảng tổng `PASS / FAIL / BLOCKED / NA / MANUAL / NOT_RUN`, danh sách FAIL kèm thực tế ngắn gọn, link Test Run. Bước tiếp theo là `app-bug-backlog` cho các case FAIL.
