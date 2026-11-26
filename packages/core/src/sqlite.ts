import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Strictly read-only SQLite query helper with zero native C++ addon dependencies.
 * Prefers Node 22.14+/24 built-in `node:sqlite`, falling back to system `sqlite3 -readonly -json`.
 */
export async function querySqliteReadonly<T extends Record<string, unknown>>(
  dbPath: string,
  sql: string
): Promise<T[]> {
  if (!fs.existsSync(dbPath)) return [];

  try {
    // Dynamic specifier prevents bundlers from hard-failing if node:sqlite is absent on older runtimes
    const modName = 'node:' + 'sqlite';
    const sqliteMod = (await import(/* @vite-ignore */ modName)) as {
      DatabaseSync?: new (path: string, opts?: { readOnly?: boolean }) => {
        prepare: (q: string) => { all: () => T[] };
        close: () => void;
      };
    };

    if (sqliteMod.DatabaseSync) {
      const db = new sqliteMod.DatabaseSync(dbPath, { readOnly: true });
      try {
        return db.prepare(sql).all();
      } finally {
        db.close();
      }
    }
  } catch {
    // Fall through to sqlite3 CLI
  }

  try {
    const { stdout } = await execFileAsync('sqlite3', ['-readonly', '-json', dbPath, sql], {
      timeout: 3000,
      maxBuffer: 2 * 1024 * 1024,
    });
    const trimmed = stdout.trim();
    if (!trimmed) return [];
    return JSON.parse(trimmed) as T[];
  } catch {
    return [];
  }
}
