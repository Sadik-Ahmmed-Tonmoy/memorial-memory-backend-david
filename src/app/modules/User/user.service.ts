import httpStatus from 'http-status';
import ApiError from '../../../errors/ApiErrors';
import prisma from '../../../shared/prisma';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import uploadToDigitalOcean from '../../../helpars/uploadToDigitalOcean';
import { deleteFromDigitalOceanAWS } from '../../utils/uploadToDigitalOceanAWS';

const updateUser = async (id: string, payload: any, file: any) => {
  let uploadedProfileImageUrl;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }
  try {
    if (file) {
      uploadedProfileImageUrl = await uploadToDigitalOcean(file);
      payload.profileImage = uploadedProfileImageUrl;
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        firstName: payload.firstName,
        lastName: payload.lastName,
        profileImage: uploadedProfileImageUrl ? uploadedProfileImageUrl : user.profileImage,
      },
    });
    return updatedUser;
  } catch (error) {
    // Rollback uploaded files
    const rollbackTasks: Promise<any>[] = [];

    if (uploadedProfileImageUrl) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(uploadedProfileImageUrl).catch(() => {}),
      );
    }

    await Promise.all(rollbackTasks);

    throw error;
  }
};

const getAllUsers = async (searchTerm: string, page: number, limit: number) => {
  const whereClause = searchTerm
    ? {
        OR: [
          {
            firstName: {
              contains: searchTerm,
              mode: Prisma.QueryMode.insensitive,
            },
          },
          {
            lastName: {
              contains: searchTerm,
              mode: Prisma.QueryMode.insensitive,
            },
          },
          {
            email: { contains: searchTerm, mode: Prisma.QueryMode.insensitive },
          },
        ],
        role: UserRole.USER,
      }
    : {
        role: UserRole.USER,
      };
  const users = await prisma.user.findMany({
    where: whereClause,
    skip: (page - 1) * limit,
    take: limit,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      profileImage: true,
      status: true,
    },
  });
  const total = await prisma.user.count({ where: whereClause });

  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: users,
  };
};

const getUserById = async (id: string) => {
  const user = await prisma.user.findUnique({
    where: { id },
  });

  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }

  const { password, ...rest } = user; // Exclude password
  return rest;
};

const statusUpdate = async (id: string, status: UserStatus) => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new ApiError(httpStatus.NOT_FOUND, 'User not found');
  }
  const blockedUser = await prisma.user.update({
    where: { id },
    data: { status },
  });
  return blockedUser;
};

export const UserService = {
  updateUser,
  getAllUsers,
  getUserById,
  statusUpdate,
};
