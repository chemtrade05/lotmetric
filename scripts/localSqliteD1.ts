/// <reference path="./node-builtins.d.ts" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { D1Database, D1PreparedStatement } from '../functions/_lib/env';

/**
 * Lightweight D1Database-compatible wrapper around Node's built-in `node:sqlite`.
 * Runs the exact production `migrations/0001_init.sql` schema for local Vite dev and Vitest tests.
 */
export function createLocalSqliteD1(dbPath: string): {
  d1: D1Database;
  raw: DatabaseSync;
  close: () => void;
} {
  const raw = new DatabaseSync(dbPath);
  raw.exec('PRAGMA foreign_keys = ON;');
  const schemaPath = resolve(process.cwd(), 'migrations/0001_init.sql');
  const schemaSql = readFileSync(schemaPath, 'utf8');
  raw.exec(schemaSql);

  const d1: D1Database = {
    prepare(query: string): D1PreparedStatement {
      let boundValues: SQLInputValue[] = [];
      const stmt: D1PreparedStatement = {
        bind(...values: unknown[]) {
          boundValues = values.map((v) =>
            v === undefined ? null : (v as SQLInputValue),
          );
          return stmt;
        },
        async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
          const prepared = raw.prepare(query);
          const row = prepared.get(...boundValues) as Record<string, unknown> | undefined;
          if (!row) return null;
          const plain = { ...row };
          if (colName) {
            return (plain[colName] as T) ?? null;
          }
          return plain as T;
        },
        async all<T = Record<string, unknown>>(): Promise<{ results: T[]; success: boolean }> {
          const prepared = raw.prepare(query);
          const rows = prepared.all(...boundValues) as Array<Record<string, unknown>>;
          return {
            results: rows.map((r) => ({ ...r }) as T),
            success: true,
          };
        },
        async run(): Promise<{ success: boolean; meta?: { changes?: number } }> {
          const prepared = raw.prepare(query);
          const info = prepared.run(...boundValues);
          return {
            success: true,
            meta: { changes: Number(info.changes ?? 0) },
          };
        },
      };
      return stmt;
    },
  };

  return {
    d1,
    raw,
    close: () => raw.close(),
  };
}
