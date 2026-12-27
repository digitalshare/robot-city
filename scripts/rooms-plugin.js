import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { attachRooms } from './rooms.js';

export function roomsPlugin() {
  function setup(server) {
    if (!server.httpServer) return;
    const dir = resolve(server.config.root, '../.robot-city-data');
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    attachRooms(server.httpServer, resolve(dir, 'rooms.sqlite'));
  }
  return { name: 'robot-city-rooms', configureServer: setup, configurePreviewServer: setup };
}
