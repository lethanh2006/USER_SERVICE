import { randomUUID } from 'node:crypto';
import {
  type Connection,
  createConnection,
  type Model,
  type Schema,
  Types,
} from 'mongoose';

import { User, type UserDocument, UserSchema } from '../../schemas/user.schema';
import { UserRepository } from './user.repository';

// Cần MongoDB thật (không có trong CI): đặt USER_TEST_MONGO_URL, ví dụ
// mongodb://127.0.0.1:27017/?directConnection=true. Mỗi lần chạy dùng một database riêng rồi xóa.
const mongoUrl = process.env.USER_TEST_MONGO_URL;
const integration = mongoUrl ? describe : describe.skip;

/** Schema bật timestamps nhưng class `User` không khai báo hai trường này. */
const stamps = (profile: unknown) =>
  profile as { createdAt: Date; updatedAt: Date };

integration('UserRepository với MongoDB thật', () => {
  let connection: Connection;
  let model: Model<UserDocument>;
  let users: UserRepository;

  beforeAll(async () => {
    connection = await createConnection(mongoUrl!, {
      dbName: `user_repository_test_${randomUUID().replaceAll('-', '')}`,
    }).asPromise();
    // Repository nhận Model<XDocument> như @InjectModel, còn schema là Schema<X>: bỏ kiểu
    // của schema giống MongooseModule.forFeature, nếu không strictFunctionTypes báo lệch.
    model = connection.model<UserDocument>(User.name, UserSchema as Schema);
    users = new UserRepository(model);
  }, 30_000);

  afterAll(async () => {
    if (connection) {
      await connection.dropDatabase();
      await connection.close();
    }
  });

  it('dọn hồ sơ kiểu cũ: gỡ email, role và chỉ mục unique; chạy lại không đổi gì', async () => {
    // Dữ liệu như outbox cũ để lại: hồ sơ có email, role và chỉ mục unique trên email.
    await model.collection.createIndex({ email: 1 }, { unique: true });
    const legacy = new Types.ObjectId();
    await model.collection.insertOne({
      _id: legacy,
      username: 'Cũ',
      email: 'old@example.com',
      role: 'admin',
    });

    await expect(users.dropAuthCopies()).resolves.toEqual({
      profiles: 1,
      emailIndex: true,
    });
    await expect(users.dropAuthCopies()).resolves.toEqual({
      profiles: 0,
      emailIndex: false,
    });

    expect(await model.collection.findOne({ _id: legacy })).toEqual({
      _id: legacy,
      username: 'Cũ',
    });
    const indexes = await model.collection.indexes();
    expect(indexes.map((index) => index.name)).toEqual(['_id_']);
  });

  it('collection chưa tồn tại thì coi như đã dọn xong', async () => {
    const empty = connection.model<UserDocument>(
      'EmptyUser',
      UserSchema as Schema,
      'users_not_created',
    );

    await expect(new UserRepository(empty).dropAuthCopies()).resolves.toEqual({
      profiles: 0,
      emailIndex: false,
    });
  });

  it('createIfMissing tạo một lần, lần sau giữ nguyên tên và updatedAt', async () => {
    const id = new Types.ObjectId().toHexString();

    const created = await users.createIfMissing(id, 'An');
    await new Promise((resolve) => setTimeout(resolve, 20));
    const again = await users.createIfMissing(id, 'Tên khác');

    expect(created).toMatchObject({ username: 'An' });
    expect(stamps(created).createdAt).toBeInstanceOf(Date);
    expect(again).toMatchObject({
      username: 'An',
      createdAt: stamps(created).createdAt,
      updatedAt: stamps(created).updatedAt,
    });
    await users.createIfMissing(new Types.ObjectId().toHexString(), 'Bình');
    await expect(model.countDocuments()).resolves.toBe(3);
  });

  it('setUsername tạo hồ sơ còn thiếu và cập nhật updatedAt khi đổi tên', async () => {
    const id = new Types.ObjectId().toHexString();

    const created = await users.setUsername(id, 'Chi');
    await new Promise((resolve) => setTimeout(resolve, 20));
    const renamed = await users.setUsername(id, 'Chi Mới');

    expect(created).toMatchObject({ username: 'Chi' });
    expect(stamps(renamed).createdAt).toEqual(stamps(created).createdAt);
    expect(stamps(renamed).updatedAt.getTime()).toBeGreaterThan(
      stamps(created).updatedAt.getTime(),
    );
    await users.deleteById(id);
    await expect(users.findLeanById(id)).resolves.toBeNull();
  });
});
