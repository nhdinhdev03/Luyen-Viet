# VocaQuill Content Upgrade Progress — Summit 2 (ENT503)

> Theo dõi tiến độ nâng cấp chuyên sâu kho bài Đọc hiểu (Reading) và Luyện nghe (Listening) bám sát 10 Unit giáo trình Summit 2 – ENT503 (FPT University).

## 1. Kết quả kiểm toán dữ liệu ban đầu (Baseline Audit)

| Hạng mục | Trước nâng cấp | Đánh giá chi tiết |
| --- | --- | --- |
| Từ vựng Summit 2 (`summit-ent503.js`) | 952 mục / 10 Unit / 60 section | Đầy đủ Preview, Lesson 1–4, Review cho cả 10 Unit |
| Bài Đọc (Reading) | 60 bài (6 bài/Unit) | Ngắn (~70–86 từ, 4 câu/bài), chỉ có 1 câu Ý chính + 1 câu Bằng chứng, chưa có bộ 5–10 câu hỏi thi B2–C1, chưa phân tích đáp án nhiễu, chưa gắn `vocabIds` |
| Bài Nghe (Listening) | 60 bài (6 bài/Unit) | Ngắn (~50–68 từ, 4 dòng/bài, ~25 giây), chỉ có 1 câu Ý chính + 3 ô điền từ, chưa có bài nghe dài 1–5 phút đa giọng & bộ 5–10 câu trắc nghiệm PT/FE |
| **Chính sách bảo toàn** | **Giữ nguyên 100%** | Toàn bộ 60 bài Đọc gốc (`u01-r1`..`u10-r6`) & 60 bài Nghe gốc (`u01-l1`..`u10-l6`) được giữ nguyên làm mục **Khởi động nhanh** để không mất tiến độ người học và không phá vỡ test hiện có |

## 2. Nguồn nghiên cứu nền tảng (Global Research — đã xác minh qua Web Search)

- **Pearson – Summit 2 (3rd Edition, Joan Saslow & Allen Ascher)**: Xác minh khung 10 Unit & Grammar Scope and Sequence (Past tenses, Passive meaning/Regrets, Concessive `no matter`/Quantifiers, Cleft `What`/Gerunds-Infinitives, Real/Unreal Conditionals, `If it hadn't been for`/Indirect Speech, Articles/Subjunctive, Emphatic `do`/Negative Inversion, Future Perfect/Future Passive, Formal & Reduced Relative Clauses).
- **FPT University ENT403 & ENT503 (Studocu / FuWiki public course overviews)**: Xác minh định dạng PT1/PT2/FE: bài đọc học thuật/báo chí dài 350–650 từ kèm câu hỏi Main Idea, Detail, Inference, Vocabulary in Context, Reference, Paraphrasing, NOT/EXCEPT; bài nghe hội thoại/phỏng vấn/bài giảng tốc độ tự nhiên có bẫy tự sửa thông tin (self-correction), ý định/thái độ người nói và từ đồng nghĩa.
- **British Council LearnEnglish & Test-English (B2–C1)**: Tham khảo cấu trúc câu hỏi B2–C1, kỹ năng suy luận thái độ tác giả/người nói và thiết kế đáp án gây nhiễu hợp lý.
- *Lưu ý bản quyền*: Không sử dụng đề thi rò rỉ hay sao chép nguyên văn tài liệu có bản quyền; toàn bộ bài đọc, lời thoại và câu hỏi mới được tự biên soạn mới 100% bám sát từ vựng và chủ đề thực tế của từng Lesson trong `src/data/summit-ent503.js`.

## 3. Bảng tiến độ theo từng Unit (Cuốn chiếu Unit 1 → Unit 10)

| Unit | Chủ đề | Reading (Trước → Sau) | Listening (Trước → Sau) | Câu hỏi mới (R + L) | Validation | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| u01 | 01. Dreams and Goals | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u02 | 02. Character and Responsibility | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u03 | 03. Fears, Hardships, and Heroism | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u04 | 04. Getting Along with Others | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |
| u05 | 05. Humor | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |
| u06 | 06. Troubles While Traveling | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |
| u07 | 07. Mind Over Matter | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |
| u08 | 08. Performing at Your Best | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |
| u09 | 09. What Lies Ahead? | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |
| u10 | 10. An Interconnected World | 6 → 20 | 6 → 20 | 0 | Chưa chạy | Pending |

## 4. Nhật ký nghiên cứu & kiểm định từng Unit

### Unit 1 – 01. Dreams and Goals (`u01`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 103/106 mục từ vựng Unit 1 trong `summit-ent503.js` (97,2%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 1 Scope & Sequence (Past tenses, Present Perfect / Continuous, Career & Study Plans), BBC Learning English / VOA Learning English (portfolio careers, career switches, skills-based hiring), British Council LearnEnglish & Test-English (cấu trúc câu hỏi đọc/nghe B2–C1).
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (12 Lesson + 1 Review + 1 Unit Exam; 102 MCQs, A/B/C/D = 26/25/27/24) + 14 bài Listening chuyên sâu (12 Lesson + 1 Review + 1 Unit Exam; 102 MCQs, A/B/C/D = 26/25/25/26). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u01-r1..r6`, `u01-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u01` → 0 lỗi, 100% `evidenceQuote` & `phrases` khớp nguyên văn, 100% `vocabIds` hợp lệ.

### Unit 2 – 02. Character and Responsibility (`u02`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 94/100 mục từ vựng Unit 2 trong `summit-ent503.js` (94,0%; phủ trọn vẹn 10/10 Lesson 1, 13/13 Lesson 2, 30/30 Lesson 3, 20/20 Lesson 4, 3/3 Review + Preview).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 2 Scope & Sequence (Adjective clauses + quantifiers `two of which`/`each of whom`, Expressing regrets `should have`/`ought to have`/`if only`, Passive meaning with active forms), BBC Learning English 6 Minute English (*Can you spot a lie?*, *Giving away your fortune* / philanthropy), British Council LearnEnglish (honesty, apologies & social responsibility).
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 26/25/26/25) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 26/26/24/26). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u02-r1..r6`, `u02-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u02` → 0 lỗi (đã phát hiện và sửa 1 lệch trích dẫn `evidenceQuote` tại `u02-l2-l3-q1` trước khi chốt).

### Unit 3 – 03. Fears, Hardships, and Heroism (`u03`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 97/100 mục từ vựng Unit 3 trong `summit-ent503.js` (97,0%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 3 Scope & Sequence (Concessive clauses `no matter`, `so/such...that`, Quantifiers, Marlee Matlin & everyday heroism themes), British Council LearnEnglish (*The Fear Factor*, mental resilience), Test-English (B2 Fears & Phobias), BBC Learning English & VOA (everyday heroes & adversity).
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 26/24/27/25) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 26/26/25/25). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u03-r1..r6`, `u03-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u03` → 0 lỗi.

*(Tiếp tục cuốn chiếu Unit 4 → Unit 10)*
