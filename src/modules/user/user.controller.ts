import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { Authenticated, Roles } from '../../common/decorators/access.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateNameDto } from './dto/update-name.dto';
import { UserService } from './user.service';

/**
 * Hồ sơ (username) và danh bạ người dùng. Chỉ Gateway gọi: nhóm `internal/*` cho việc tạo, xóa
 * hồ sơ và xem hồ sơ đầy đủ của admin; các route còn lại do người dùng đã đăng nhập gọi qua Gateway.
 */
@Controller('api/user')
@UseGuards(RolesGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  /** Tạo hồ sơ cho chính người gọi nếu chưa có; Gateway ký thay tài khoản vừa đăng ký. */
  @Post('internal/create-profile')
  @Authenticated()
  createProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProfileDto,
  ) {
    return this.userService.createProfile(user._id, dto);
  }

  @Get('internal/admin/:id')
  @Roles(Role.ADMIN)
  getInternalUserForAdmin(@Param('id') id: string) {
    return this.userService.getUserById(id);
  }

  /** Chỉ chủ hồ sơ hoặc admin được xóa. */
  @Delete('internal/:id')
  @Authenticated()
  deleteProfile(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.userService.deleteProfile(id, user);
  }

  @Get('me')
  @Authenticated()
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.userService.getMyProfile(user._id);
  }

  @Get('user/all')
  @Authenticated()
  getAllUsers() {
    return this.userService.getAllUsers();
  }

  @Get('user/:id')
  @Authenticated()
  getUser(@Param('id') id: string) {
    return this.userService.getPublicUserById(id);
  }

  @Post('update/user')
  @HttpCode(HttpStatus.OK)
  @Authenticated()
  updateName(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNameDto,
  ) {
    return this.userService.updateName(user._id, dto);
  }
}
