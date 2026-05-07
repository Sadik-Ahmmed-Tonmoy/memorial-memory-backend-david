import  express  from 'express';
import { TokenController } from './token.controller';
import auth from '../../middlewares/auth';
import { UserRole } from '@prisma/client';


const routes = express.Router();

routes.post('/create',auth(), TokenController.createToken);
routes.get('/',auth(), TokenController.getAllTokens);
routes.patch('/status/:id',auth(UserRole.USER), TokenController.statusUpdate);
routes.get('/user-tickets/:id', TokenController.getAllSingleUserTicketsById);
routes.patch('/reply-message/:id',auth(UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN), TokenController.replyMessageUpdate);

routes.get('/:id', TokenController.findToken);
export const TokenRoutes = routes;