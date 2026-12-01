# Cơ chế hoạt động của app

Tài liệu này giải thích app tính toán như thế nào: thời gian học, chuỗi ngày, lịch ôn, điểm, lộ trình, thống kê, đồng bộ. Tên file ở cuối mỗi mục là chỗ để sửa.

## 1. Thời gian học

Đồng hồ **chỉ chạy khi đang ở trong một hoạt động học**:

| Có tính giờ | Không tính giờ |
|---|---|
| Học thẻ, học từ mới của bài, ôn thẻ | Trang Hôm nay, danh sách bài, trang chi tiết bài (cả phần ngữ pháp và MP3 trên trang đó) |
| Luyện tập của bài, luyện nhớ & viết, kiểm tra | Mục Cơ bản (pinyin, bộ thủ, nét) |
| Luyện kỹ năng (kể cả Học với hình ảnh, Luyện dịch) | Trang Thẻ, Thống kê, Cài đặt |
| Trò chơi, đọc bài khóa / bài đọc | |

Quy tắc:

1. Tab bị ẩn, khóa màn hình hoặc chuyển app khác thì dừng ngay. Quay lại thì chạy tiếp.
2. Không chạm, bấm, gõ, cuộn quá **2 phút** thì dừng, và chỉ tính **đến lần tương tác cuối**. Ví dụ bấm lần cuối lúc 10:05 rồi để máy đó đến 10:20: chỉ tính đến 10:05. Vì vậy nghe một bài dài mà không chạm màn hình sẽ bị tính thiếu.
3. Tự lưu mỗi **30 giây** và khi ẩn tab, nên tắt đột ngột mất nhiều nhất khoảng 30 giây.
4. Buổi dưới **1 giây** không được lưu.
5. Buổi qua nửa đêm tính trọn vào **ngày bắt đầu**.

Các mốc: *hôm nay* từ 0 giờ theo giờ máy; *7 ngày* và *30 ngày* gồm cả hôm nay. "Tuần này" ở trang Hôm nay dùng tổng 7 ngày gần nhất, còn hàng ngày T2–CN là tuần theo lịch.

Vòng mục tiêu = phút hôm nay ÷ mục tiêu phút mỗi ngày (mặc định 20, đổi trong Cài đặt).

→ `src/core/timer.js`, `src/core/stats.js`, `startTracking` trong `src/app.js`

## 2. Chuỗi ngày (streak)

- Một ngày được tính khi có ít nhất một buổi học đã lưu (từ 1 giây). Không cần đạt mục tiêu phút.
- Hôm nay chưa học thì chuỗi vẫn giữ đến hết ngày. Bỏ trọn một ngày thì về 0.

→ `streak()` trong `src/core/stats.js`

## 3. Thẻ và lịch ôn

Dùng thuật toán lặp lại ngắt quãng, biến thể của SM-2. Mỗi thẻ có *khoảng ôn* (ngày) và *hệ số dễ* (bắt đầu 2,5, thấp nhất 1,3).

| Bấm | Kết quả |
|---|---|
| **Chưa nhớ** | Khoảng ôn về 1 ngày, hệ số dễ giảm mạnh, hiện lại sau 3 thẻ trong cùng buổi (tối đa 2 lần) |
| **Đã nhớ** | Lần 1: 1 ngày → lần 2: 6 ngày → sau đó = khoảng cũ × hệ số dễ |
| **Đã thuộc** | Khoảng ôn ít nhất 21 ngày |
| **Quay lại** | Hoàn tác lần chấm trước |
| **Bỏ qua** | Không ghi gì |

Trạng thái: *Chưa học* (chưa chấm lần nào) → *Đang học* → *Đã thuộc* (khoảng ôn ≥ 21 ngày). Thẻ đã thuộc vẫn quay lại ôn theo lịch, và sai thì về lại *Đang học*.

Hoạt động khác ảnh hưởng đến lịch ôn:

- **Luyện kỹ năng, trò chơi, luyện nhớ & viết**: tác động bằng một nửa, và chỉ với từ đã học qua thẻ.
- **Luyện tập và kiểm tra của bài**: không đổi khoảng ôn.
- Từ làm sai trong luyện kỹ năng, luyện nhớ & viết, luyện tập, kiểm tra được đưa vào hàng **đến hạn ngay**.
- **Tập viết theo mẫu**: chỉ ghi lượt.

→ `src/core/srs.js`, `recordReview` trong `src/db/repo.js`

## 4. Từ mới mỗi ngày

- Mặc định 10 từ/ngày, đã trừ số từ học hôm nay. Thứ tự: từ bạn lưu khi đọc → từ của bài đang học → các bài sau.
- Bấm **Học từ mới** trong một bài thì học **hết từ còn lại của bài đó**, không theo giới hạn này.
- Buổi "Học thẻ" chứa tối đa 40 thẻ ôn, cứ 5 thẻ ôn chèn 1 từ mới, thêm vài câu bài tập và một trò chơi, không vượt 120% mục tiêu phút.

→ `src/core/planner.js`, `newCardQueue` trong `src/core/lessons.js`

## 5. Một bài học

| Bước | Xong khi |
|---|---|
| Học từ mới | Mọi từ đã chấm ít nhất 1 lần |
| Học với hình ảnh | Điểm cao nhất ≥ ngưỡng (hiện khi bài có từ 4 từ có hình) |
| Luyện nhớ & viết | ≥ 70% |
| Bài khóa | Đọc đến câu cuối |
| Hỏi đáp | ≥ ngưỡng |
| Ngữ pháp | Đánh dấu "Đã hiểu" mọi điểm |
| Luyện dịch | ≥ ngưỡng (hiện khi bài có từ 2 câu phù hợp) |
| Luyện tập | ≥ ngưỡng |
| **Kiểm tra cuối bài** | ≥ ngưỡng → **hoàn thành bài** |

- Ngưỡng mặc định **70%**. Chỉ bài kiểm tra quyết định một bài hoàn thành; các bước khác là luyện thêm.
- Đề kiểm tra: tối đa 10 câu từ vựng + 3 câu bài tập + 4 câu bài khóa, chấm ở cuối.
- Điểm luôn giữ **lần cao nhất**.
- Trong lúc luyện, câu làm lại không đổi điểm: chỉ lần đầu được tính.
- Thoát giữa chừng thì làm tiếp được trong 14 ngày (lưu trên máy đó).

→ `src/core/lessons.js`, `src/core/lessontest.js`, `src/features/lessons/lessons.js`

## 6. Học với hình ảnh

- 494 trên 734 từ khác nhau có hình. Từ trừu tượng (trợ từ, phó từ…) không có hình.
- Dạng câu: nhìn hình chọn chữ, chọn hình đúng, nghe và chọn hình, nhìn hình viết chữ, nhìn hình và nói, nhìn hình đặt câu, nhìn chuỗi hình ghép câu, chọn câu hợp với tranh bài học.
- Hình còn hiện ở mặt sau thẻ, thẻ xem từ mới và danh sách từ của bài.
- Các phương án sai lấy từ trong phạm vi đang luyện trước, và tránh hình giống nhau hoặc từ gần nghĩa.
- Thêm hoặc đổi hình: sửa `scripts/pictures-map.txt` rồi chạy `node scripts/build-pictures.js <icons.json>` (lấy `icons.json` trong gói npm `@iconify-json/fluent-emoji-flat`).

→ `src/core/pictures.js`, `src/features/pictures/`

## 7. Luyện dịch (viết vào ô)

- Cho câu tiếng Việt, viết tay từng chữ vào ô, hoặc gõ bàn phím.
- Câu lấy từ ví dụ ngữ pháp, bài khóa và câu sách bài tập, dài 3–14 chữ, mỗi lượt 8 câu. Nếu câu dùng một điểm ngữ pháp của bài thì có ô ngữ pháp mở ra xem.
- **Viết tay**: một chữ đúng khi máy nhận ra đúng chữ và giống mẫu ≥ 70%; chữ đã xem gợi ý không tính. Câu đạt khi đúng ≥ 80% số chữ.
- **Gõ**: so từng chữ với đáp án, bỏ qua dấu câu, đạt khi giống ≥ 80%. App chỉ so với một đáp án, nên cách nói khác mà đúng vẫn có thể bị chấm sai.

→ `src/core/translate-set.js`, `src/features/exercises/boxes.js`

## 8. Lộ trình gợi ý

Chọn **kiểu học** và **thời lượng** (10, 20, 30, 45 phút):

| Kiểu | Nội dung |
|---|---|
| Kết hợp | Thẻ đến hạn + bước tiếp của bài (khoảng 55% thời gian còn lại) + kỹ năng yếu |
| Theo bài | Thẻ đến hạn + các bước của bài, hết bài thì sang bài kế |
| Kỹ năng yếu | Thẻ đến hạn + kỹ năng xếp từ yếu nhất |
| Nghe – nói | Thẻ đến hạn + hình ảnh, nghe, nói, hỏi đáp, thanh điệu… |
| Đọc – viết | Thẻ đến hạn + đọc, viết chữ, luyện dịch, ghép câu… |

- Thẻ đến hạn chiếm nhiều nhất khoảng 1/3 thời lượng. Còn dư vài phút thì thêm trò chơi.
- **Kỹ năng yếu**: tỷ lệ đúng 30 ngày gần nhất, trừ thêm 3 điểm % cho mỗi ngày chưa luyện (tối đa 7 ngày). Kỹ năng chưa luyện tính như 55%. Kỹ năng đã luyện hôm nay xếp sau.
- Phút ghi ở mỗi bước là **ước tính**, không phải thời gian thật của bạn. Tổng các bước bằng số phút đã chọn; phút lẻ được chia vào các bước. Bài nhiều từ mà chọn thời lượng ngắn thì học trước một phần từ.
- Lộ trình giữ nguyên trong ngày, sang ngày mới tự lập lại. Đổi kiểu hoặc thời lượng thì các bước **đã xong được giữ** và trừ vào số phút mới, chỉ phần chưa làm được lập lại. “Thêm một lượt” thêm trọn số phút đã chọn. Nút ↻ đổi một kỹ năng.
- Bước tự đánh dấu xong theo dữ liệu học thật. Riêng bước của bài được tính xong khi **đã làm** (không cần đạt ngưỡng), trừ kiểm tra thì phải đạt.

→ `src/core/roadmap.js`, `src/features/today/today.js`

## 9. Chọn câu không lặp

- Từ và câu **lâu chưa gặp** được ưu tiên, chưa gặp bao giờ đứng đầu. Có thêm ngẫu nhiên để không đoán trước được.
- Từ đến hạn ôn và từ vừa học được cộng điểm ưu tiên.
- Dữ liệu này lưu riêng trên từng máy, không đồng bộ.

→ `src/core/variety.js`

## 10. Thống kê

- **Nhớ đúng** = câu trả lời đúng (điểm ≥ 3 trên thang 0–5). Tỷ lệ = số lượt đúng ÷ tổng lượt.
- Một câu gắn với nhiều từ (như nối cặp) ghi mỗi từ một lượt.
- **Khả năng ghi nhớ**: gộp mọi lượt từ trước đến nay theo kỹ năng. Xanh từ 80%, đỏ dưới 50%.
- **Tỷ lệ nhớ đúng**: 4 khối 7 ngày, khối cuối kết thúc hôm nay.
- **Lịch 5 tuần**: 4 mức màu theo số phút trong ngày: dưới 6, dưới 16, dưới 31, từ 31.

→ `src/core/stats.js`, `src/features/stats/stats.js`

## 11. Chấm nói và viết

- **Nói**: giữ nút micro để nói, thả ra là chấm (chạm nhanh thì bật, chạm lần nữa thì dừng). Đúng khi trùng ≥ 70% số chữ theo thứ tự, hoặc trùng ≥ 70% số âm (pinyin có thanh) vì máy hay ghi chữ đồng âm. Máy tự đoán chữ theo ngữ cảnh nên **không đánh giá chính xác từng thanh điệu**. Nhận dạng cần mạng. Máy không hỗ trợ (thường gặp ở app đã cài trên iPhone) thì ghi âm để nghe lại và tự đánh giá.
- **Viết chữ**, hai bước:
  1. *Nhận dạng*: nét viết được so với 3758 chữ ngay trên máy, không cần mạng. Nhận ra chữ khác, hoặc không rõ chữ gì, thì tính là sai dù % cao.
  2. *Độ giống*: đúng chữ rồi mới xét hình dáng so với mẫu, đạt từ 70%.

  Không bắt buộc đúng thứ tự nét; số nét khác mẫu thì hiện để biết. Xem gợi ý thì tính là chưa nhớ. Luyện dịch và trang tập viết cũng áp dụng bước nhận dạng.
- **Viết câu**: so từng chữ, đạt ≥ 80%.
- **Đặt câu**: kiểm tra có dùng từ và đủ dài, kèm bản dịch máy để tự đối chiếu. Không chấm ngữ pháp.

→ `src/core/ink.js`, `src/core/practice.js`, `src/ui/mic.js`, `src/features/exercises/handwriting.js`

## 12. Phát tiếng

- **iPhone, iPad và máy không có giọng tiếng Trung**: phát file tiếng đóng sẵn (từ vựng, câu bài khóa, ví dụ, bài đọc; câu hội thoại có thêm giọng nam). Câu không có file thì dùng giọng của máy, rồi đến giọng trực tuyến.
- **Máy khác**: dùng giọng của máy; nếu không phát được sau 3 giây thì dùng file có sẵn hoặc giọng trực tuyến.
- File tải khi nghe lần đầu rồi lưu lại, sau đó nghe được khi mất mạng.
- **Cài đặt → Thử tiếng** phát 你好 và cho biết đang dùng nguồn nào.
- Thêm từ hoặc câu mới: `node scripts/voice-list.js voice.json` rồi `python scripts/build-voice.py …` (hướng dẫn ở đầu file), cuối cùng `node scripts/voice-index.js`.

→ `src/ui/speech.js`, `public/voice/`

## 13. Nhắc học

- App đang mở: đến giờ nhắc mà hôm nay chưa học quá 30 giây thì hiện thông báo.
- Đã đăng nhập và bật nhắc: máy chủ kiểm tra mỗi 15 phút, gửi tối đa 1 thông báo mỗi ngày kể cả khi đóng app.

→ `src/reminder.js`, `worker/src/push.js`

## 14. Lưu trữ và đồng bộ

- Dữ liệu nằm **trên máy** (IndexedDB), không đăng nhập vẫn học và học offline được.
- Đăng nhập (mật khẩu hoặc Google): tự đồng bộ khi mở app, khi ẩn tab và mỗi phút.
- Học trên hai máy thì gộp: thẻ lấy lần ôn mới hơn; điểm bài lấy điểm cao nhất; buổi học và lượt ôn cộng dồn không trùng; cài đặt lấy bản sửa sau.
- Không đồng bộ: bài đang làm dở và danh sách đã gặp (mục 9).
- Mật khẩu chỉ lưu dạng băm. Với Google, máy chủ chỉ lưu mã định danh Google và một tên hiển thị lấy từ phần trước @ của email.
- Nội dung bài tự cập nhật khi app có bản mới, tiến độ giữ nguyên.

→ `src/sync.js`, `src/core/syncmerge.js`, `worker/src/`
