---
name: app-spec-review
description: Review tài liệu đặc tả webapp trước khi viết test case (static testing) — đọc hết các mục đặc tả trên git + mockup Claude Design + tài liệu liên quan (danh sách message, thiết kế API/DB, nhật ký thay đổi CH-xxx, Q&A cũ), tìm điểm mơ hồ / thiếu / mâu thuẫn / tài liệu ≠ mockup / không kiểm được / không truy vết được / CR chưa cập nhật, rồi soạn câu hỏi QA theo rule 09 (trích nguyên văn, câu đóng có phương án, ảnh hưởng, ưu tiên + hạn, ngôn ngữ theo review.questionLanguage) → <M>_SpecReview_<YYYYMMDD>.md + sổ câu hỏi chung TESTCASE/QA_Questions.csv → DỪNG chờ duyệt trước khi gửi. Cũng dùng để ghi nhận câu trả lời và theo dõi câu hỏi còn mở. Dùng khi được yêu cầu "review tài liệu / spec / đặc tả", "tìm điểm mơ hồ / mâu thuẫn", "soạn câu hỏi QA / Q&A", "câu hỏi nào còn mở", "nhập câu trả lời của khách".
---

# Review tài liệu đặc tả + câu hỏi QA (rule 09)

**Đọc trước:** `<docs.repo>/<docs.testing>/RULES/09_*.md`. Nếu dự án không có thì đọc `${CLAUDE_PLUGIN_ROOT}/templates/rules/09_QA_Question_Rules.md`. Rule là chuẩn cho 7 loại vấn đề, cấu trúc câu hỏi, nguyên tắc viết, cách xử lý khi chờ trả lời, mã và trạng thái câu hỏi; skill này nêu cách áp dụng.

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"; Q="$T/TESTCASE/QA_Questions.csv"
node "$S/qa_questions.mjs" init "$Q"      # lần đầu của dự án; đã có thì không ghi đè
```

Bước này chạy **trước** `app-testcase`: câu hỏi gửi sớm thì BA sửa tài liệu rẻ hơn, và TC không phải viết lại.

## 1. Thu thập đầu vào (hỏi người dùng những mục còn thiếu, đừng đoán)
- **Phạm vi**: module `<M>`, chức năng, các file / mục đặc tả trong `docs.specDirs`. Ghi commit từng file: `git -C <docs.repo> log -1 --format="%h %ad" -- <file>`.
- **Mockup**: bản export `design.local` của các màn liên quan. Không đọc được → ghi ở Phần C, không đoán.
- **Tài liệu liên quan** (tìm trong repo docs, có gì dùng nấy): danh sách message, thiết kế API / DB, bảng tên màn, nhật ký thay đổi CH-xxx, Q&A cũ, rule chung của dự án.
- **Câu hỏi đã có**: `node "$S/qa_questions.mjs" list "$Q" --module <M>` và cả `--module COM`, để dùng lại, không hỏi trùng.
- **Ngôn ngữ gửi**: `review.questionLanguage` trong `qa-config.json` (`ja` / `vi` / `vi+ja`); chưa có thì hỏi người dùng.

## 2. Review theo rule 09
Làm đúng 5 bước REVIEW TÀI LIỆU của rule: phạm vi → đọc hết từng mục theo 7 loại (AMB / MISS / CONF / MOCK / UNTEST / TRACE / STALE) → đối chiếu chéo đặc tả ↔ mockup / message / API / DB / CH-xxx / Q&A → dùng lại câu đã có hoặc soạn câu mới → tự kiểm.

Áp dụng:
- Đọc **hết** mục trong phạm vi, kể cả bảng, chú thích, ảnh chụp trong tài liệu. Mục quá dài thì chia nhiều lượt, không bỏ đoạn.
- Mỗi phát hiện phải có **trích nguyên văn** đúng commit đã ghi. Không trích được thì không phải phát hiện (trừ MISS: ghi các mục đã tìm).
- Với mỗi màn: đối chiếu từng field / nút / message / điều kiện hiển thị giữa đặc tả và mockup → MOCK.
- Với mỗi CH-xxx sau commit tài liệu: nội dung đã vào đặc tả chưa → STALE.
- Các điểm hay sót (MISS): hành vi khi lỗi / timeout / mất mạng, biên và độ dài, empty / loading, phân quyền từng role, thứ tự sắp xếp và phân trang, múi giờ / định dạng ngày, gửi trùng / đồng thời, dữ liệu bị xoá / sửa giữa chừng, giới hạn số lượng, thông báo (mail) gửi khi nào và cho ai.
- Ưu tiên theo mục 2.7 của rule (Cao = chặn luồng chính / rule tiền, quyền, dữ liệu, bảo mật).
- Không biến điểm chính tả / văn phong thành câu hỏi; ghi ở Phần A với "Không hỏi: chính tả".

## 3. Đầu ra
- `TESTCASE/<M>_SpecReview_<YYYYMMDD>.md`: bảng thông tin + Phần A–D theo định dạng của rule 09. Trả lời 7 câu CHECKLIST TỰ KIỂM ở cuối file.
- Câu hỏi mới → thêm vào `QA_Questions.csv` với **Trạng thái = Nháp**, Nguồn = `app-spec-review <M>_SpecReview_<YYYYMMDD>`, Người hỏi = người dùng hiện tại (tên, không email). Lấy mã bằng `node "$S/qa_questions.mjs" next "$Q" --module <M> --n <số câu>`. Ghi file bằng script Node dùng `parseCsv` / `toCsv` của `${CLAUDE_PLUGIN_ROOT}/scripts/lib.mjs` (giữ nguyên các dòng cũ).
- Kiểm: `node "$S/qa_questions.mjs" check "$Q"`. Có FAIL thì sửa rồi chạy lại. WARN "chưa có phương án" → viết lại thành câu đóng nếu được.

## 4. DỪNG chờ duyệt, rồi gửi
Gửi người dùng: đường dẫn file SpecReview, số phát hiện theo loại / ưu tiên, danh sách câu hỏi Nháp (Cao trước), các mục chưa review được. Chờ "Duyệt" hoặc yêu cầu sửa.

Sau khi duyệt:
- Xuất bảng gửi: `node "$S/qa_questions.mjs" export "$Q" --status Nháp --module <M> --out "$T/TESTCASE/<M>_Questions_<YYYYMMDD>.md"`. Bảng này không có cột nội bộ (Loại, Ảnh hưởng, Rxx).
- Skill **không tự gửi** cho khách / BA (Backlog, chat, mail). Người dùng gửi; khi họ báo đã gửi: `node "$S/qa_questions.mjs" set "$Q" --id <các mã> --status "Đã gửi"`.

## 5. Nhận câu trả lời
Người dùng dán câu trả lời (hoặc link Backlog / chat / biên bản):
1. Ghi **nguyên văn**: `node "$S/qa_questions.mjs" set "$Q" --id Q-<M>-nn --status "Đã trả lời" --answer "<nguyên văn hoặc link>" --by "<người trả lời>"`. Câu trả lời vẫn mơ hồ → câu hỏi mới tham chiếu câu cũ (rule 09 mục 5).
2. Câu trả lời đổi đặc tả mà tài liệu chưa sửa → `--doc "Chưa"` và nhắc `review.specOwner` sửa tài liệu.
3. `node "$S/qa_questions.mjs" pending "$Q" "$T"/TESTCASE/*_TestCase.csv "$T"/TESTCASE/*_CodeBased_TestCase.csv "$T"/TESTCASE/*_TestDesign.md` → TC / TestDesign đang chờ câu đã trả lời → `app-impact` (đầu vào "Qxx được chốt"). TC chưa viết vì chờ câu hỏi (Phần B TestDesign, cột "Điều kiện test chờ") → `app-testcase` thêm TC.
4. Đã cập nhật xong TC / TestDesign → `set --status Đóng --doc "<commit / CH-xxx | Chưa>"`.

## Theo dõi
- Câu còn mở: `node "$S/qa_questions.mjs" list "$Q" --status Nháp,"Đã gửi"`; quá hạn: thêm `--overdue`.
- Thống kê cho báo cáo: `node "$S/qa_questions.mjs" stats "$Q"`.
- Câu Cao quá hạn → báo người dùng kèm rủi ro: rule / TC nào chưa viết hoặc chưa chạy được.

## Báo cáo cho người dùng
Đường dẫn SpecReview + bảng gửi, số phát hiện theo loại và ưu tiên, số câu mới / dùng lại, các câu Cao (đang chặn rule / màn nào), mục chưa review được, các câu đang quá hạn.
