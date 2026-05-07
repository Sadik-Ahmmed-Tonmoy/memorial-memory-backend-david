import httpStatus from 'http-status';
import sendResponse from '../../../shared/sendResponse';
import { UserService } from './user.service';
import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';

const updateUser = catchAsync(async (req: Request, res: Response) => {
  const id = req.user.id;
  const file = req.file as {
    profileImage?: string;
  };
  const result = await UserService.updateUser(id, req.body, file);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User updated successfully',
    data: result,
  });
});

const getAllUsers = catchAsync(async (req: Request, res: Response) => {
  const searchTerm = (req.query.searchTerm as string) || '';
  const page = parseInt(req.query.page as string, 10) || 1;
  const limit = parseInt(req.query.limit as string, 10) || 10;
  const result = await UserService.getAllUsers(searchTerm, page, limit);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Users fetched successfully',
    data: result,
  });
});

const getUserById = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id;
  const result = await UserService.getUserById(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User fetched successfully',
    data: result,
  });
});

const statusUpdate = catchAsync(async (req: Request, res: Response) => {
  const id = req.params.id;
  const status = req.body.status;
  const result = await UserService.statusUpdate(id, status);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User status updated successfully',
    data: result,
  });
});

export const UserController = {
  updateUser,
  getAllUsers,
  getUserById,
  statusUpdate,
};
