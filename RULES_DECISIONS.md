# Quy ước luật
Các tham số nằm trong engine/rules.config.ts. Ký hiệu nội bộ K I E D T P A R F S H lần lượt là tư lệnh, bộ binh, công binh, dân quân, xe tăng, pháo binh, cao xạ, tên lửa, máy bay, tàu và sở chỉ huy.

- Chỉ xét từng giao điểm trên đường thẳng hoặc đường chéo. Ngầm là đoạn dọc, không cho đi chéo qua ngầm.
- Trên đường bay, một vùng duy nhất kéo dài đến đích cho phép đánh trúng mục tiêu rồi mất máy bay. Nếu có hai vùng ngay tại đích thì máy bay rơi trước khi trúng. Khi ném bom, chỉ xét lượt đi và vị trí đậu cuối lượt. Máy bay đang nằm trong khoang tàu không trực tiếp chịu phòng không.
- Không xếp lồng nhiều phương tiện có khách. Công binh nhận khách ngay trên bờ, chỉ chở qua đúng đoạn dọc. Khi tách chồng, mỗi bước phải để lại chồng hợp lệ và tư lệnh an toàn. Nếu di chuyển phương tiện khỏi biển thì nên triển khai người trước.
- Tư lệnh ngồi trong chồng vẫn có thể bị chiếu qua quân chở. Khi trú trong sở, áp dụng miễn trừ theo loại quân tấn công. Ván kết thúc bằng chiếu hết, không cho bấm ăn tư lệnh.
- Phong anh hùng sau khi đi. Xét khả năng quân cuối đối phương được phong khi kiểm tra an toàn. Tên lửa anh hùng đi chéo hai bước.
- Tính lặp thế theo bố trí, thứ tự trong chồng, phe đến lượt và trạng thái anh hùng. Mất quân do phòng không cũng làm lại bộ đếm hòa. Mọi quân mất tính vào mục tiêu chiến thuật.

