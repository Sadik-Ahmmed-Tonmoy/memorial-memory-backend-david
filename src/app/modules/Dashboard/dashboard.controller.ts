import  httpStatus  from 'http-status';
import { DashboardService } from "./dashboard.service";
import catchAsync from '../../utils/catchAsync';
import { Request, Response } from 'express';
import sendResponse from '../../utils/sendResponse';


const getAllDashboardCounts = catchAsync(async (req: Request, res: Response) => {
    const result = await DashboardService.getAllDashboardCounts();
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Dashboard counts fetched successfully',
        data: result,
    });
});

const getDailyEarnings = catchAsync(async (req: Request, res: Response) => {
      const range = (req.query.range as string) || "month";
    const result = await DashboardService.getEarningsByRange(range as "day" | "week" | "month" | "year");
    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Daily earnings fetched successfully',
        data: result,
    });
});

export const DashboardController =  {
    getAllDashboardCounts,
    getDailyEarnings,   
};