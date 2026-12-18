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
import { PublicUsersQueryDto } from './dto/public-users-query.dto';
import { UpdateNameDto } from './dto/update-name.dto';
import { UserService } from './user.service';

/**
 * Hồ sơ (username) và danh bạ người dùng. Nhóm `internal/*` dành cho Gateway và các service khác;
 * các route còn lại do người dùng đã đăng nhập gọi qua Gateway.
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

  /**
   * Auth, Chat và Todo còn dùng route tương thích này. Chỉ trả dữ liệu danh bạ công khai;
   * profile đầy đủ phải đi qua route admin có chữ ký.
   */
  @Get('internal/:id')
  getInternalUser(@Param('id') id: string) {
    return this.userService.getPublicUserById(id);
  }

  @Post('internal/public-batch')
  @HttpCode(HttpStatus.OK)
  getPublicUsers(@Body() query: PublicUsersQueryDto) {
    return this.userService.getUsersByIds(query.ids);
  }

  /** Todo còn gọi route này; giờ trả cùng dữ liệu với `public-batch`. */
  @Post('internal/directory-batch')
  @HttpCode(HttpStatus.OK)
  @Authenticated()
  getDirectoryUsers(@Body() query: PublicUsersQueryDto) {
    return this.userService.getUsersByIds(query.ids);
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
