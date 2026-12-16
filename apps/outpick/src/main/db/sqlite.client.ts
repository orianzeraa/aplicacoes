import Database from 'better-sqlite3';

export interface SqliteClientOptions {
  dbPath: string;
}

/**
 * Abre e configura uma conexão SQLite com WAL, chaves estrangeiras e busy_timeout.
 * Aceita ":memory:" para testes unitários rápidos.
 */
export function createSqliteConnection(options: SqliteClientOptions): Database.Database {
  const db = new Database(options.dbPath);

  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');

  return db;
}
