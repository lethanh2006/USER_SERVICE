import { HttpStatus } from '@nestjs/common';

import type { ErrorDefinition } from './app.exception';

/**
 * Mọi lỗi nghiệp vụ User trả cho client. Client rẽ nhánh theo mã; câu thông báo chỉ để hiển thị
 * và đổi được mà không ảnh hưởng client.
 */
export const ERRORS = {
  AUTH_REQUIRED: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Thiếu thông tin định danh người dùng',
  },
  AUTH_PAYLOAD_INVALID: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Thông tin định danh không hợp lệ',
  },
  ROLE_FORBIDDEN: {
    status: HttpStatus.FORBIDDEN,
    message: 'Bạn không có quyền thực hiện thao tác này',
  },

  PROFILE_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Không tìm thấy hồ sơ người dùng',
  },
  PROFILE_DELETE_FORBIDDEN: {
    status: HttpStatus.FORBIDDEN,
    message: 'Chỉ chủ hồ sơ hoặc admin được xóa hồ sơ này',
  },
} satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERRORS;
