# Common của User

Luồng HTTP: `main.ts` khởi động `AppModule` → `CoreModule` đăng ký middleware, logger và exception filter → `RequestIdMiddleware` gắn `x-request-id` → guard của route (nếu có) → DTO validation → controller → service. Khi có lỗi, `GlobalExceptionFilter` giữ định dạng phản hồi và ghi log kèm request ID.

| Thư mục trong `src/common` | Trách nhiệm |
| --- | --- |
| `decorators/` | `CurrentUser` đọc `request.user`; `Authenticated` và `Roles` khai báo route cần đăng nhập hoặc vai trò. |
| `filters/` | Chuyển exception thành HTTP response và ghi log. |
| `guards/` | Kiểm tra identity theo yêu cầu của từng route. |
| `interfaces/` | Kiểu dữ liệu người dùng và request context. |
| `logging/` | Một file `logger.ts` tạo logger, adapter cho service và flush log khi ứng dụng dừng. |
| `middleware/` | Nhận hoặc tạo request ID trước khi xử lý route. |
| `security/` | Kiểm tra chữ ký và thời hạn của header do Gateway ký. |
| `utils/` | Parse identity và chuẩn hóa lỗi. |

`RolesGuard` (`common/guards/roles.guard.ts`) kiểm tra chữ ký, identity và role trước khi gán `request.user`; mọi route cần identity (kể cả `GET api/user/user/:id`) dùng chung guard này nên gọi thẳng vào User mà không có chữ ký sẽ bị 401. Các route tương thích trả profile công khai vẫn theo cấu hình guard hiện tại trong controller.

Nghiệp vụ nằm ở `modules/user`; mọi truy vấn MongoDB nằm trong `user.repository.ts` (schema ở `schemas/`), bộ nhớ đệm hồ sơ dùng `ReadCache` ở `common/utils/read-cache.ts`. Gateway tạo hồ sơ qua `POST internal/create-profile` ngay sau khi Auth đăng ký và mỗi lần đăng nhập (chỉ tạo khi chưa có), xóa qua `DELETE internal/:id` sau khi Auth xóa tài khoản. Chỉ Gateway gọi User: Auth, Chat, Todo và Workschedule không gọi sang nữa, nên các route tương thích `GET internal/:id`, `POST internal/public-batch` và `POST internal/directory-batch` đã bỏ.

Logger dùng `@nrapp/observability` trong repo Logger để xuất log và nối log theo request ID. Test đặt cạnh file được kiểm tra; chỉ tạo thư mục khi service thực sự cần.

## Kho dữ liệu

MongoDB, collection `users`: mỗi hồ sơ chỉ có `username` (cộng `createdAt`, `updatedAt`),
`_id` trùng id tài khoản ở Auth. Email và vai trò chỉ nằm ở Auth; Gateway ghép hai bên khi
một màn hình cần cả hai (`/api/user/me`, danh bạ admin). Khi khởi động, service gỡ email,
role và chỉ mục unique `email_1` mà outbox cũ để lại (`UserRepository.dropAuthCopies`); chạy
lại không đổi gì. Collection `user_profile_sync_states` của bản cũ không còn ai đọc.
