import express from 'express';
import { memoryController } from './memory.controller';

import auth from '../../middlewares/auth';
import { parseBody } from '../../middlewares/parseBody';
import validateRequest from '../../middlewares/validateRequest';
import { MemoryValidation } from './memory.validation';
import { fileUploader } from '../../../helpars/fileUploader';
import { UserRole } from '@prisma/client';

const router = express.Router();

router.post(
  '/create',
  auth(UserRole.USER),
  fileUploader.uploadMemory,
  parseBody,
  validateRequest(MemoryValidation.createMemoryValidation),
  memoryController.createMemory,
);

router.patch(
  '/update/:id',
  auth(UserRole.USER),
  fileUploader.uploadMemory,
  parseBody,
  validateRequest(MemoryValidation.updateMemoryValidation),
  memoryController.updateMemory,
);


router.get(
  '/all',
  // auth(UserRole.SUPER_ADMIN, UserRole.ADMIN),
  memoryController.getAllMemories,
);

router.get(
  '/my-memories',
  auth(UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN),
  memoryController.getAllMyMemories,
);

router.get(
  '/:orderNo',
  // auth(UserRole.USER),
  memoryController.getMemoryUsingOrderNo,
);

router.get(
  '/dashboard/counts/user',
  auth(UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN),
  memoryController.dashboardCountsForUser,
);

export const MemoryRoutes = router;
