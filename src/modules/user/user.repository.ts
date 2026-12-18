import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import { User, type UserDocument } from '../../schemas/user.schema';

const PUBLIC_FIELDS = { _id: 1, username: 1 } as const;

/** Mã lỗi khi chỉ mục hoặc collection chưa có, tức là không còn gì để dọn. */
const NOTHING_TO_DROP = new Set(['IndexNotFound', 'NamespaceNotFound']);

/** Toàn bộ truy vấn collection `users`. */
@Injectable()
export class UserRepository {
  constructor(
    @InjectModel(User.name) private readonly model: Model<UserDocument>,
  ) {}

  /**
   * Gỡ email và vai trò do outbox cũ chép sang (bản gốc nằm ở Auth) cùng chỉ mục unique của
   * email: còn chỉ mục này thì hồ sơ thứ hai không có email sẽ trùng giá trị null. Chạy lại không
   * đổi gì.
   */
  async dropAuthCopies(): Promise<{ profiles: number; emailIndex: boolean }> {
    // Đi thẳng vào collection: schema không còn hai trường này nên Mongoose bỏ chúng khỏi $unset.
    const { modifiedCount } = await this.model.collection.updateMany(
      { $or: [{ email: { $exists: true } }, { role: { $exists: true } }] },
      { $unset: { email: '', role: '' } },
    );
    try {
      await this.model.collection.dropIndex('email_1');
      return { profiles: modifiedCount, emailIndex: true };
    } catch (error: unknown) {
      const { codeName } = error as { codeName?: string };
      if (!codeName || !NOTHING_TO_DROP.has(codeName)) throw error;
      return { profiles: modifiedCount, emailIndex: false };
    }
  }

  /**
   * Tạo hồ sơ nếu chưa có, giữ nguyên hồ sơ đã có. Tắt timestamps tự động vì Mongoose sẽ thêm
   * `$set: { updatedAt }` vào cả hồ sơ đã có; mốc thời gian chỉ ghi lúc tạo.
   */
  createIfMissing(id: string, username: string) {
    const now = new Date();
    return this.model
      .findOneAndUpdate(
        { _id: id },
        { $setOnInsert: { username, createdAt: now, updatedAt: now } },
        { upsert: true, returnDocument: 'after', timestamps: false },
      )
      .lean()
      .exec();
  }

  findLeanById(id: string) {
    return this.model.findById(id).lean().exec();
  }

  findPublicById(id: string) {
    return this.model.findById(id).select(PUBLIC_FIELDS).lean().exec();
  }

  findByIds(ids: string[]) {
    return this.model
      .find({ _id: { $in: ids } })
      .select(PUBLIC_FIELDS)
      .lean()
      .exec();
  }

  /** Toàn bộ người dùng theo tên; danh bạ nội bộ nên chưa phân trang. */
  listAll() {
    return this.model
      .find()
      .select(PUBLIC_FIELDS)
      .sort({ username: 1, _id: 1 })
      .lean()
      .exec();
  }

  /** Đặt tên, tạo hồ sơ nếu bước tạo lúc đăng ký đã lỗi. */
  setUsername(id: string, username: string) {
    return this.model
      .findOneAndUpdate(
        { _id: id },
        { $set: { username } },
        { upsert: true, returnDocument: 'after', runValidators: true },
      )
      .lean()
      .exec();
  }

  async deleteById(id: string): Promise<void> {
    await this.model.deleteOne({ _id: id }).exec();
  }
}
