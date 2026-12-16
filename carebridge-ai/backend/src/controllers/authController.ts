import type { NextFunction, Request, Response } from 'express';
import * as authService from '../services/authService.js';
import type { AuthenticatedRequest } from '../types/index.js';
import type { AtlassianMappingInput, LoginInput, RegisterInput } from '../validators/auth.js';

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = req.body as RegisterInput;
    const provisionSecret = req.header('x-doctor-provision-secret');
    const result = await authService.registerUser(input, provisionSecret);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = req.body as LoginInput;
    const result = await authService.loginUser(input);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function logout(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await authService.logoutUser(req.user!.id, req.accessToken!);
    res.status(200).json({ message: 'Signed out successfully' });
  } catch (err) {
    next(err);
  }
}

export async function me(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    res.status(200).json({ user: req.user });
  } catch (err) {
    next(err);
  }
}

export async function updateAtlassianMapping(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as AtlassianMappingInput;
    const provisionSecret = req.header('x-doctor-provision-secret');
    const result = await authService.setDoctorAtlassianMapping(input, provisionSecret);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
