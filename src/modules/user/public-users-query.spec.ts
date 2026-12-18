import { validate } from 'class-validator';

import type { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import { PublicUsersQueryDto } from './dto/public-users-query.dto';
import type { UserRepository } from './user.repository';
import { UserService } from './user.service';

describe('Public directory batch', () => {
  const id = '507f1f77bcf86cd799439011';
  it('rejects malformed, duplicate and oversized batches', async () => {
    for (const ids of [['invalid'], [id, id], Array(101).fill(id), undefined]) {
      const dto = Object.assign(new PublicUsersQueryDto(), { ids });
      expect((await validate(dto)).length).toBeGreaterThan(0);
    }
    expect(
      await validate(Object.assign(new PublicUsersQueryDto(), { ids: [id] })),
    ).toEqual([]);
  });

  it('chỉ trả id và tên, không truy vấn khi danh sách rỗng', async () => {
    const users = {
      findByIds: jest.fn().mockResolvedValue([
        {
          _id: id,
          username: 'Public name',
          email: 'stale@example.com',
          role: 'admin',
        },
      ]),
    };
    const service = new UserService(
      users as unknown as UserRepository,
      {} as StructuredLoggerService,
    );
    await expect(service.getUsersByIds([id])).resolves.toEqual({
      users: [{ _id: id, username: 'Public name' }],
    });
    expect(users.findByIds).toHaveBeenCalledWith([id]);
    await expect(service.getUsersByIds([])).resolves.toEqual({ users: [] });
    expect(users.findByIds).toHaveBeenCalledTimes(1);
  });
});
