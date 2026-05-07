import express from 'express';
import { PaymentController } from './payment.controller';
import auth from '../../middlewares/auth';
import { UserRole } from '@prisma/client';

const router = express.Router();

// router.get('/admin', auth('SUPERADMIN'), PaymentController.getAllForAdmin);
// router.get('/admin/:id', auth('SUPERADMIN'), PaymentController.getSingleForAdmin);
// router.get('/', auth('USER'), PaymentController.getAllForUser);
// router.get('/:id', auth('USER'), PaymentController.getSingleForUser);
// router.get('/session/:stripeSessionId', auth('USER'), PaymentController.singleTransactionHistoryBySessionId);

// -----------
router.post('/create', auth(UserRole.USER), PaymentController.createPayment);
router.post('/cancel/:id', auth(UserRole.USER), PaymentController.cancelPayment);
router.get('/orders', auth(UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN), PaymentController.getAllOrders);
router.get('/all', auth(UserRole.SUPER_ADMIN, UserRole.ADMIN), PaymentController.getAllPayments);
// -----------

export const PaymentRoutes = router;
