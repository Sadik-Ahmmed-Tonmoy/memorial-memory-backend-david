import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { Message } from '@prisma/client';
import { getSocket } from '../../utils/socket';
import prisma from '../../../shared/prisma';

const createConversationIntoDB = async (user1Id: string, user2Id: string, content: string) => {
  try {
    const existingConversation = await prisma.conversation.findFirst({
      where: {
        OR: [
          { user1Id, user2Id },
          { user1Id: user2Id, user2Id: user1Id },
        ],
      },
      select: {
        id: true,
      },
    });

    if (existingConversation) {
      const updatedConversation = await prisma.conversation.update({
        where: { id: existingConversation.id },
        data: { lastMessage: content },
      });

      return updatedConversation;
    }
    const newConversation = await prisma.conversation.create({
      data: {
        user1Id,
        user2Id,
        lastMessage: content,
      },
      select: {
        id: true,
      },
    });
    return newConversation;
  } catch (error) {
    console.error('Error creating or finding conversation:', error);
  }
};

const sendMessage = async (senderId: string, payload: Message) => {
  payload.senderId = senderId;

  const conversation = await createConversationIntoDB(
    payload.senderId,
    payload.receiverId,
    payload.content
  );
  const conversationId = conversation?.id as string;

  const message = await prisma.message.create({
    data: {
      conversationId: conversationId,
      senderId: payload.senderId,
      receiverId: payload.receiverId,
      content: payload.content,
      fileUrls: payload.fileUrls,
    },
  });

  const io = getSocket();
  io.to(payload.receiverId).emit('message', message);
  io.to(payload.senderId).emit('message', message);

  const receiverRoom = io.sockets.adapter.rooms.get(payload.receiverId);
  const senderRoom = io.sockets.adapter.rooms.get(payload.senderId);

  console.log(
    'Receiver connected:',
    receiverRoom ? receiverRoom.size > 0 : false,
  );
  console.log('Sender connected:', senderRoom ? senderRoom.size > 0 : false);

  return message;
};

const getConversation = async (me: string, other: string, page: number, limit: number) => {
  await prisma.user.findUniqueOrThrow({ where: { id: other } });

  const messages = await prisma.message.findMany({
    where: {
      OR: [
        { senderId: me, receiverId: other },
        { senderId: other, receiverId: me },
      ],
    },
    orderBy: { createdAt: 'asc' },
    skip: (page - 1) * limit,
    take: limit,
  });

  const total = await prisma.message.count({
    where: {
      OR: [
        { senderId: me, receiverId: other },
        { senderId: other, receiverId: me },
      ],
    },
  });

  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: messages,
  };
};

const getAllConversationUsers = async (userId: string) => {
  const result = await prisma.$runCommandRaw({
    aggregate: 'messages',
    pipeline: [
      {
        $match: {
          $or: [
            { senderId: { $oid: userId } },
            { receiverId: { $oid: userId } },
          ],
        },
      },
      {
        $sort: { createdAt: -1 },
      },
      {
        $project: {
          otherUser: {
            $cond: [
              { $eq: ['$senderId', { $oid: userId }] },
              '$receiverId',
              '$senderId',
            ],
          },
          content: 1,
          createdAt: 1,
        },
      },
      {
        $group: {
          _id: '$otherUser',
          lastMessageAt: { $first: '$createdAt' },
          lastMessage: { $first: '$content' },
          lastFiles: { $first: '$fileUrls' },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userData',
        },
      },
      {
        $unwind: '$userData',
      },
      {
        $project: {
          _id: '$userData._id',
          firstName: '$userData.firstName',
          lastName: '$userData.lastName',
          profile: '$userData.profile',
          email: '$userData.email',
          lastMessage: 1,
          lastMessageAt: 1,
        },
      },
      { $sort: { lastMessageAt: -1 } },
    ],
    cursor: {},
  });
  const convertedData = (
    result?.cursor as { firstBatch: any[] }
  )?.firstBatch?.map(item => {
    const newData = {
      ...item,
      id: item?._id?.$oid,
      lastMessageAt: item.lastMessageAt.$date,
    };
    delete newData._id;
    return newData;
  });
  return convertedData;
};

const getAllConversationList = async (userId: string , page: number, limit: number) => {
  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },

    include: {

      user1: { select: { id: true, firstName: true, lastName: true , profileImage: true} },
      user2: { select: { id: true, firstName: true, lastName: true , profileImage: true} },
    },
    orderBy: { updatedAt: 'desc' },
    skip: (page - 1) * limit,
    take: limit,
  });

  const total = await prisma.conversation.count({
    where: {
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },
  });

   return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: conversations.map(conversation => {
      const otherUser =
        conversation.user1Id === userId ? conversation.user2 : conversation.user1;
      return {
        id: conversation.id,
        lastMessage: conversation.lastMessage,
        updatedAt: conversation.updatedAt,
        user: otherUser,
      };
    }),
  };
};


const markMessageAsRead = async (messageId: string, userId: string) => {
  const message = await prisma.message.findUniqueOrThrow({
    where: { id: messageId },
  });

  if (message.receiverId !== userId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'You are not allowed to mark this message',
    );
  }

  const updatedMessage = await prisma.message.update({
    where: { id: messageId },
    data: { isRead: true },
  });

  return updatedMessage;
};

const deleteMessage = async (messageId: string, userId: string) => {
  const message = await prisma.message.findUniqueOrThrow({
    where: { id: messageId },
  });

  if (message.senderId !== userId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'You can only delete your own messages',
    );
  }

  await prisma.message.delete({
    where: { id: messageId },
  });

  return { message: 'Message deleted successfully' };
};

export const MessageServices = {
  getAllConversationList, 
  sendMessage,
  getConversation,
  markMessageAsRead,
  deleteMessage,
  getAllConversationUsers,
};
