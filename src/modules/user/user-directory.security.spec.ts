import { AUTHENTICATED_KEY } from '../../common/decorators/access.decorator';
import type { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import { UserController } from './user.controller';
import type { UserRepository } from './user.repository';
import { UserService } from './user.service';

describe('User directory security', () => {
  it('bắt buộc chữ ký Gateway cho danh bạ', () => {
    const handler = Object.getOwnPropertyDescriptor(
      UserController.prototype,
      'getAllUsers',
    )?.value as object;

    expect(Reflect.getMetadata(AUTHENTICATED_KEY, handler)).toBe(true);
  });

  it('mọi người xem nhận cùng danh bạ id và tên; email, vai trò do Gateway ghép từ Auth', async () => {
    const rows = [{ _id: 'user-id', username: 'An' }];
    const users = { listAll: jest.fn().mockResolvedValue(rows) };
    const service = new UserService(
      users as unknown as UserRepository,
      {} as StructuredLoggerService,
    );

    await expect(service.getAllUsers()).resolves.toEqual({ users: rows });
    expect(users.listAll).toHaveBeenCalledWith();
  });
});
