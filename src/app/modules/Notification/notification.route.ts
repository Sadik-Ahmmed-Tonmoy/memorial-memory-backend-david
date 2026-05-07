import express from 'express';
import auth from '../../middlewares/auth';
import { notificationsControllers } from './notification.controller';
import { UserRole } from '@prisma/client';

export const NotificationsRouters = express.Router();

// Get all notifications for the authenticated user
NotificationsRouters.get(
  '/',
  auth(),
  notificationsControllers.getAllNotifications,
);

// Get all users by a specific notification ID
NotificationsRouters.get(
  '/users/:notificationId',
  auth(UserRole.SUPER_ADMIN),
  notificationsControllers.getUsersByNotification,
);

// Mark a specific notification as read for the authenticated user
NotificationsRouters.patch(
  '/read/:notificationId',
  auth(),
  notificationsControllers.markNotificationAsRead,
);

// Get the unread notification count for the authenticated user
NotificationsRouters.get(
  '/unread/count',
  auth(),
  notificationsControllers.getUnreadNotificationCount,
);

// Mark all notifications as read for the authenticated user
NotificationsRouters.patch(
  '/read-all',
  auth(),
  notificationsControllers.markAllNotificationsAsRead,
);