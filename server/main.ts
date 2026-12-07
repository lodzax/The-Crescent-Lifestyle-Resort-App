// Server entry point.
//   node server.cjs serve [config.json]   run the web application (default)
//   node server.cjs admin   create the administrator, or reset its password (CRESCENT_ADMIN_* variables)
// Settings come from that file (or the one named by CRESCENT_CONFIG), else from environment variables.
import fs from 'node:fs';
import path from 'node:path';
import { format } from 'node:util';
import { createApp } from './app';
import { createPool, DbConfig, initSchema, upsertAdmin } from './db';
import { passwordProblem } from '../src/auth';

interface Config { port: number; db: DbConfig; staticDir?: string; logFile?: string }

function loadConfig(): Config {
  const file = process.argv[3] || process.env.CRESCENT_CONFIG || path.join(process.cwd(), 'config.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  return {
    port: Number(process.env.PORT) || 8080,
    db: {
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'crescent',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'crescent',
    },
  };
}

async function main() {
  const command = process.argv[2] || 'serve';
  const config = loadConfig();
  // Run by Windows Task Scheduler there is no console, so keep a log file
  if (command === 'serve' && config.logFile) {
    if (fs.existsSync(config.logFile) && fs.statSync(config.logFile).size > 5_000_000) fs.renameSync(config.logFile, `${config.logFile}.old`);
    const log = fs.createWriteStream(config.logFile, { flags: 'a' });
    const write = (...args: unknown[]) => { log.write(`${format(...args)}\n`); };
    console.log = write;
    console.error = write;
  }
  const pool = createPool(config.db);

  // MySQL may still be starting after a reboot, so wait for it
  for (let attempt = 1; ; attempt++) {
    try { await initSchema(pool); break; }
    catch (e: any) {
      if (attempt >= 60) throw e;
      console.log(`Waiting for the database (${e.code || e.message})`);
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  if (command === 'admin') {
    const { CRESCENT_ADMIN_NAME: name = 'Administrator', CRESCENT_ADMIN_EMAIL: email = '', CRESCENT_ADMIN_PASSWORD: password = '' } = process.env;
    if (!/^\S+@\S+\.\S+$/.test(email) || passwordProblem(password)) throw new Error('Set CRESCENT_ADMIN_EMAIL and a CRESCENT_ADMIN_PASSWORD of at least 8 characters.');
    await upsertAdmin(pool, name, email, password);
    console.log(`Administrator ${email} is ready.`);
    await pool.end();
    return;
  }

  const staticDir = path.resolve(config.staticDir || path.join(process.cwd(), 'dist'));
  createApp(pool, staticDir).listen(config.port, '0.0.0.0', () => console.log(`${new Date().toISOString()} The Crescent Lifestyle is listening on port ${config.port}`));
}

main().catch(e => { console.error(e); setTimeout(() => process.exit(1), 200); });
