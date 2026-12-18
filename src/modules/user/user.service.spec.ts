import type { UserRepository } from './user.repository';
import { UserService } from './user.service';

describe('UserService', () => {
  const userId = '507f1f77bcf86cd799439012';

  function createService() {
    const users = {
      dropAuthCopies: jest.fn(),
      createIfMissing: jest.fn(),
      findLeanById: jest.fn(),
      setUsername: jest.fn(),
      deleteById: jest.fn(),
    };
    const logger = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
    const service = new UserService(users as unknown as UserRepository, logger);
    return { service, users, logger };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('gộp lượt đọc đồng thời, cache 5 giây rồi xoá khi có ghi', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    const { service, users } = createService();
    let resolveRead!: (profile: unknown) => void;
    users.findLeanById.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRead = resolve;
      }),
    );

    const first = service.getMyProfile(userId);
    const second = service.getMyProfile(userId);
    expect(users.findLeanById).toHaveBeenCalledTimes(1);

    const profile = { _id: userId, username: 'tester' };
    resolveRead(profile);
    await expect(Promise.all([first, second])).resolves.toEqual([
      { user: profile },
      { user: profile },
    ]);

    await expect(service.getMyProfile(userId)).resolves.toEqual({
      user: profile,
    });
    expect(users.findLeanById).toHaveBeenCalledTimes(1);

    users.setUsername.mockResolvedValue({ _id: userId, username: 'updated' });
    await service.updateName(userId, { username: 'updated' });

    const updatedProfile = { _id: userId, username: 'updated' };
    users.findLeanById.mockResolvedValueOnce(updatedProfile);
    await expect(service.getMyProfile(userId)).resolves.toEqual({
      user: updatedProfile,
    });
    expect(users.findLeanById).toHaveBeenCalledTimes(2);

    now.mockReturnValue(6_500);
    const refreshedProfile = { _id: userId, username: 'refreshed' };
    users.findLeanById.mockResolvedValueOnce(refreshedProfile);
    await expect(service.getMyProfile(userId)).resolves.toEqual({
      user: refreshedProfile,
    });
    expect(users.findLeanById).toHaveBeenCalledTimes(3);
  });

  it('báo 404 và không cache khi chưa có hồ sơ', async () => {
    const { service, users } = createService();
    users.findLeanById.mockResolvedValue(null);

    await expect(service.getMyProfile(userId)).rejects.toMatchObject({
      code: 'PROFILE_NOT_FOUND',
    });
    await expect(service.getMyProfile(userId)).rejects.toMatchObject({
      code: 'PROFILE_NOT_FOUND',
    });
    expect(users.findLeanById).toHaveBeenCalledTimes(2);
  });

  describe('updateName', () => {
    it('đặt tên (tạo hồ sơ nếu chưa có) và chỉ trả id, tên', async () => {
      const { service, users } = createService();
      users.setUsername.mockResolvedValue({
        _id: userId,
        username: 'Mới',
        updatedAt: 'khong-tra-ve',
      });

      await expect(
        service.updateName(userId, { username: 'Mới' }),
      ).resolves.toEqual({
        message: 'Username updated successfully.',
        user: { _id: userId, username: 'Mới' },
      });
      expect(users.setUsername).toHaveBeenCalledWith(userId, 'Mới');
    });

    it('không ghi gì khi tên rỗng nhưng vẫn trả hồ sơ hiện tại', async () => {
      const { service, users } = createService();
      users.findLeanById.mockResolvedValue({ _id: userId, username: 'Cũ' });

      await service.updateName(userId, { username: '' });

      expect(users.setUsername).not.toHaveBeenCalled();
    });

    it('báo 404 khi tên rỗng và chưa có hồ sơ', async () => {
      const { service, users } = createService();
      users.findLeanById.mockResolvedValue(null);

      await expect(
        service.updateName(userId, { username: '' }),
      ).rejects.toMatchObject({ code: 'PROFILE_NOT_FOUND' });
    });
  });

  it('createProfile tạo cho chính người gọi, gọi lại không lỗi và xóa cache', async () => {
    const { service, users } = createService();
    const profile = { _id: userId, username: 'An' };
    users.findLeanById.mockResolvedValue(null);
    users.createIfMissing.mockResolvedValue(profile);

    await expect(service.getMyProfile(userId)).rejects.toMatchObject({
      code: 'PROFILE_NOT_FOUND',
    });
    await expect(
      service.createProfile(userId, { username: 'An' }),
    ).resolves.toEqual({ message: 'User profile is ready.', user: profile });
    await expect(
      service.createProfile(userId, { username: 'An' }),
    ).resolves.toEqual({ message: 'User profile is ready.', user: profile });

    expect(users.createIfMissing).toHaveBeenCalledWith(userId, 'An');
    users.findLeanById.mockResolvedValue(profile);
    await expect(service.getMyProfile(userId)).resolves.toEqual({
      user: profile,
    });
  });

  describe('deleteProfile', () => {
    it.each([
      ['chủ hồ sơ', { _id: userId, role: 'user' }],
      ['admin', { _id: 'admin-id', role: 'ADMIN' }],
    ])('%s được xóa', async (_who, viewer) => {
      const { service, users } = createService();

      await expect(service.deleteProfile(userId, viewer)).resolves.toEqual({
        message: 'User profile deleted.',
      });
      expect(users.deleteById).toHaveBeenCalledWith(userId);
    });

    it('người khác bị chặn 403 và không xóa gì', async () => {
      const { service, users } = createService();

      await expect(
        service.deleteProfile(userId, { _id: 'other-id', role: 'user' }),
      ).rejects.toMatchObject({ code: 'PROFILE_DELETE_FORBIDDEN' });
      expect(users.deleteById).not.toHaveBeenCalled();
    });
  });

  describe('onModuleInit', () => {
    it('ghi log khi đã gỡ bản sao email/role', async () => {
      const { service, users, logger } = createService();
      users.dropAuthCopies.mockResolvedValue({ profiles: 3, emailIndex: true });

      await service.onModuleInit();

      expect(logger.info).toHaveBeenCalledWith('user.auth_copies_dropped', {
        profiles: 3,
        emailIndex: true,
      });
    });

    it('im lặng khi không còn gì để gỡ', async () => {
      const { service, users, logger } = createService();
      users.dropAuthCopies.mockResolvedValue({
        profiles: 0,
        emailIndex: false,
      });

      await service.onModuleInit();

      expect(logger.info).not.toHaveBeenCalled();
    });
  });
});
