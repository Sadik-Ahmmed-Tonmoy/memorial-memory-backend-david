import express from 'express';
import { MessageRouters } from '../modules/Messages/message.route';
import { NotificationsRouters } from '../modules/Notification/notification.route';
import { AuthRoutes } from '../modules/Auth/auth.routes';
import { PaymentRoutes } from '../modules/Payment/payment.route';
import { MemoryRoutes } from '../modules/Memory/memory.routes';
import { UserRouters } from '../modules/User/user.routes';
import { DashboardRoutes } from '../modules/Dashboard/dashboard.routes';
import { TokenRoutes } from '../modules/Token/token.routes';
const router = express.Router();

const moduleRoutes = [
  {
    path: '/auth',
    route: AuthRoutes,
  },
  {
    path: '/users',
    route: UserRouters,
  },
  {
    path: '/messages',
    route: MessageRouters,
  },
  {
    path: '/notifications',
    route: NotificationsRouters,
  },
  {
    path: '/payments',
    route: PaymentRoutes,
  },
  {
    path: '/memories',
    route: MemoryRoutes,
  },
  {
    path: '/dashboard',
    route: DashboardRoutes,
  },
  {
    path: '/tokens',
    route: TokenRoutes,
  },
];

moduleRoutes.forEach(route => router.use(route.path, route.route));

export default router;
