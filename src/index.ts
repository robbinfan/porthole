#!/usr/bin/env node
import { start } from './server.js';

// Graceful shutdown
process.on('SIGINT',  () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

await start();
