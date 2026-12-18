import {
  HttpException,
  HttpStatus,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common';

import { Role } from '../../common/enums/role.enum';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { StructuredLoggerService } from '../../common/logging/structured-logger.service';
import { ReadCache } from '../../common/utils/read-cache';
import type { CreateProfileDto } from './dto/create-profile.dto';
import type { UpdateNameDto } from './dto/update-name.dto';
import { UserRepository } from './user.repository';

const PROFILE_CACHE_TTL_MS = 5_000;

/**
 * Hồ sơ hiển thị (username). Email và vai trò thuộc Auth; Gateway ghép hai bên khi một màn hình
 * cần cả hai.
 */
@Injectable()
export class UserService implements OnModuleInit {
  private readonly profileReads = new ReadCache<unknown>(PROFILE_CACHE_TTL_MS);

  constructor(
    private readonly users: UserRepository,
    private readonly logger: StructuredLoggerService,
  ) {}

  async onModuleInit(): Promise<void> {
    const dropped = await this.users.dropAuthCopies();
    if (dropped.profiles > 0 || dropped.emailIndex) {
      this.logger.info('user.auth_copies_dropped', dropped);
    }
  }

  /** Gateway gọi ngay sau khi Auth tạo tài khoản, và mỗi lần đăng nhập để bù lần tạo bị lỗi. */
  async createProfile(userId: string, dto: CreateProfileDto) {
    const user = await this.users.createIfMissing(userId, dto.username);
    this.profileReads.invalidate();
    return { message: 'User profile is ready.', user };
  }

  async getMyProfile(userId: string) {
    const generation = this.profileReads.generation;
    const user = await this.profileReads.read(
      `${generation}:${userId}`,
      generation,
      async () => {
        const profile = await this.users.findLeanById(userId);
        if (!profile) {
          throw this.httpError(HttpStatus.NOT_FOUND, 'User not found.');
        }
        return profile;
      },
    );
    return { user };
  }

  async getUsersByIds(ids: string[]) {
    if (ids.length === 0) return { users: [] };
    const users = await this.users.findByIds(ids);
    return { users: users.map(({ _id, username }) => ({ _id, username })) };
  }

  async updateName(userId: string, dto: UpdateNameDto) {
    const user = dto.username
      ? await this.users.setUsername(userId, dto.username)
      : await this.users.findLeanById(userId);
    if (!user) {
      throw this.httpError(HttpStatus.NOT_FOUND, 'User not found.');
    }
    if (dto.username) this.profileReads.invalidate();

    return {
      message: 'Username updated successfully.',
      user: { _id: user._id, username: user.username },
    };
  }

  async getAllUsers() {
    return { users: await this.users.listAll() };
  }

  async getUserById(userId: string) {
    const user = await this.users.findLeanById(userId);
    if (!user) {
      throw this.httpError(HttpStatus.NOT_FOUND, 'User not found.');
    }
    return { user };
  }

  async getPublicUserById(userId: string) {
    const user = await this.users.findPublicById(userId);
    if (!user) {
      throw this.httpError(HttpStatus.NOT_FOUND, 'User not found.');
    }
    return {
      user: {
        _id: user._id,
        username: user.username,
      },
    };
  }

  /** Chủ hồ sơ hoặc admin mới được xóa; không có hồ sơ cũng coi là xong. */
  async deleteProfile(userId: string, viewer: AuthenticatedUser) {
    if (viewer._id !== userId && viewer.role?.toLowerCase() !== Role.ADMIN) {
      throw this.httpError(
        HttpStatus.FORBIDDEN,
        'Only the owner or an admin can delete this profile.',
      );
    }
    await this.users.deleteById(userId);
    this.profileReads.invalidate();
    return { message: 'User profile deleted.' };
  }

  private httpError(status: HttpStatus, message: string): HttpException {
    return new HttpException({ message }, status);
  }
}
