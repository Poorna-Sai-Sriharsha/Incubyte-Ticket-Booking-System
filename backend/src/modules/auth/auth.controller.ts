import type { Request, Response } from 'express';
import type { AuthService } from './auth.service';
import { toUserDto } from './user.presenter';

export interface AuthController {
  register(req: Request, res: Response): Promise<void>;
  login(req: Request, res: Response): Promise<void>;
}

export const createAuthController = (service: AuthService): AuthController => ({
  async register(req, res) {
    const user = await service.register(req.body);
    res.status(201).json({ data: toUserDto(user) });
  },

  async login(req, res) {
    const { token, user } = await service.login(req.body);
    res.status(200).json({ data: { token, user: toUserDto(user) } });
  },
});
