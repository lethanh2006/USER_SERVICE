# User: giải thích từng file

Tài liệu này đi qua từng file trong repo `user`: file đó làm gì, ai gọi nó và vì sao nó có mặt. `COMMON.md` tóm tắt luồng request; đây là bản chi tiết theo file.

Các file khung Nest (`main.ts`, `core/`, `database/`, phần lớn `common/`, `modules/health/`) là bản sao của `todo`. Phần giải thích đầy đủ, kèm thuật ngữ, nằm ở [`todo/FILES.md`](../todo/FILES.md); ở đây chỉ ghi điểm khác.

## 1. Service này làm gì

- Giữ hồ sơ hiển thị của người dùng. Mỗi hồ sơ chỉ có `username` (cộng `createdAt`, `updatedAt`), và `_id` trùng id tài khoản bên Auth.
- Email và vai trò không nằm ở đây mà ở Auth. Gateway ghép hai bên khi một màn hình cần cả hai (`/api/user/me`, danh bạ admin).
- Cung cấp danh bạ (id và tên) để Gateway ghép tên người vào dữ liệu của todo, chat, workschedule, và để Gateway kiểm tra một người có tồn tại không (người được giao việc, người nhận tin nhắn).
- Chạy ở cổng 5000. Dữ liệu: MongoDB, database `nrapp`, collection `users`.
- Chỉ Gateway gọi User. User không gọi service nào.

| Gateway gọi User | Khi nào |
| --- | --- |
| `POST /api/user/internal/create-profile` | Sau khi Auth đăng ký tài khoản, sau mỗi lần đăng nhập OTP hoặc Google (chỉ tạo khi chưa có). Gateway ký request thay tài khoản đó. |
| `DELETE /api/user/internal/:id` | Sau khi Auth xoá tài khoản (người dùng tự xoá hoặc admin xoá). |
| `GET /api/user/me` | Client mở hồ sơ của mình; Gateway thêm `email`, `role` từ token. |
| `POST /api/user/update/user` | Client đổi tên. |
| `GET /api/user/user/all` | Danh bạ; Gateway cũng dùng để ghép tên vào dữ liệu service khác. |
| `GET /api/user/user/:id` | Gateway kiểm tra người được giao việc hoặc người nhận tin nhắn có hồ sơ không. |
| `GET /api/user/internal/admin/:id` | Admin xem một người; Gateway gọi song song với Auth rồi ghép. |

## 2. Thuật ngữ riêng

| Từ | Nghĩa |
| --- | --- |
| Upsert | "Cập nhật, nếu chưa có thì tạo": một lệnh Mongo vừa tìm vừa tạo khi không thấy. |
| `$setOnInsert` | Trường chỉ được ghi khi upsert tạo document mới; document đã có thì giữ nguyên. |
| Projection, `select` | Chỉ lấy một số trường từ DB (ở đây `_id` và `username`). |
| CastError | Lỗi Mongoose khi một giá trị không đổi được sang kiểu của trường, ví dụ chuỗi `abc` không thành ObjectId. |

## 3. Cây thư mục

```text
user/
├── .github/, eslint.config.mjs, .prettierrc, nest-cli.json, tsconfig*.json, .gitignore   giống todo
├── .env.example, package.json, package-lock.json
├── COMMON.md, FILES.md
└── src/
    ├── main.ts, app.module.ts, core/, database/          giống todo
    ├── schemas/user.schema.ts                           cấu trúc hồ sơ
    ├── common/
    │   ├── decorators/current-user.decorator.ts          lấy người dùng của request
    │   └── decorators/ enums/ errors/ filters/ guards/ interfaces/
    │       logging/ middleware/ security/ utils/
    └── modules/
        ├── health/                                     giống todo
        └── user/                                       hồ sơ và danh bạ
```

## 4. File ở gốc repo

`.github/`, `eslint.config.mjs`, `.prettierrc`, `nest-cli.json`, `tsconfig.json`, `tsconfig.build.json`, `.gitignore` giống hệt todo.

- `package.json`: như todo, thêm script `test:debug` (chạy Jest dưới debugger của Node) và hai gói dev `ts-node`, `tsconfig-paths` mà script đó cần.
- `.env.example`:

| Biến | Ý nghĩa |
| --- | --- |
| `NODE_ENV`, `PORT` | Môi trường và cổng (mặc định 5000). |
| `MONGO_URL`, `MONGO_DB_NAME` | Chuỗi kết nối MongoDB (bắt buộc) và tên database (mặc định `nrapp`). |
| `JWT_SECRET` | Chỉ dùng làm khoá dự phòng cho chữ ký Gateway khi `USER_INTERNAL_SECRET` trống. User không tự kiểm tra JWT. |
| `USER_INTERNAL_SECRET` | Khoá HMAC dùng chung với Gateway, tối thiểu 32 byte; phải giống `USER_INTERNAL_SECRET` trong `gateway/.env`. |
| `USER_SIGNATURE_MAX_AGE_MS` | Độ lệch tối đa của timestamp chữ ký, mặc định 5 phút. |
| `LOG_LEVEL`, `LOG_FORMAT`, `DEPLOYMENT_ENVIRONMENT` | Như todo. |

- `COMMON.md`: luồng request, trách nhiệm từng thư mục của `common/`, và ghi chú về kho dữ liệu (việc dọn bản sao email/vai trò lúc khởi động).

## 5. Khởi động và `common/`: điểm khác todo

- `src/main.ts`: như todo (có `dns.setServers` và CORS), cổng mặc định 5000.
- `src/app.module.ts`: như todo, module nghiệp vụ là `UserModule`.
- Giống hệt todo: `core/core.module.ts`, `database/database.module.ts`, `common/decorators/access.decorator.ts`, `common/errors/app.exception.ts`, `common/filters/global-exception.filter.ts`, `common/guards/roles.guard.ts`, `common/interfaces/*`, `common/logging/structured-logger.service.ts`, `common/middleware/request-id.middleware.ts`, `common/utils/authenticated-user.util.ts`, `common/utils/error.util.ts`, `common/utils/read-cache.ts`. `common/logging/logger.ts` chỉ khác tên service.
- Khác todo, `StructuredLoggerService` có người dùng: `UserService` ghi log `user.auth_copies_dropped`.

### `common/decorators/current-user.decorator.ts`

`@CurrentUser()` là decorator cho tham số của handler: trả `request.user` mà `RolesGuard` đã gán. `@CurrentUser('_id')` trả riêng một trường. Controller của user (và canteen) dùng nó thay cho `@Req()`.

### `common/enums/role.enum.ts`

Chỉ hai vai trò `admin` và `user`. Không có `MANAGEMENT_ROLES` vì User chỉ phân biệt admin.

### `common/errors/error-codes.ts`

| Mã | HTTP | Khi nào |
| --- | --- | --- |
| `AUTH_REQUIRED` | 401 | Route cần đăng nhập mà thiếu `x-user-payload`. |
| `AUTH_PAYLOAD_INVALID` | 401 | Payload không đọc được hoặc thiếu `_id`. |
| `ROLE_FORBIDDEN` | 403 | Route admin mà người gọi không phải admin. |
| `PROFILE_NOT_FOUND` | 404 | Chưa có hồ sơ với id đó. |
| `PROFILE_DELETE_FORBIDDEN` | 403 | Xoá hồ sơ của người khác mà không phải admin. |

### `common/security/gateway-signature.service.ts`

Giống bản của auth: khoá là `USER_INTERNAL_SECRET`, trống thì dùng `JWT_SECRET`; không chặn phát lại; timestamp được lệch tối đa `USER_SIGNATURE_MAX_AGE_MS` về cả hai phía; chuỗi ký `timestamp.requestId.payload.METHOD:path`.

## 6. `src/schemas/user.schema.ts`

- `@Schema({ timestamps: true, collection: 'users' })`: tự thêm `createdAt`, `updatedAt`; collection `users`.
- Một trường `username` (bắt buộc). `_id` là ObjectId mặc định của Mongo, nhưng hồ sơ luôn được tạo với `_id` bằng id tài khoản bên Auth.
- Không có index riêng ngoài `_id`. Index unique `email_1` của bản cũ bị gỡ lúc khởi động (xem `dropAuthCopies`).

## 7. `src/modules/health/`

Như todo: `/health`, `/health/live` là liveness; `/health/ready` kiểm tra kết nối MongoDB (Compose dùng route này). Chỉ khác tên service `user`.

## 8. `src/modules/user/`

### `user.module.ts`

Đăng ký model `User` (collection `users`) bằng `MongooseModule.forFeature`; controller `UserController`; provider `UserRepository`, `UserService`.

### `user.controller.ts`

`@Controller('api/user')` và `@UseGuards(RolesGuard)`. Mọi route đều cần chữ ký Gateway.

| Route | Quyền | Gọi |
| --- | --- | --- |
| `POST /api/user/internal/create-profile` | đăng nhập | `UserService.createProfile(người gọi, dto)` |
| `GET /api/user/internal/admin/:id` | admin | `UserService.getUserById` |
| `DELETE /api/user/internal/:id` | đăng nhập | `UserService.deleteProfile(id, người gọi)` |
| `GET /api/user/me` | đăng nhập | `UserService.getMyProfile` |
| `GET /api/user/user/all` | đăng nhập | `UserService.getAllUsers` |
| `GET /api/user/user/:id` | đăng nhập | `UserService.getPublicUserById` |
| `POST /api/user/update/user` | đăng nhập | `UserService.updateName` (trả 200) |

- `create-profile` tạo hồ sơ cho chính tài khoản trong chữ ký. Vì vậy Gateway ký request bằng danh tính của tài khoản vừa đăng ký, không cần route riêng cho admin.
- `GET user/all` khai báo trước `GET user/:id`, nên `all` không bị hiểu là một id.

### `user.service.ts`: `UserService`

- `onModuleInit()`: mỗi lần khởi động gọi `UserRepository.dropAuthCopies()` để gỡ `email`, `role` và index `email_1` mà cơ chế outbox cũ để lại; có gỡ gì thì ghi log `user.auth_copies_dropped`. Chạy lại không đổi gì. Lỗi bất ngờ ở bước này làm service không khởi động, để không chạy tiếp với index cũ.
- `profileReads`: một `ReadCache` 5 giây cho `GET /me`, khoá theo generation và id người dùng. Tạo, đổi tên và xoá hồ sơ đều gọi `invalidate()`.
- `createProfile(userId, dto)`: `createIfMissing`; hồ sơ đã có thì giữ nguyên tên cũ. Trả `{ message, user }`.
- `getMyProfile(userId)`: đọc qua cache; chưa có hồ sơ thì `PROFILE_NOT_FOUND` (lỗi không được cache). Trả `{ user }`.
- `updateName(userId, dto)`: có `username` thì `setUsername` (tạo hồ sơ nếu lần tạo lúc đăng ký đã lỗi); không có thì chỉ đọc hồ sơ hiện tại. Trả `{ message, user: { _id, username } }`.
- `getAllUsers()`: `{ users: [{ _id, username }] }`. Mọi người xem đều nhận cùng danh sách; email và vai trò do Gateway ghép từ Auth khi người xem là admin.
- `getUserById(userId)`: hồ sơ đầy đủ cho admin. `getPublicUserById(userId)`: chỉ `_id` và `username`, kể cả khi DB trả thừa trường.
- `deleteProfile(userId, viewer)`: chỉ chủ hồ sơ hoặc admin (`PROFILE_DELETE_FORBIDDEN`); hồ sơ không còn cũng coi là xong.

### `user.repository.ts`: `UserRepository`

Mọi truy vấn collection `users`.

- `dropAuthCopies()`: `updateMany` gỡ `email` và `role` khỏi hồ sơ còn chúng, rồi xoá index `email_1`. Gọi thẳng vào collection của driver vì schema không còn hai trường này nên Mongoose sẽ bỏ chúng khỏi `$unset`. Index hoặc collection chưa có (`IndexNotFound`, `NamespaceNotFound`) nghĩa là không còn gì để dọn; lỗi khác thì ném ra. Index này phải bỏ vì còn nó thì hồ sơ thứ hai không có email sẽ trùng giá trị `null`.
- `createIfMissing(id, username)`: upsert với `$setOnInsert` (tên, `createdAt`, `updatedAt`) và `timestamps: false`. Tắt timestamps tự động vì Mongoose sẽ thêm `$set: { updatedAt }` vào cả hồ sơ đã có.
- `findLeanById(id)`: hồ sơ đầy đủ. `findPublicById(id)`: chỉ `_id`, `username`.
- `listAll()`: mọi hồ sơ, chỉ `_id` và `username`, sắp theo tên rồi `_id`. Chưa phân trang vì đây là danh bạ nội bộ.
- `setUsername(id, username)`: upsert `$set: { username }`, chạy validator; hồ sơ còn thiếu thì được tạo.
- `deleteById(id)`: xoá một hồ sơ.

Không hàm nào kiểm tra id có đúng dạng ObjectId: id sai dạng làm Mongoose báo `CastError` và service trả 500. Gateway chuyển thẳng id trong URL của `GET /api/user/:userId` và `GET /api/user/admin/:userId` sang đây, nên client gửi id sai dạng ở hai route đó nhận 500 `INTERNAL_ERROR` thay vì 404.

### `dto/`

| File, class | Dùng cho | Trường và luật |
| --- | --- | --- |
| `create-profile.dto.ts`, `CreateProfileDto` | `POST internal/create-profile` | `username` chuỗi không rỗng. |
| `update-name.dto.ts`, `UpdateNameDto` | `POST update/user` | `username?` chuỗi không rỗng nếu có gửi. |

## 9. Test

Chạy `npm test`. Bài với MongoDB thật chỉ chạy khi đặt `USER_TEST_MONGO_URL` (ví dụ `mongodb://127.0.0.1:27017/?directConnection=true`); với Jest 30 và driver MongoDB 7.9.1 bài này hiện treo khi kết nối (xem `CLAUDE.md` ở `backend/`).

| File | Kiểm tra |
| --- | --- |
| `common/errors/app.exception.spec.ts`, `common/filters/global-exception.filter.spec.ts`, `common/middleware/request-id.middleware.spec.ts`, `common/utils/authenticated-user.util.spec.ts`, `common/utils/read-cache.spec.ts`, `modules/health/health.service.spec.ts` | Như todo. |
| `common/security/gateway-signature.service.spec.ts` | Chữ ký đúng được nhận và gắn với method/path; từ chối secret yếu. |
| `modules/user/internal-routes.security.spec.ts` | Hồ sơ đầy đủ cho admin, tra cứu theo id và các route `internal` ghi dữ liệu đều cần chữ ký. |
| `modules/user/user-directory.security.spec.ts` | Danh bạ cần chữ ký; mọi người xem nhận cùng danh sách id và tên. |
| `modules/user/user-public-profile.security.spec.ts` | Hồ sơ công khai chỉ trả id và tên dù repository trả thừa trường. |
| `modules/user/user.service.spec.ts` | Cache 5 giây cho `/me` và xoá khi ghi; 404 không bị cache; đổi tên; tạo hồ sơ gọi lại không lỗi; quyền xoá; log khi dọn bản sao. |
| `modules/user/user.repository.spec.ts` | Projection và thứ tự của `listAll`, `findPublicById`; `createIfMissing` không đụng `updatedAt`; `setUsername` upsert; `dropAuthCopies` bỏ qua đúng hai loại lỗi "không có gì để dọn". |
| `modules/user/user.repository.integration.spec.ts` | Trên MongoDB thật: dọn hồ sơ kiểu cũ và chạy lại không đổi gì; collection chưa có; `createIfMissing` chỉ tạo một lần; `setUsername` tạo hồ sơ thiếu và cập nhật `updatedAt`. |
