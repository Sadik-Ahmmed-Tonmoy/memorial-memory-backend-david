import  httpStatus  from 'http-status'
import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import { TokenService } from "./token.service";
import sendResponse from "../../utils/sendResponse";
import { TokenStatus } from '@prisma/client';


const createToken = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?.id;
  const tokenData = req.body;
  const result = await TokenService.createToken(userId, tokenData);
    sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Token created successfully',
    data: result,
  });
});

const findToken = catchAsync(async (req: Request, res: Response) => {
    const id = req.params.id;
    const result = await TokenService.findToken(id);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Token fetched successfully',
        data: result,
    });
});


const getAllTokens = catchAsync(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 10;
    const statusQuery = req.query.status as TokenStatus | undefined | 'ALL';
    const searchTerm = req.query.searchTerm as string | undefined;

    const result = await TokenService.getAllTokens(page, limit, statusQuery, searchTerm);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Tokens fetched successfully',
        data: result,
    });
});

const statusUpdate = catchAsync(async (req: Request, res: Response) => {    
    const id = req.params.id;
    const status = req.body.status;
    const result = await TokenService.statusUpdate(id, status);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Token status updated successfully',
        data: result,
    });
});

const getAllSingleUserTicketsById = catchAsync(async (req: Request, res: Response) => {
    const userId = req?.params?.id as string | undefined;
    if (!userId) {
        return sendResponse(res, {
            statusCode: httpStatus.BAD_REQUEST,
            success: false,
            message: 'User ID is required',
            data: null,
        });
    }
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 10;
    const result = await TokenService.getAllSingleUserTicketsById(userId, page, limit);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'User tickets fetched successfully',
        data: result,
    });
});

const replyMessageUpdate = catchAsync(async (req: Request, res: Response) => {    
    const id = req.params.id;
    const replyMessage = req.body.replyMessage;
    const result = await TokenService.replyMessageUpdate(id, replyMessage);
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Token reply message updated successfully',
        data: result,
    });
});

export const TokenController = {
  createToken,
  findToken,
  getAllTokens,
  statusUpdate,
  replyMessageUpdate,
  getAllSingleUserTicketsById,
};
