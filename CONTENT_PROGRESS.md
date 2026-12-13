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
| u04 | 04. Getting Along with Others | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u05 | 05. Humor | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u06 | 06. Troubles While Traveling | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u07 | 07. Mind Over Matter | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u08 | 08. Performing at Your Best | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u09 | 09. What Lies Ahead? | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| u10 | 10. An Interconnected World | 6 → 20 | 6 → 20 | 204 (102 R + 102 L) | PASS (0 lỗi) | Hoàn thành |
| **TỔNG** | **10 Units · 40 Lessons + 10 Reviews + 10 Unit Exams** | **60 → 200** | **60 → 200** | **2.040 (1.020 R + 1.020 L)** | **PASS (0 lỗi)** | **100% Hoàn thành** |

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

### Unit 4 – 04. Getting Along with Others (`u04`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 90/90 mục từ vựng Unit 4 trong `summit-ent503.js` (**100%**).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 4 Scope & Sequence (Cleft sentences `What`, Gerunds & infinitives, Shortcomings, Managing Anger & Friendship), British Council LearnEnglish / TeachingEnglish (interpersonal conflict & stories), BBC Learning English & ELLLO (managing stress/emotions & friendship).
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 27/24/26/25) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 25/26/26/25). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u04-r1..r6`, `u04-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u04` → 0 lỗi (đã sửa 1 dấu `...` trong `evidenceQuote` tại `u04-l2-l2-q4` thành trích dẫn nguyên văn).

### Unit 5 – 05. Humor (`u05`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 69/74 mục từ vựng Unit 5 trong `summit-ent503.js` (93,2%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 5 Scope & Sequence (Real/Unreal Conditionals, Direct & Indirect Speech, Laughter & Health, Theories of Humor, Practical Jokes & Limits of Humor), BBC Learning English & British Council B2–C1 psychology/happiness themes.
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 27/25/25/25) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 26/25/24/27). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u05-r1..r6`, `u05-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u05` → 0 lỗi.

### Unit 6 – 06. Troubles While Traveling (`u06`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 78/81 mục từ vựng Unit 6 trong `summit-ent503.js` (96,3%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 6 Scope & Sequence (`If it hadn't been for / If it weren't for`, Indirect Speech, Participial Adjectives, Travel Nightmares, Internet Safety & Lost/Damaged Luggage), British Council & BBC Learning English travel problems/cybersecurity themes.
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 27/25/26/24) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 25/26/26/25). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u06-r1..r6`, `u06-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u06` → 0 lỗi.

### Unit 7 – 07. Mind Over Matter (`u07`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 88/109 mục từ vựng Unit 7 trong `summit-ent503.js` (80,7%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 7 Scope & Sequence (Article usage, Subjunctive clauses, Indirect passive reporting, Optical illusions, Superstitions, Placebo/Nocebo effects & Mind idioms), British Council & BBC Learning English B2–C1 psychology/health modules.
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 27/25/25/25) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 26/26/25/25). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u07-r1..r6`, `u07-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u07` → 0 lỗi.

### Unit 8 – 08. Performing at Your Best (`u08`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 90/101 mục từ vựng Unit 8 trong `summit-ent503.js` (89,1%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 8 Scope & Sequence (Emphatic `do`, Negative inversion, Emotional Intelligence, Talents & Strengths, Multiple Intelligences, Focus & Genius), British Council & BBC Learning English B2–C1 cognition/productivity modules.
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (102 MCQs, A/B/C/D = 26/25/26/25) + 14 bài Listening chuyên sâu (102 MCQs, A/B/C/D = 26/25/25/26). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u08-r1..r6`, `u08-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u08` → 0 lỗi (đã sửa 2 dấu chấm thừa cuối `evidenceQuote` tại `u08-l4-l3-q1` & `q9`).

### Unit 9 – 09. What Lies Ahead? (`u09`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 88/94 mục từ vựng Unit 9 trong `summit-ent503.js` (93,6%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 9 Scope & Sequence (Future perfect & future perfect continuous, Future & future perfect passive, Feasibility of Technology, Medical Tech/VR/Nanotech, Climate/Renewable Energy & Demographics), British Council & BBC Learning English B2–C1 future trends/environment modules.
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (~5.474 từ, 102 MCQs) + 14 bài Listening chuyên sâu (~4.649 từ, 102 MCQs). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u09-r1..r6`, `u09-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u09` → 0 lỗi (đã sửa 6 dấu chấm thừa cuối trích dẫn `evidenceQuote` trong `listening/bank/u09/review-exam.js`).

### Unit 10 – 10. An Interconnected World (`u10`) — Hoàn thành (PASS 0 lỗi)
- **Từ vựng tích hợp**: 90/97 mục từ vựng Unit 10 trong `summit-ent503.js` (92,8%).
- **Nguồn nghiên cứu đã tham khảo**: Pearson Summit 2 Unit 10 Scope & Sequence (Formal/informal relative clauses, Reduced relative clauses, Separable/inseparable phrasal verbs, Global English/Lingua Franca, Global News, Imports vs Domestic Products, Globalization & Culture Shock), British Council & BBC Learning English B2–C1 global issues/culture modules.
- **Nội dung bổ sung**: 14 bài Reading chuyên sâu (~5.135 từ, 102 MCQs) + 14 bài Listening chuyên sâu (~4.685 từ, 102 MCQs). Giữ nguyên 6 bài Đọc + 6 bài Nghe gốc (`u10-r1..r6`, `u10-l1..l6`).
- **Kiểm định**: `node scripts/validate-content.mjs --unit u10` → 0 lỗi (đã chuẩn hóa độ dài 4 bài đọc sát biên `u10-l1-r2`, `u10-l2-r3`, `u10-l4-r2`, `u10-l4-r3`, sửa cụm từ chia động từ `"lives up to expectations"` tại `u10-exam-r1` và sửa 4 trích dẫn `evidenceQuote` khớp nguyên văn).

---

## 5. Tổng kết toàn hệ thống (10/10 Unit — Hoàn thành 100%)
- **Reading**: 60 bài gốc (Khởi động nhanh) + **140 bài chuyên sâu mới** (120 Lesson + 10 Review + 10 Đề tổng hợp Unit) = **200 bài Reading** (~55.437 từ bài đọc mới, **1.020 câu hỏi trắc nghiệm A/B/C/D**, phân bố đáp án `266 / 247 / 258 / 249`).
- **Listening**: 60 bài gốc (Khởi động nhanh) + **140 bài chuyên sâu mới** (120 Lesson + 10 Review + 10 Đề tổng hợp Unit) = **200 bài Listening** (~48.771 từ lời thoại đa giọng kèm dịch tiếng Việt, **1.020 câu hỏi trắc nghiệm A/B/C/D**, phân bố đáp án `256 / 257 / 250 / 257`).
- **Tổng câu hỏi chuyên sâu mới**: **2.040 câu hỏi A/B/C/D** (100% có giải thích tiếng Việt, phân tích cả 4 phương án A/B/C/D, dẫn chứng nguyên văn khớp đoạn/dòng, từ khóa paraphrase).
- **Tổng từ vựng Summit 2 ENT503 tích hợp bằng ID**: **887 / 952 mục (93,2%)** xác thực đối chiếu 100% với `src/data/summit-ent503.js`.
- **Tối ưu hiệu năng**: Tách dữ liệu theo từng Unit và từng Lesson, tải lười (lazy-load) từng Unit on-demand qua Vite dynamic `import()`, `/progress` chỉ dùng manifest nhẹ (`manifest.js`).
