/**
 * SQLite Database Backup Script
 *
 * Usage:  npm run backup
 * Schedule with cron for automated backups, e.g.:
 *   0 2 * * * cd /path/to/backend && npm run backup
 *
 * Keeps the last N backups (default 7). Set BACKUP_KEEP env var to override.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import prisma from '../src/lib/prisma.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.resolve(__dirname, '..', 'prisma', 'dev.db');
const BACKUP_DIR = path.resolve(__dirname, '..', 'backups');
const MAX_BACKUPS = parseInt(process.env.BACKUP_KEEP, 10) || 7;

async function run() {
  if (!fs.existsSync(DB_PATH)) {
    console.error(`Database file not found: ${DB_PATH}`);
    process.exit(1);
  }

  // Ensure backup directory exists
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }

  // Create timestamped backup using VACUUM INTO — produces a consistent,
  // standalone copy even when WAL mode is active and the DB is in use.
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(BACKUP_DIR, `dev-${timestamp}.db`);

  try {
    await prisma.$executeRawUnsafe(`VACUUM INTO '${backupFile.replace(/'/g, "''")}'`);
  } catch (err) {
    console.error('VACUUM INTO failed:', err.message);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }

  const sizeMB = (fs.statSync(backupFile).size / (1024 * 1024)).toFixed(2);
  console.log(`Backup created: ${backupFile} (${sizeMB} MB)`);

  // Prune old backups — keep only the latest MAX_BACKUPS
  const backups = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.startsWith('dev-') && f.endsWith('.db'))
    .sort()
    .reverse();

  if (backups.length > MAX_BACKUPS) {
    const toDelete = backups.slice(MAX_BACKUPS);
    for (const file of toDelete) {
      fs.unlinkSync(path.join(BACKUP_DIR, file));
      console.log(`Pruned old backup: ${file}`);
    }
  }

  console.log(`Backups retained: ${Math.min(backups.length, MAX_BACKUPS)} / ${MAX_BACKUPS} max`);
}

run();
