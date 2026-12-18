import {
  AUTHENTICATED_KEY,
  ROLES_KEY,
} from '../../common/decorators/access.decorator';
import { UserController } from './user.controller';

const controllerHandler = (name: string): object => {
  const handler = Object.getOwnPropertyDescriptor(
    UserController.prototype,
    name,
  )?.value as unknown;
  if (typeof handler !== 'function') throw new Error(`Missing handler ${name}`);
  return handler;
};

const requiresIdentity = (name: string): boolean =>
  Reflect.getMetadata(AUTHENTICATED_KEY, controllerHandler(name)) === true ||
  Reflect.getMetadata(ROLES_KEY, controllerHandler(name)) !== undefined;

describe('User internal routes', () => {
  it('bắt buộc chữ ký cho profile đầy đủ của admin', () => {
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        controllerHandler('getInternalUserForAdmin'),
      ),
    ).toEqual(['admin']);
  });

  it('bắt buộc chữ ký cho tra cứu theo id của người dùng', () => {
    expect(requiresIdentity('getUser')).toBe(true);
  });

  it('bắt buộc chữ ký cho internal mutation', () => {
    expect(requiresIdentity('createProfile')).toBe(true);
    expect(requiresIdentity('deleteProfile')).toBe(true);
  });
});
