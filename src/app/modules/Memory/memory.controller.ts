import httpStatus from 'http-status';
import { Request, Response } from 'express';
import { memoryService } from './memory.service';
import sendResponse from '../../utils/sendResponse';

const createMemory = async (req: Request, res: Response) => {
  const payload = req.body;
  const userId = req.user.id;
  payload.userId = userId;
  const files = req.files as {
    profilePhoto?: any[];
    coverPhoto?: any[];
    photos?: any[];
    videos?: any[];
  };
  console.log(payload);
  const memory = await memoryService.createMemoryInDB(
    payload,
    files,
    userId
  );
  
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Memory created successfully',
    data: memory,
  });
};

const updateMemory = async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = req.body;
  const deletedPhotosIds = payload.deletedPhotos || []; // Now expects photo IDs
  const deletedVideosUrls = payload.deletedVideos || [];

  const files = req.files as {
    profilePhoto?: any[];
    coverPhoto?: any[];
    photos?: any[];
    videos?: any[];
  };
  
  const memory = await memoryService.updateMemoryInDB(
    id,
    payload,
    deletedPhotosIds,
    deletedVideosUrls,
    files
  );
  
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Memory updated successfully',
    data: memory,
  });
};

const getMemoryUsingOrderNo = async (req: Request, res: Response) => {
  const { orderNo } = req.params;
  const memory = await memoryService.getMemoryUsingOrderNo(orderNo);
  if (!memory) {
    return sendResponse(res, {
      statusCode: httpStatus.NOT_FOUND,
      success: false,
      message: 'Memory not found',
      data: null,
    });
  }
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Memory fetched successfully',
    data: memory,
  });
};

  const getAllMemories = async (req: Request, res: Response) => {
    const searchTerm = req.query.searchTerm as string || '';
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 10;
    const result = await memoryService.getAllMemories(searchTerm, page, limit);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Memories fetched successfully',
        data: result,
    });
}

const dashboardCountsForUser = async (req: Request, res: Response) => {
  const userId = req.user.id;
  const result = await memoryService.dashboardCountsForUser(userId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Dashboard counts fetched successfully',
    data: result,
  });
};

const getAllMyMemories = async (req: Request, res: Response) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page as string, 10) || 1;
  const limit = parseInt(req.query.limit as string, 10) || 10;
  const result = await memoryService.getAllMyMemories(userId, page, limit);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'My memories fetched successfully',
    data: result,
  });
};

export const memoryController = {
  createMemory,
  updateMemory,
  getMemoryUsingOrderNo,
  getAllMemories,
  dashboardCountsForUser,
  getAllMyMemories,
};
