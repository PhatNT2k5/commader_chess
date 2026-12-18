# Báo cáo thử nghiệm Hỏa Tuyến 132

Đo ngày 18/12/2026 trên máy phát triển Windows với Node.js 24.12 và Chrome qua Playwright. Các kết quả hiệu năng chỉ áp dụng cho lần chạy này.

## Chức năng

- TypeScript strict và Vite build thành công. Vite cảnh báo gói 3D tải theo nhu cầu lớn hơn 500 kB. Từ trang chủ tới trận 3D, bản dựng nội bộ ghi nhận tổng transferSize của tài nguyên là 18.405.725 byte.
- 24 bài Vitest qua. 1.000 ván tự chơi, 185.966 lượt với seed 132. Mỗi lượt kiểm tra số quân, tư lệnh, chồng, địa hình, an toàn tư lệnh và hoàn tác. So sánh trạng thái không gồm nội dung từng chuỗi lịch sử, có kiểm tra độ dài lịch sử.
- 499 ván thắng theo mục tiêu, 10 ván chiếu hết, 487 ván hòa do 50 nước mỗi bên và 4 ván hòa hết nước. Hòa lặp thế có kiểm thử riêng.
- Năm ván Chiến thuật bằng Playwright kết thúc sau 32, 14, 24, 17 và 17 lượt. Ba ván chuột và hai ván cảm ứng mô phỏng. Hai ván dùng sa bàn 3D tắt phim. So khớp với engine từng lượt, không có lỗi console.
- Đã kiểm tra tám bài học, máy ở mức đầu, lưu, đi lại, khôi phục, xem lại, cài đặt, bỏ qua và chở máy bay. Gallery đã nạp đủ 22 mẫu, kiểm tra hướng, kích thước, số tam giác và bản đồ PBR của vật liệu faction. Thử chuyển động theo loại quân.

## Đo tại cửa sổ 1920 × 1080

| Cảnh | Kết quả |
|---|---|
| Bàn đầy đủ, năm mẫu một giây | 170, 180, 180, 180, 180 FPS |
| Lượt vẽ và số tam giác do Three.js báo | 248 và 391.467 |
| Bốn cảnh xe tăng ăn quân, thời đoạn 1,15–2,25 giây mỗi cảnh | 144, 154, 154, 155 FPS |
| Thư viện, sau 25 vụ nổ làm nóng rồi thêm 100 lần tăng tốc | 481 geometry và 12 texture ở cả năm lần đo |
| JS heap sau thu gom rác | 41.871.682 lên 41.912.786 byte, tăng 41.104 byte |

FPS được lấy theo requestAnimationFrame, toàn bộ cửa sổ bao gồm cả giao diện HTML. Canvas sa bàn chỉ chiếm phần giữa. Không suy rộng sang tablet hoặc phần cứng khác. Số tài nguyên GPU ổn định, chưa thể kết luận không rò bộ nhớ từ phép thử ngắn này.

## Hạn chế

- Dùng WebGL2. Chưa kiểm tra WebGPU và Android thật. Chưa xác minh cài mới trực tuyến vì truy cập npm registry bị chặn. Máy hiện dùng các phiên bản đã có cục bộ và đã kiểm tra npm ci ở chế độ dry-run ngoại tuyến.
- AI xét nước đơn khi tách chồng, chưa tìm mọi tổ hợp triển khai nhiều quân. Bài test ngẫu nhiên cũng không bao quát mọi chuỗi triển khai hoặc mọi tương tác luật.
- Mô hình và hiệu ứng cách điệu. Một số chuyển động dùng chung, quân chở hiển thị thu nhỏ. Chưa có đủ chi tiết như xe kéo riêng cho pháo, gãy thân tàu, vỏ đạn bay, sóng xung kích làm méo hình và radio. Vật liệu sơn dùng bản đồ tạo trong Blender, chưa bake AO riêng theo từng bề mặt toàn mô hình.
- Chưa kiểm chứng giới hạn thời gian chính xác ở cả bốn mức máy, độ trễ cảm ứng thiết bị thật hay cân bằng đối kháng dài hạn.

