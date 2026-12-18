import type { Model } from 'mongoose';

import type { UserDocument } from '../../schemas/user.schema';
import { UserRepository } from './user.repository';

function createRepository() {
  const exec = jest.fn();
  const chain = {
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec,
  };
  const collection = {
    updateMany: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
    dropIndex: jest.fn().mockResolvedValue(undefined),
  };
  const model = {
    collection,
    find: jest.fn().mockReturnValue(chain),
    findById: jest.fn().mockReturnValue(chain),
    findOneAndUpdate: jest.fn().mockReturnValue(chain),
    deleteOne: jest.fn().mockReturnValue({ exec: jest.fn() }),
  };
  return {
    repository: new UserRepository(model as unknown as Model<UserDocument>),
    model,
    chain,
    collection,
  };
}

describe('UserRepository', () => {
  const id = '507f1f77bcf86cd799439011';

  it('findByIds chỉ truy vấn đúng các id và chỉ chọn id, tên', async () => {
    const { repository, model, chain } = createRepository();
    chain.exec.mockResolvedValue([]);

    await repository.findByIds([id]);

    expect(model.find).toHaveBeenCalledWith({ _id: { $in: [id] } });
    expect(chain.select).toHaveBeenCalledWith({ _id: 1, username: 1 });
  });

  it('listAll chỉ chọn id, tên và sắp theo tên rồi _id', async () => {
    const { repository, chain } = createRepository();
    chain.exec.mockResolvedValue([]);

    await repository.listAll();

    expect(chain.select).toHaveBeenCalledWith({ _id: 1, username: 1 });
    expect(chain.sort).toHaveBeenCalledWith({ username: 1, _id: 1 });
  });

  it('findPublicById chỉ chọn id và tên', async () => {
    const { repository, chain } = createRepository();
    chain.exec.mockResolvedValue(null);

    await repository.findPublicById(id);

    expect(chain.select).toHaveBeenCalledWith({ _id: 1, username: 1 });
  });

  it('createIfMissing chỉ ghi khi chèn mới và không để Mongoose đụng updatedAt', async () => {
    const { repository, model } = createRepository();

    await repository.createIfMissing(id, 'An');

    const [filter, update, options] = model.findOneAndUpdate.mock.calls[0] as [
      unknown,
      { $setOnInsert: Record<string, unknown> },
      unknown,
    ];
    expect(filter).toEqual({ _id: id });
    expect(Object.keys(update)).toEqual(['$setOnInsert']);
    expect(update.$setOnInsert).toEqual({
      username: 'An',
      createdAt: expect.any(Date) as Date,
      updatedAt: update.$setOnInsert.createdAt,
    });
    expect(options).toEqual({
      upsert: true,
      returnDocument: 'after',
      timestamps: false,
    });
  });

  it('setUsername đặt tên, tạo hồ sơ nếu chưa có và chạy validator', async () => {
    const { repository, model } = createRepository();

    await repository.setUsername(id, 'Mới');

    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: id },
      { $set: { username: 'Mới' } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
  });

  it('deleteById xóa đúng một hồ sơ', async () => {
    const { repository, model } = createRepository();

    await repository.deleteById(id);

    expect(model.deleteOne).toHaveBeenCalledWith({ _id: id });
  });

  describe('dropAuthCopies', () => {
    it('gỡ email, role khỏi hồ sơ còn chúng và bỏ chỉ mục unique email', async () => {
      const { repository, collection } = createRepository();

      await expect(repository.dropAuthCopies()).resolves.toEqual({
        profiles: 2,
        emailIndex: true,
      });
      expect(collection.updateMany).toHaveBeenCalledWith(
        { $or: [{ email: { $exists: true } }, { role: { $exists: true } }] },
        { $unset: { email: '', role: '' } },
      );
      expect(collection.dropIndex).toHaveBeenCalledWith('email_1');
    });

    it.each(['IndexNotFound', 'NamespaceNotFound'])(
      'coi %s là đã dọn xong',
      async (codeName) => {
        const { repository, collection } = createRepository();
        collection.dropIndex.mockRejectedValue(
          Object.assign(new Error(codeName), { codeName }),
        );

        await expect(repository.dropAuthCopies()).resolves.toEqual({
          profiles: 2,
          emailIndex: false,
        });
      },
    );

    it('lỗi khác thì ném ra để service không khởi động với chỉ mục cũ', async () => {
      const { repository, collection } = createRepository();
      collection.dropIndex.mockRejectedValue(new Error('not primary'));

      await expect(repository.dropAuthCopies()).rejects.toThrow('not primary');
    });
  });
});
