
import express from 'express';
import { DashboardController } from './dashboard.controller';

const router = express.Router();

router.get('/counts', DashboardController.getAllDashboardCounts);
router.get('/daily-earnings', DashboardController.getDailyEarnings);

export const DashboardRoutes = router;