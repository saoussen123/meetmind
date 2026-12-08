import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

// socket.io gateways with the same CORS origin as the HTTP API (FRONTEND_URL)
export class CorsIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly origin: string,
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    // IoAdapter fills in the other defaults (path, etc.)
    return super.createIOServer(port, {
      ...options,
      cors: { origin: this.origin },
    } as ServerOptions) as Server;
  }
}
