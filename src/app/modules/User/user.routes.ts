import express from 'express';
import auth from '../../middlewares/auth';
import { UserController } from './user.controller';
import { UserRole } from '@prisma/client';
import { parseBody } from '../../middlewares/parseBody';
import { fileUploader } from '../../../helpars/fileUploader';

const router = express.Router();

router.patch(
  '/update-user',
  fileUploader.profileImage,
  parseBody,
  auth(),
  UserController.updateUser,
);
router.get(
  '/all',
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.getAllUsers,
);
router.get('/single/:id', auth(), UserController.getUserById);
router.patch(
  '/status/:id',
  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  UserController.statusUpdate,
);

export const UserRouters = router;
