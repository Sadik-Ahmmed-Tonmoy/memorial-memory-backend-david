import { TokenStatus } from '@prisma/client';
import prisma from '../../../shared/prisma';

const createToken = async (userId: string, payload: any) => {
  return prisma.token.create({
    data: {
      userId,
      name: payload.name,
      description: payload.description,
      priorityLevel: payload.priorityLevel,
    },
  });
};

const findToken = async (id: string) => {
  return prisma.token.findUniqueOrThrow({
    where: { id },
    include: {
      user: true,
    },
  });
};

const getAllTokens = async (page: number, limit: number, statusQuery: TokenStatus | undefined | 'ALL', searchTerm: string | undefined) => {
  const whereClause: { [key: string]: any } = statusQuery && statusQuery !== 'ALL'
    ? { status: statusQuery }
    : {};
    // search on name and email
  if (searchTerm) {
    whereClause.OR = [
      { name: { contains: searchTerm, mode: 'insensitive' } },
      { description: { contains: searchTerm, mode: 'insensitive' } },
      { user: { email: { contains: searchTerm, mode: 'insensitive' } } },
    ];
  }
  const tokens = await prisma.token.findMany({
    where: whereClause,
    skip: (page - 1) * limit,
    take: limit,
    include: {
      user: true,
    },
  });
  const total = await prisma.token.count({
    where: whereClause,
  });
  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: tokens,
  };
};

const getAllSingleUserTicketsById = async (
  userId: string,
  page: number,
  limit: number,
) => {
  const tokens = await prisma.token.findMany({
    where: {
      userId,
      // status: TokenStatus.PENDING,
    },
    skip: (page - 1) * limit,
    take: limit,
  });
  const total = await prisma.token.count({
    where: {
      userId,
    },
  });
  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: tokens,
  };
};

const statusUpdate = async (id: string, status: TokenStatus) => {
  const token = await findToken(id);
  if (!token) {
    throw new Error('Token not found');
  }
  return prisma.token.update({
    where: { id },
    data: { status },
  });
};

const replyMessageUpdate = async (id: string, replyMessage: string) => {
  const token = await findToken(id);
  if (!token) {
    throw new Error('Token not found');
  }
  return prisma.token.update({
    where: { id },
    data: { replyMessage, status: TokenStatus.RESOLVED },
  });
};




export const TokenService = {
  createToken,
  findToken,
  getAllTokens,
  statusUpdate,
  getAllSingleUserTicketsById,
  replyMessageUpdate,
};
