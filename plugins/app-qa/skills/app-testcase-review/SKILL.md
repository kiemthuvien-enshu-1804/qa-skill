---
name: app-testcase-review
description: Review độc lập bộ test case webapp (TestDesign.md + TestCase.csv) dựa trên tài liệu đặc tả gốc + mockup — tự trích lại rule để tìm rule bị sót, soát từng TC theo checklist C1–C10 (coverage, đúng đặc tả, chạy lại được + nhất quán trong TC, xác định được lỗi, gộp/trùng/mâu thuẫn, priority, suy đoán, khoá truy vết, dữ liệu, tài liệu mơ hồ), xuất <M>_Review_<YYYYMMDD>.md có finding RV-xx theo mức Cao/TB/Thấp và kết luận ĐẠT/CHƯA ĐẠT. Cổng bắt buộc trước khi import TestRail. Dùng khi được yêu cầu "review test case", "soát TC", sau app-testcase hoặc sau khi sửa TC theo CR.
---

# Review test case (rule 06)

**Đọc trước:** `<docs.repo>/<docs.testing>/RULES/06_*.md` (không có thì `${CLAUDE_PLUGIN_ROOT}/templates/rules/06_TestCase_Review_Rules.md`) và rule viết TC `01_*.md`. Rule là chuẩn cho checklist, mức độ và định dạng; skill này nêu cách áp dụng.

```bash
S="${CLAUDE_PLUGIN_ROOT}/scripts"; T="<docs.repo>/<docs.testing>"
```

## 1. Review phải độc lập với người viết
Người (hoặc phiên Claude) vừa viết TC dễ bỏ qua đúng chỗ mình đã bỏ sót. Vì vậy:
- **Mặc định:** giao review cho một subagent mới (Agent tool, `general-purpose`). Prompt chỉ đưa: đường dẫn rule 06 + 01, các file đặc tả gốc (đúng commit ghi trong TestDesign), thư mục mockup `design.local`, đường dẫn CSV và TestDesign, đường dẫn file output. **Không** kèm tóm tắt hay lập luận lúc viết TC. Yêu cầu subagent làm đúng 5 bước của rule 06 (tự trích rule trước, rồi mới mở TestDesign).
- Người dùng muốn tự review / có reviewer là người → tạo file Review với Phần A–D trống kèm checklist, để họ điền.
- Không có cách nào khác ngoài tự review trong cùng phiên → vẫn làm, nhưng ghi rõ ở bảng thông tin "Reviewer: cùng phiên với người viết (không độc lập)".

## 2. Phần máy kiểm (chạy trước, đưa kết quả vào finding)
```bash
node "$S/tc_csv.mjs" check "$T/TESTCASE/<M>_TestCase.csv" --template "$T/RULES/<template>.csv" --rules <mã rule ở Phần A, cộng rule reviewer tự trích>
node "$S/tc_csv.mjs" rtm   "$T/TESTCASE/<M>_TestCase.csv" --rules <như trên>
```
FAIL của `check` → finding Cao (rule chưa có TC) hoặc TB (định dạng). WARN thiếu `Màn:/API:` → finding TB mục C8.

## 3. Phần người kiểm
Đi lần lượt C1–C10 của rule 06 cho từng TC. Mỗi finding phải có **căn cứ** (mục tài liệu + trích nguyên văn câu liên quan, màn mockup) và **đề xuất sửa cụ thể** (Expected mới, TC cần thêm, cặp TC gộp…). Không ghi finding kiểu "nên xem lại". Không tự sửa CSV.

Không coi TC là đúng vì nó "trông hợp lý" — Expected phải tìm được câu tương ứng trong tài liệu / mockup. Không tìm được: TC ngoài tài liệu → C7 (suy đoán); tài liệu có nhắc nhưng không đủ để xác định Expected → C10 (mơ hồ, đề xuất Qxx). Không gộp hai loại này với thiếu coverage (C1).

Chú ý những chỗ hay sót:
- Nhánh negative / biên chỉ có 1 phía (thiếu max+1 hoặc min-1).
- Chuyển trạng thái bị cấm có rủi ro cao chưa có TC.
- Phân quyền: role không được phép gọi thẳng API (AZ02), ID của user / tenant khác (AZ03/AZ04).
- Màn dữ liệu cá nhân / màn hoàn tất thiếu TC đổi vai giữa luồng.
- Message lấy từ tài liệu nhưng mockup ghi khác mà chưa có câu hỏi.
- TC viết theo giả định cho điểm đang có câu hỏi mở trong sổ `QA_Questions.csv` (`qa_questions.mjs pending`), hoặc câu hỏi đã trả lời mà TC chưa cập nhật.
- Cặp TC mâu thuẫn: cùng điều kiện / dữ liệu / role nhưng Expected khác nhau (thường do 2 TC viết từ 2 mục tài liệu khác nhau).
- Mâu thuẫn bên trong 1 TC: dữ liệu nhập / TD-xx ↔ Pre-Condition ↔ Expected không khớp (role, số ký tự, trạng thái bản ghi).

## 4. Xuất `TESTCASE/<M>_Review_<YYYYMMDD>.md`
Theo định dạng Phần A–D của rule 06 (Phần C chỉ liệt kê rule còn thiếu điều kiện test). Kết luận **ĐẠT** chỉ khi không còn finding **Cao** ở trạng thái Mở, và chỉ sau khi đã đi hết mọi rule (Phần A TestDesign + rule tự trích) qua C1–C10.

## 5. Vòng sửa
Người viết sửa CSV / TestDesign theo finding (dùng `app-testcase`), rồi chạy lại skill này ở **vòng 2** trên cùng file Review: giữ mã RV-xx, cập nhật Trạng thái, thêm finding mới nếu bản sửa sinh lỗi. Finding "Không sửa" phải có lý do và người quyết định (thường là `review.specOwner`).

## Cổng trước khi import TestRail
`app-testcase` chỉ chạy `testrail.mjs import-csv --apply` khi file Review mới nhất kết luận **ĐẠT**. Người dùng muốn import dù CHƯA ĐẠT thì phải nói rõ, và ghi vào bảng thông tin của file Review: "Import khi còn finding Cao: RV-xx — người quyết định, ngày".

## Báo cáo cho người dùng
Đường dẫn file Review, số finding theo mức, rule bị sót (Phần A), rule còn thiếu điều kiện test (Phần C), câu hỏi Qxx cần `specOwner` chốt, kết luận ĐẠT / CHƯA ĐẠT và các finding Cao cần sửa trước.
