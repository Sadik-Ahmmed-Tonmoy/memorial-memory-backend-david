import express from 'express';
import validateRequest from '../../middlewares/validateRequest';
import { MessageControllers } from './message.controller';
import auth from '../../middlewares/auth';
import { messageValidation } from './message.validation';

const router = express.Router();

// Send message
router.post(
  '/send',
  auth(),
  validateRequest(messageValidation.sendMessage),
  MessageControllers.sendMessage
);

// Get conversation between two users
router.get(
  '/conversation/:id',
  auth(),
  MessageControllers.getConversation
);
router.get(
  '/conversation-list',
  auth(),
  MessageControllers.getAllConversationUsers
);

router.get(
  '/all-conversation-list',
  auth(),
  MessageControllers.getAllConversationList
);

// Mark message as read
router.patch(
  '/mark-read/:messageId',
  auth(),
  MessageControllers.markMessageAsRead
);

// Delete message
router.delete(
  '/delete/:messageId',
  auth(),
  MessageControllers.deleteMessage
);

export const MessageRouters = router;
