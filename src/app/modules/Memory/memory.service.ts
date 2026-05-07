import httpStatus from 'http-status';
import ApiError from '../../../errors/ApiErrors';
import uploadToDigitalOcean from '../../../helpars/uploadToDigitalOcean';
import { deleteFromDigitalOceanAWS } from '../../utils/uploadToDigitalOceanAWS';
import { Prisma } from '@prisma/client';
import prisma from '../../../shared/prisma';



const createMemoryInDB = async (
  payload: any,
  files: Record<string, Express.Multer.File[]>,
  userId: string,
) => {
  let uploadedProfileImageUrl: string | null = null;
  let uploadedCoverImageUrl: string | null = null;
  let uploadedPhotos: { imageUrl: string; description?: string | null }[] = [];
  let uploadedVideos: string[] = [];
console.log(payload);
  // Parse photo descriptions if they exist
  let photoDescriptions: Record<number, string> = {}; 
  if (payload.photoDescriptions) {
    try {
      photoDescriptions = typeof payload.photoDescriptions === 'string' 
        ? JSON.parse(payload.photoDescriptions) 
        : payload.photoDescriptions;
    } catch (error) {
      console.error('Error parsing photo descriptions:', error);
    }
  }

  // Get profile & cover photos
  const profilePhoto = files?.profilePhoto?.[0] || null;
  const coverPhoto = files?.coverPhoto?.[0] || null;
  const photos = files?.photos || [];
  const videos = files?.videos || [];

  if (!profilePhoto) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Profile photo is required');
  }

  if (!coverPhoto) {
    throw new ApiError(httpStatus.BAD_REQUEST, 'Cover photo is required');
  }

  const myOrders = await prisma.order.findMany({
    where: {
      userId: userId,
    },
    select: {
      id: true,
      paymentId: true,
      orderNo: true,
      isUsed: true,
      qrCode: true,
    },
  });

  if (myOrders.length === 0) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'You have no orders. Please purchase an order to create a memory.',
    );
  }

  if (myOrders.every(order => order.isUsed)) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'All your orders have been used. Please purchase a new order to create a memory.',
    );
  }

  const myActiveOrder = myOrders.find(order => !order.isUsed);
  if (!myActiveOrder) {
    throw new ApiError(
      httpStatus.FORBIDDEN,
      'You have no active orders. Please purchase an order to create a memory.',
    );
  }

  try {
    // Upload profile photo
    uploadedProfileImageUrl = await uploadToDigitalOcean(profilePhoto);
    payload.profilePhoto = uploadedProfileImageUrl;

    // Upload cover photo
    uploadedCoverImageUrl = await uploadToDigitalOcean(coverPhoto);
    payload.coverPhoto = uploadedCoverImageUrl;

    // Upload additional photos with descriptions
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      const photoUrl = await uploadToDigitalOcean(photo);
      uploadedPhotos.push({
        imageUrl: photoUrl,
        description: photoDescriptions[i] || null
      });
    }

    // Upload additional videos
    for (const video of videos) {
      const videoUrl = await uploadToDigitalOcean(video);
      uploadedVideos.push(videoUrl);
    }

    const memory = await prisma.$transaction(async tx => {
      // mark order used
      await tx.order.update({
        where: { id: myActiveOrder.id },
        data: { isUsed: true },
      });

      // Create memory with photos relation
      const createdMemory = await tx.memory.create({
        data: {
          fullName: payload.fullName,
          profilePhoto: uploadedProfileImageUrl,
          coverPhoto: uploadedCoverImageUrl,
          videos: uploadedVideos,
          userId,
          ...(payload.dateOfBirth && {
            dateOfBirth: new Date(payload.dateOfBirth),
          }),
          ...(payload.dateOfDeath && {
            dateOfDeath: new Date(payload.dateOfDeath),
          }),
          bio: payload.bio || '',
          country: payload.country || '',
          city: payload.city || '',
          relation: payload.relation || '',
          privacy: payload.privacy || 'PUBLIC',
          qrCode: myActiveOrder.qrCode,
          orderNo: myActiveOrder.orderNo,
          photos: {
            create: uploadedPhotos.map(photo => ({
              imageUrl: photo.imageUrl,
              description: photo.description
            }))
          }
        },
        include: {
          photos: true // Include photos in the response
        }
      });

      return createdMemory;
    });

    return memory;
  } catch (error) {
    // Rollback uploaded files
    const rollbackTasks: Promise<any>[] = [];

    if (uploadedProfileImageUrl) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(uploadedProfileImageUrl).catch(() => {}),
      );
    }
    if (uploadedCoverImageUrl) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(uploadedCoverImageUrl).catch(() => {}),
      );
    }
    
    // Rollback uploaded photos
    for (const photo of uploadedPhotos) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(photo.imageUrl).catch(() => {}),
      );
    }

    await Promise.all(rollbackTasks);

    throw error;
  }
};

const updateMemoryInDB = async (
  id: string,
  payload: any,
  deletedPhotosIds: string[], // Changed from URLs to IDs
  deletedVideosUrls: string[],
  files: Record<string, Express.Multer.File[]>,
) => {
  const memory = await prisma.memory.findUnique({
    where: { id },
    include: {
      photos: true // Include photos to get their URLs
    }
  });

  if (!memory) {
    throw new ApiError(httpStatus.NOT_FOUND, 'Memory not found');
  }

  let uploadedProfileImageUrl: string | null = null;
  let uploadedCoverImageUrl: string | null = null;
  let uploadedPhotos: { imageUrl: string; description?: string | null}[] = [];
  let uploadedVideos: string[] = [];
  const filesToDeleteFromCloud: string[] = [];

  // Parse photo descriptions for new photos
  let photoDescriptions: Record<number, string> = {};
  if (payload.photoDescriptions) {
    try {
      photoDescriptions = typeof payload.photoDescriptions === 'string'
        ? JSON.parse(payload.photoDescriptions)
        : payload.photoDescriptions;
    } catch (error) {
      console.error('Error parsing photo descriptions:', error);
    }
  }

  // Parse photo descriptions updates for existing photos
  let photoDescriptionUpdates: Record<string, string> = {};
  if (payload.photoDescriptionUpdates) {
    try {
      photoDescriptionUpdates = typeof payload.photoDescriptionUpdates === 'string'
        ? JSON.parse(payload.photoDescriptionUpdates)
        : payload.photoDescriptionUpdates;
    } catch (error) {
      console.error('Error parsing photo description updates:', error);
    }
  }

  // Get files
  const profilePhoto = files?.profilePhoto?.[0] || null;
  const coverPhoto = files?.coverPhoto?.[0] || null;
  const photos = files?.photos || [];
  const videos = files?.videos || [];

  try {
    // Handle deleted photos
    if (deletedPhotosIds.length > 0) {
      // Get URLs of photos to delete
      const photosToDelete = memory.photos.filter(p => deletedPhotosIds.includes(p.id));
      filesToDeleteFromCloud.push(...photosToDelete.map(p => p.imageUrl));
      
      // Delete photo records from database
      await prisma.memoryPhoto.deleteMany({
        where: {
          id: { in: deletedPhotosIds }
        }
      });
    }

    // Update existing photo descriptions
    if (Object.keys(photoDescriptionUpdates).length > 0) {
      for (const [photoId, description] of Object.entries(photoDescriptionUpdates)) {
        await prisma.memoryPhoto.update({
          where: { id: photoId },
          data: { description }
        });
      }
    }

    // Handle deleted videos
    if (deletedVideosUrls.length > 0) {
      filesToDeleteFromCloud.push(...deletedVideosUrls);
      payload.videos = (memory.videos || []).filter(
        url => !deletedVideosUrls.includes(url)
      );
    }

    if (profilePhoto) {
      uploadedProfileImageUrl = await uploadToDigitalOcean(profilePhoto);
      payload.profilePhoto = uploadedProfileImageUrl;
      if (memory.profilePhoto) {
        filesToDeleteFromCloud.push(memory.profilePhoto);
      }
    }

    if (coverPhoto) {
      uploadedCoverImageUrl = await uploadToDigitalOcean(coverPhoto);
      payload.coverPhoto = uploadedCoverImageUrl;
      if (memory.coverPhoto) {
        filesToDeleteFromCloud.push(memory.coverPhoto);
      }
    }

    // Upload new photos with descriptions
    for (let i = 0; i < photos.length; i++) {
      const photo = photos[i];
      const photoUrl = await uploadToDigitalOcean(photo);
      uploadedPhotos.push({
        imageUrl: photoUrl,
        description: photoDescriptions[i] || null
      });
    }

    // Upload new videos
    for (const video of videos) {
      const videoUrl = await uploadToDigitalOcean(video);
      uploadedVideos.push(videoUrl);
    }

    // Update memory
    const updatedMemory = await prisma.memory.update({
      where: { id },
      data: {
        fullName: payload.fullName,
        ...(payload.profilePhoto && { profilePhoto: payload.profilePhoto }),
        ...(payload.coverPhoto && { coverPhoto: payload.coverPhoto }),
        ...(payload.videos && { videos: payload.videos }),
        ...(payload.dateOfBirth && {
          dateOfBirth: new Date(payload.dateOfBirth),
        }),
        ...(payload.dateOfDeath && {
          dateOfDeath: new Date(payload.dateOfDeath),
        }),
        bio: payload.bio,
        country: payload.country,
        city: payload.city,
        relation: payload.relation,
        privacy: payload.privacy,
        photos: {
          create: uploadedPhotos.map(photo => ({
            imageUrl: photo.imageUrl,
            description: photo.description
          }))
        }
      },
      include: {
        photos: true
      }
    });

    // Delete old files from cloud
    const deleteTasks = filesToDeleteFromCloud.map(fileUrl =>
      deleteFromDigitalOceanAWS(fileUrl).catch(() => {})
    );
    await Promise.all(deleteTasks);

    return updatedMemory;
  } catch (error) {
    // Rollback uploaded files
    const rollbackTasks: Promise<any>[] = [];
    
    if (uploadedProfileImageUrl) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(uploadedProfileImageUrl).catch(() => {})
      );
    }
    if (uploadedCoverImageUrl) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(uploadedCoverImageUrl).catch(() => {})
      );
    }
    
    for (const photo of uploadedPhotos) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(photo.imageUrl).catch(() => {})
      );
    }
    
    for (const videoUrl of uploadedVideos) {
      rollbackTasks.push(
        deleteFromDigitalOceanAWS(videoUrl).catch(() => {})
      );
    }

    await Promise.all(rollbackTasks);
    throw error;
  }
};

// Update getAllMemories to include photos with descriptions
const getAllMemories = async (searchTerm: string, page: number, limit: number) => {
  const whereClause = searchTerm
    ? {
        OR: [ 
          {
            fullName: {
              contains: searchTerm,
              mode: Prisma.QueryMode.insensitive,
            },
          },
          { 
            bio: {
              contains: searchTerm,
              mode: Prisma.QueryMode.insensitive,
            },
          },
          { 
            country: {
              contains: searchTerm,
              mode: Prisma.QueryMode.insensitive,
            },
          },
        ],
      }
    : {};

  const memories = await prisma.memory.findMany({
    where: whereClause,
    skip: (page - 1) * limit,
    take: limit,
    include: {
      photos: true // Include photos with descriptions
    }
  });

  const total = await prisma.memory.count({ where: whereClause });

  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: memories,
  };
};

// Update getMemoryUsingOrderNo to include photos
const getMemoryUsingOrderNo = async (orderNo: string) => {
  const memory = await prisma.memory.findUnique({
    where: { orderNo },
    include: {
      photos: true // Include photos with descriptions
    }
  });
  return memory;
};

const dashboardCountsForUser = async (userId: string) => {
  const totalMemories = await prisma.memory.count({
    where: { userId },
  });
  const totalOrders = await prisma.order.count({
    where: { userId },
  });
  const usedOrders = await prisma.order.count({
    where: { userId, isUsed: true },
  });
  const unusedOrders = await prisma.order.count({
    where: { userId, isUsed: false },
  });
  return {
    totalMemories,
    totalOrders,
    usedOrders,
    unusedOrders,
  };
};

const getAllMyMemories = async (userId: string, page: number, limit: number) => {
  const memories = await prisma.memory.findMany({
    where: { userId },
    skip: (page - 1) * limit,
    take: limit,
  });
  const total = await prisma.memory.count({
    where: { userId },
  });
  return {
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
    data: memories,
  };
};
// Update getAllMyMemories to include photos
// const getAllMyMemories = async (userId: string, page: number, limit: number) => {
//   const memories = await prisma.memory.findMany({
//     where: { userId },
//     skip: (page - 1) * limit,
//     take: limit,
//     include: {
//       photos: true // Include photos with descriptions
//     }
//   });

//   const total = await prisma.memory.count({
//     where: { userId },
//   });

//   return {
//     meta: {
//       total,
//       page,
//       limit,
//       totalPages: Math.ceil(total / limit),
//     },
//     data: memories,
//   };
// };

export const memoryService = {
  createMemoryInDB,
  updateMemoryInDB,
  getMemoryUsingOrderNo,
  getAllMyMemories,
  getAllMemories,
  dashboardCountsForUser,
};

