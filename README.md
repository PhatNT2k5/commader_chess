# Hỏa Tuyến 132

Cờ chiến thuật theo lượt trên 132 giao điểm. Sơn Lôi đi trước với 19 quân hổ phách trên đế góc cạnh. Thanh Triều có 19 quân xanh ngọc trên đế tròn.

![Màn hình chính](qa/title.png)

## Chơi ngay trên Windows

1. Cài Node.js 24 nếu máy chưa có. Giải nén toàn bộ tệp ZIP vào một thư mục.
2. Nhấp đúp **Choi-game.cmd**. Hoặc mở terminal trong thư mục này, chạy `node offline.mjs`, rồi truy cập http://127.0.0.1:4180/. Chỉ cần khởi chạy một lần. Nếu cổng đã được dùng bởi bản game đang chạy, mở lại địa chỉ trên.
3. Chọn **Bắt đầu ván mới**, chọn hai người hoặc một trong bốn độ khó, đồng hồ và góc nhìn. Chọn **Tổng lực** để chơi đến chiếu hết hoặc **Chiến thuật** để có thêm mục tiêu.
4. Giữ cửa sổ terminal trong khi chơi. Nhấn Ctrl+C để dừng máy chủ nội bộ.

Bản dựng trong dist không cần npm, Blender hay Internet. Không mở index.html trực tiếp vì trình duyệt cần máy chủ nội bộ để tải module, worker và GLB.

## Điều khiển

- Bấm quân, rồi bấm điểm đích. ● là di chuyển, ◇ là ăn thế chỗ, ◎ là bắn tại chỗ, × là mất máy bay và + là lên phương tiện. Dùng phím mũi tên và Enter nếu chơi bằng bàn phím. Esc để bỏ chọn.
- Chọn một chồng để đi cùng nhau hoặc tách từng quân. Dùng Hoàn tất để giữ quân chưa đi tại chỗ hoặc Hủy triển khai để bỏ các bước đang chọn.
- Kéo và cuộn để thay đổi góc nhìn. Trên sa bàn 3D có nút về góc mặc định, từ trên, ký hiệu, thời điểm và tốc độ. Bấm Bỏ qua trong hoạt cảnh để chuyển ngay tới kết quả.
- Trong Menu có tra cứu quân, 8 bài huấn luyện, cài đặt và lưu ván. Sau nước đầu có thêm Xem lại. Bản lưu nằm trong trình duyệt theo từng địa chỉ, nên cổng 4180 và 5173 có bản lưu riêng.
- Chọn Thư viện 3D hoặc truy cập /gallery để xem các mẫu, chuyển động và cảnh bị hạ. Sở chỉ huy đứng yên, không bắn.

## Phát triển

Dùng Node.js 24, chạy `npm install` rồi `npm run dev`. Nếu đã có node_modules trên máy phát triển, chỉ cần lệnh thứ hai. Trên Windows có thể dùng npm.cmd khi PowerShell chặn npm.ps1. Địa chỉ mặc định là http://127.0.0.1:5173/. Dùng /?play để vào thẳng bàn 2D.

- engine/ chứa luật thuần và sự kiện. Các quy ước nằm trong RULES_DECISIONS.md và engine/rules.config.ts.
- presentation/ hiển thị Three.js, HTML, xử lý Web Audio và Rapier. ai/ tìm nước đi trong Web Worker.
  - terrain.ts: camera nghiêng, ánh sáng, hậu kỳ bloom. scenery.ts: khung gỗ, cây, cầu. water.ts: shader nước. textures.ts: kết cấu sinh bằng code.
  - effects.ts: hệ hạt (lửa, khói, tia lửa), vệt đạn, đạn/tên lửa/bom, mảnh vỡ Rapier, rung camera. choreo.ts: biên đạo riêng từng loại quân (xoay tháp pháo, giật lùi, đường bay có nghiêng cánh, bị bắn rơi, cháy rụi). markers.ts: vòng chỉ dẫn nước đi 3D.
  - audio.ts: toàn bộ âm thanh tổng hợp bằng Web Audio (không cần file): nhạc nền, gió/chim, tiếng pháo, nổ, súng, động cơ, máy bay, âm giao diện. Âm lượng chỉnh trong Cài đặt.
  - Bản dev có thêm window.__HT132__.slow(k) để làm chậm hoạt cảnh khi kiểm tra.
- art/reference/atlas.png tổng hợp concept và nhiều góc nhìn. art/source/ có 22 bản Blender và art/renders/ chứa 88 ảnh. Game đọc public/models/.
- Dựng lại bằng Blender 5.3.1. Đặt biến BLENDER_PATH trong .env.local, ví dụ `BLENDER_PATH=C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`. Chạy `npm run models` hoặc `npm run models -- tank jet`. Lệnh ghi lại các tệp xuất, nên sao lưu nếu từng sửa tay. Để dựng ảnh bìa, chạy Blender nền với art/blender/cover.py sau khi dựng xe tăng.

## Deploy lên Vercel

Repo đã có sẵn `vercel.json`. Trên Vercel chọn **Add New → Project**, import repo này rồi bấm **Deploy**. Vercel tự chạy `npm ci` và `npm run build`, xuất ra `dist/`. Đường dẫn `/gallery` đã được chuyển về `index.html`.

## Kiểm thử

- `npm test` chạy Vitest. `npm run random` tự chơi 1.000 ván với seed 132. `npm run build` kiểm tra TypeScript strict và tạo dist.
- Khi Vite đang chạy ở 5173 và máy có Chrome, dùng `npm run qa` cho năm ván chuột và cảm ứng mô phỏng. Chạy riêng `node qa/modes.mjs`, `node qa/gallery.mjs`, `node qa/scene.mjs` và `node qa/performance.mjs`. Dùng `node qa/release.mjs` với máy chủ 4180 để kiểm tra bản dựng.
- Bản dev cung cấp window.__HT132__ với read(), load(state), moves() và move(m). Sau khi mở 3D, metrics() trả về FPS, số lệnh vẽ, tam giác, tỷ lệ hiển thị và tài nguyên GPU. Trong /gallery dùng demo(0), demo(1), demo(2) và stress(n).

Xem QA.md về phạm vi đã thử và hạn chế. Xem CREDITS.md và licenses/ về nguồn tài nguyên.

