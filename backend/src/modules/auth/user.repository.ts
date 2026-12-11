import mongoose from 'mongoose';
import { UserModel } from './user.model';

export type Role = 'user' | 'admin';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(input: CreateUserInput): Promise<UserRecord>;
  updateById(
    id: string,
    changes: Partial<Pick<UserRecord, 'name' | 'passwordHash' | 'role'>>,
  ): Promise<UserRecord>;
}

type UserDocumentShape = {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
};

const toRecord = (document: UserDocumentShape): UserRecord => ({
  id: document._id.toString(),
  name: document.name,
  email: document.email,
  passwordHash: document.passwordHash,
  role: document.role,
});

export class MongoUserRepository implements UserRepository {
  async findByEmail(email: string): Promise<UserRecord | null> {
    const document = await UserModel.findOne({ email }).lean<UserDocumentShape>().exec();
    return document ? toRecord(document) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    if (!mongoose.isValidObjectId(id)) return null;
    const document = await UserModel.findById(id).lean<UserDocumentShape>().exec();
    return document ? toRecord(document) : null;
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const document = await UserModel.create(input);
    return toRecord(document.toObject() as UserDocumentShape);
  }

  async updateById(
    id: string,
    changes: Partial<Pick<UserRecord, 'name' | 'passwordHash' | 'role'>>,
  ): Promise<UserRecord> {
    const document = await UserModel.findByIdAndUpdate(id, { $set: changes }, {
      returnDocument: 'after',
    })
      .lean<UserDocumentShape>()
      .exec();
    if (!document) throw new Error('User not found');
    return toRecord(document);
  }
}
