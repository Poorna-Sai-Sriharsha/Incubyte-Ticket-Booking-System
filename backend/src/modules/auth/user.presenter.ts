export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

export const toUserDto = (user: UserDto): UserDto => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
});
