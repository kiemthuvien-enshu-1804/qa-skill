---
name: app-bug-backlog
description: Từ các test case FAIL (TestRail / results.json), soạn bản nháp bug theo chuẩn (một bug một vấn đề, gộp theo hiện tượng, tìm issue trùng, ảnh bằng chứng có khung đỏ đánh số + ghi chú ngắn; bug song ngữ Việt (Nhật), tên màn + mã, thông tin QA tách cuối bug) → DỪNG chờ duyệt → tạo issue hoặc comment vào issue cũ trên Backlog, gán người xử lý FE/BE và parent task.
---

# Log bug lên Backlog (rule 03)

**Đọc trước:** `RULES/03_*.md` của dự án (nếu không có thì `${CLAUDE_PLUGIN_ROOT}/templates/rules/03_LogBug_Rules.md`). Mẫu bug report, nguyên tắc 1–6 và 2 giai đoạn đều theo rule đó.

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"
```

## Giai đoạn 1: soạn nháp (KHÔNG tạo issue)
1. **Lọc FAIL**: `node "$S/testrail.mjs" tests --run <R> --status "Failed (NG)"` (đúng label của dự án, xem `statuses`) hoặc lấy từ `$RUN/results.json`. Case BLOCKED không log bug, liệt kê riêng.
2. **Mở ảnh** của từng case (Read file png). Ảnh không thể hiện lỗi thì đánh dấu `[ẢNH KHÔNG KHỚP]`.
   **Vẽ ảnh bằng chứng** (bắt buộc, không gửi ảnh gốc), xem mục *Ảnh bằng chứng* bên dưới.
3. **Gộp theo hiện tượng** (nguyên tắc 3). Nếu chỉ nghi cùng nguyên nhân thì tách riêng và ghi "có thể liên quan Nxx".
4. **Tìm issue trùng** (đang mở):
   `node "$S/backlog.mjs" issues --type Bug --keyword "<màn hình hoặc message>"`, rồi `node "$S/backlog.mjs" issue <KEY> --comments` để đọc.
   Nghi trùng thì đề xuất `action: comment` vào issue cũ. Nội dung comment: **không ghi ngày test**, chỉ ghi các ý còn fail (giữ số (1), (2)… của bug gốc), TC liên quan, môi trường nếu khác bug gốc; kèm ảnh bằng chứng vẽ y như khi log bug (mục *Ảnh bằng chứng*), chèn bằng `{{img:<file>}}`.
5. **Soạn** `BUGREPORT/<M>_Bug_Drafts_<YYYYMMDD>.md` theo mẫu của rule. Mẫu tham khảo là các file đã có trong `BUGREPORT/`. Mỗi bug có:
   `### Nxx · <Tiêu đề [Chức năng] Tên màn (mã): khi … → hiện tượng>`, dòng `Hành động: new|comment <KEY> · Phụ trách: FE|BE`, và các mục theo MẪU BUG REPORT của rule 03 (không có Tóm tắt, không có Gợi ý cho dev / Spec ↔ API): Cách tái hiện (Màn: tên tiếng Việt (mã), KHÔNG URL) / bảng Thực tế ↔ Mong đợi (Mong đợi theo spec, đủ cho từng ca — không chỉ định cách sửa) / Ảnh / `---` **Thông tin QA (dev không cần đọc)** (Bên sửa FE/BE/FE + BE; API quan sát được: status + mã lỗi thật API trả, mã MSG-/ERR- trong ngoặc; `Severity: Sx <tên> · Ưu tiên fix: <mức> (<lý do điều chỉnh>) · Tần suất`, chấm theo mục SEVERITY VÀ ƯU TIÊN FIX của rule 03; môi trường; tài khoản, dữ liệu; nguồn đặc tả; TC `T<testId>: <TC> (Px) (nửa dòng TC kiểm gì) — <link test TestRail>`; lệch spec thì ghi `【要確認・仕様差異】`). Field/nút ghi Tiếng Việt (日本語).
   Thiếu thông tin thì ghi `[CẦN BỔ SUNG]`.
6. Đồng thời ghi `BUGREPORT/<M>_Bug_Drafts_<YYYYMMDD>.json` cho script. Đây là mảng các object:
   `{ ref, action, issueKey?, module, summary, description (Markdown, ảnh chèn bằng {{img:<file>}}), assignee: "FE"|"BE", parent?, severity: "S1".."S4", fixPriority: "Khẩn"|"Cao"|"TB"|"Thấp", priority? (ghi thẳng tên priority Backlog, chỉ khi cần ghi đè), marks: [đường dẫn mark.json], attachments?: [file khác nếu cần, vd log] }`.
   `fixPriority` map sang priority Backlog qua `backlog.priorityMap`. `assignee` FE/BE map qua `backlog.assignees`, `parent` mặc định lấy theo `backlog.parentTasks[module]`.
7. Chạy thử: `node "$S/backlog.mjs" create --from <drafts.json>` (dry-run), để kiểm loại issue, ưu tiên, người xử lý, parent, số ảnh, và vẽ bản xem trước của ảnh bằng chứng (bước 3 ở mục *Ảnh bằng chứng*).
8. **DỪNG.** Gửi người dùng: đường dẫn file nháp, bảng tóm tắt `Nxx | tiêu đề | Severity | Ưu tiên fix (lý do) | new/comment | FE/BE | TC (Px)` xếp theo ưu tiên fix Khẩn → Thấp, danh sách ảnh bằng chứng đã vẽ (đường dẫn đầy đủ, để tham khảo), danh sách BLOCKED, danh sách `[ẢNH KHÔNG KHỚP]`. Chờ câu trả lời "Duyệt", "Duyệt trừ Nxx" hoặc yêu cầu sửa.

### TC bảo mật (Module `SEC`, kết quả từ `sec_checks.mjs`)
- **Một mã danh mục NG là một bug**, kể cả khi nhiều mã nằm chung một TC (actual liệt kê sẵn từng mã). Lỗi header áp dụng toàn site thì 1 bug cho mỗi header, không tách theo URL.
- Bug ghi thêm: mức độ của danh mục (`05_Security_Checklist.md`, quy ra severity: Cao = S1, Trung bình = S2, Thấp = S3), nguồn `UB#` / `ASVS`, biện pháp khắc phục lấy từ danh mục, env đã chạy. Không ghi token, cookie phiên hay mật khẩu vào bug; nếu có trong ảnh thì che đi.
- Người xử lý: header, cookie, CSP thường thuộc phía cấu hình server/FE proxy; phân quyền, validation thuộc BE. Không rõ thì ghi `[CẦN BỔ SUNG]` để người dùng chọn.

## Ảnh bằng chứng (áp dụng cho mọi bug, kể cả khi rule dự án không ghi)
Ảnh gửi đi = ảnh gốc + khung đỏ đánh số quanh **từng** chỗ sai + cột trắng bên phải:
- 1–2 dòng tiêu đề (`header`: `{ "title": "Ca 1 — <thao tác gây lỗi>", "screen": "<Tên màn (mã)>", "action": "<thao tác cuối>" }` hoặc mảng 1–2 dòng). KHÔNG ghi mã bug, môi trường, ngày, nguồn trong ảnh — các thông tin đó nằm ở mục Thông tin QA của bug.
- Mỗi khung có ghi chú (1), (2)… (số khớp # trong bảng Thực tế ↔ Mong đợi): `title` đỏ đậm nói ngắn **cái gì sai**, rồi `lines` 1〜2 dòng `Đúng: …`. Field/nút ghi Tiếng Việt (日本語); không có dòng nguồn.
- **Chỉ khoanh chỗ chắc chắn là bug.** Điểm còn chờ chốt (`【要確認・仕様差異】`, đang hỏi spec owner) thì bỏ ra, hoặc đặt `"pending": true` (khung cam nét đứt, ghi ĐANG CHỜ CHỐT).
- Tên file `<bug/TC>_<mô tả ngắn>_FAIL.png`, lưu ở `$RUN/bug/`. Không ghi đè ảnh gốc trong `evidence/`.

Cách làm:
1. Lấy toạ độ khung: `locator.boundingBox()` (ảnh của runner chụp ở tỉ lệ 1:1), hoặc đo trên ảnh.
2. Viết `$RUN/bug/<ID>.mark.json` (mẫu ở đầu `annotate.mjs`) và khai vào `marks` của bug nháp. Chạy `node "$S/annotate.mjs" --spec <file> --check`: có FAIL thì sửa spec; có WARN (`[CẦN BỔ SUNG]`, thiếu nguồn) thì ghi vào báo cáo.
3. Dry-run `create` sẽ vẽ bản xem trước (mã = `Nxx`). **Claude tự mở ảnh ra xem lại** (Read file png): khung đúng chỗ, không che chữ, số khớp ghi chú, chữ không bị cắt. Sai thì sửa spec và vẽ lại.
4. Ảnh **không cần duyệt riêng**: khi `create --apply`, script vẽ lại với mã thật và tự đính kèm vào đúng issue (bug mới) hoặc comment (issue cũ). Mô tả chèn ảnh bằng `{{img:<tên file out>}}`. Ảnh gốc không đính kèm (không để ảnh gốc trong `attachments`).

## Giai đoạn 2: tạo trên Backlog (chỉ sau khi duyệt, đúng phạm vi đã duyệt)
```bash
node "$S/backlog.mjs" create --from <drafts.json> [--only N01,N03] --apply
```
Script tạo issue, vẽ ảnh bằng chứng với mã thật rồi upload và đính kèm vào issue đó, chèn ảnh vào mô tả theo format của project (markdown `![f][f]` hoặc `#image(f)`), gán parent và người xử lý, ghi `issueKey` / `url` / `result` vào lại file json. Upload lỗi thì vẫn tạo issue kèm dòng `[ẢNH CẦN ĐÍNH KÈM THỦ CÔNG: …]`. Gặp lỗi thì không thử lại quá 1 lần.
- Cập nhật file `.md` nháp: thêm mã issue thật cạnh từng Nxx.
- Ghi defect lên TestRail (nếu người dùng muốn): `node "$S/testrail.mjs" result --run <R> --tc <TC> --status FAIL --defects <KEY> --apply`.

## Báo cáo
Bảng `Nxx → issue KEY (link) | comment vào KEY | lỗi`, danh sách việc người dùng phải làm tay (đính kèm ảnh, BLOCKED cần xử lý).
