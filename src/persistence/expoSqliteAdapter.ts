import * as SQLite from 'expo-sqlite';
import { SqlBindValue, SqlDatabase } from './db';
import { initializeSchemaAndSeed, VAULT_DB_NAME } from './schema';

class ExpoSqliteAdapter implements SqlDatabase {
  constructor(private readonly db: SQLite.SQLiteDatabase) {}

  async execAsync(sql: string): Promise<void> {
    await this.db.execAsync(sql);
  }

  async runAsync(sql: string, params: SqlBindValue[] = []) {
    const result = await this.db.runAsync(sql, params);
    return {
      changes: result.changes,
      lastInsertRowId: result.lastInsertRowId,
    };
  }

  async getFirstAsync<T>(sql: string, params: SqlBindValue[] = []): Promise<T | null> {
    return this.db.getFirstAsync<T>(sql, params);
  }

  async getAllAsync<T>(sql: string, params: SqlBindValue[] = []): Promise<T[]> {
    return this.db.getAllAsync<T>(sql, params);
  }

  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    await this.db.withExclusiveTransactionAsync(async () => {
      await task();
    });
  }
}

let cachedDb: SqlDatabase | null = null;
let openPromise: Promise<SqlDatabase> | null = null;

export async function getVaultDb(): Promise<SqlDatabase> {
  if (cachedDb) return cachedDb;
  if (openPromise) return openPromise;

  openPromise = (async () => {
    const nativeDb = await SQLite.openDatabaseAsync(VAULT_DB_NAME);
    const adapter = new ExpoSqliteAdapter(nativeDb);
    await initializeSchemaAndSeed(adapter);
    cachedDb = adapter;
    openPromise = null;
    return adapter;
  })().catch((err) => {
    openPromise = null;
    throw err;
  });

  return openPromise;
}

export async function resetVaultDbConnection(): Promise<void> {
  cachedDb = null;
  openPromise = null;
}
