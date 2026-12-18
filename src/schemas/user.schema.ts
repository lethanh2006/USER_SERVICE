import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserDocument = User & Document;

/** Hồ sơ hiển thị; `_id` trùng id tài khoản ở Auth, nơi giữ email và vai trò. */
@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true })
  username!: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
