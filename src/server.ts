import { createServer, Server as HTTPServer } from 'http';
import app from './app';

import config from './config';
import { initSocket } from './app/utils/socket';
import { initiateSuperAdmin } from './app/DB';
const port = config.port || 5000;

async function main() {
  const server: HTTPServer = createServer(app).listen(port, async () => {
    console.log('🚀 Server is running on port', port);
    await initiateSuperAdmin();
  });

  const io = initSocket(server);

  io.on('connection', socket => {
    console.log('User connected:', socket.id);
    socket.on('register', (userId: string) => {
      console.log(userId, 'coming from client');
      socket.join(userId);
      socket.emit('register', `You are registered with ID: ${userId}`);
    });
    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
    });
  });

  const exitHandler = () => {
    if (server) {
      server.close(() => {
        console.info('Server closed!');
      });
    }
    process.exit(1);
  };

  process.on('uncaughtException', error => {
    console.log(error);
    exitHandler();
  });

  process.on('unhandledRejection', error => {
    console.log(error);
    exitHandler();
  });
}

main();
