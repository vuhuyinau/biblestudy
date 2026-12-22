# Lời từng nhân vật Kinh Thánh

Webapp tra cứu: chọn một nhân vật để đọc mọi lời người đó nói trong Kinh Thánh, bản dịch 1925. Lời nói được in đậm, câu chỉ có lời kể được bỏ.

- 402 nhân vật, xếp theo sách, chương, câu
- Tìm nhân vật, tìm chữ trong lời nói (gõ có dấu hay không dấu đều được)
- Đường dẫn riêng cho từng nhân vật và từng sách, ví dụ `#da-vit/loi/i-sa-mu-en`
- Chỉnh cỡ chữ, kiểu chữ; tự theo nền sáng hoặc tối của máy
- Cài lên màn hình chính và đọc được khi không có mạng

Trang chỉ gồm HTML, CSS và JavaScript, không cần cài gói hay biên dịch.

## Đưa lên GitHub Pages

1. Đưa toàn bộ thư mục này lên nhánh `main` của một repository.
2. Vào **Settings → Pages**, mục **Source** chọn **Deploy from a branch**, rồi chọn nhánh `main`, thư mục `/ (root)` và bấm **Save**.
3. Vài phút sau, trang có ở `https://<tên-tài-khoản>.github.io/<tên-repository>/`.

Với tài khoản GitHub miễn phí, repository phải để công khai thì mới dùng được Pages.

## Chạy trên máy

```sh
python3 -m http.server 8000
```

Mở <http://localhost:8000>. Mở thẳng tệp `index.html` sẽ không chạy, vì trình duyệt chặn tải dữ liệu.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `index.html`, `css/`, `js/` | Trang và mã nguồn |
| `data/nhan-vat.json` | Ai nói câu nào |
| `data/sach/01.json` … `66.json` | Lời Kinh Thánh và vị trí in đậm, chỉ tải khi cần |
| `fonts/` | Source Serif 4 và Be Vietnam Pro |
| `sw.js` | Lưu trang để đọc khi không có mạng |
| `tools/tao-sw.py` | Tạo lại `sw.js` |

Sau khi sửa bất kỳ tệp nào của trang, chạy `python3 tools/tao-sw.py` trước khi commit. Nếu không, người đã mở trang vẫn thấy bản cũ.

## Độ chính xác

Bản 1925 không có dấu ngoặc kép, nên chỗ bắt đầu và kết thúc lời nói được máy tính ra và chỉ soát tay ở các câu khó. Có thể còn chỗ lệch.

## Nguồn và giấy phép

- Lời Kinh Thánh: bản dịch 1925, lấy từ [kinhthanh.httlvn.org](https://kinhthanh.httlvn.org/?v=VI1934). [eBible.org](https://ebible.org/vie1934/copyright.htm) ghi bản này thuộc phạm vi công cộng.
- Ai nói câu nào: [Glyssen](https://github.com/sillsdev/Glyssen), © 2014-2020 SIL LSDev và Faith Comes By Hearing, giấy phép MIT (`giay-phep/Glyssen-MIT.txt`).
- Vị trí dấu ngoặc: [MACULA Quotation and Speaker Data](https://github.com/Clear-Bible/speaker-quotations), © 2023 Clear Bible, Inc., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Dữ liệu đã được xử lý lại để khớp bản 1925.
- Phông chữ: Source Serif 4 và Be Vietnam Pro, SIL Open Font License 1.1 (giấy phép trong `fonts/`).
