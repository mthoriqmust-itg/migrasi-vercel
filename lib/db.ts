import mysql, { Pool } from "mysql2/promise";

const globalForDb = globalThis as unknown as {
  tidbPool?: Pool;
};

function createPool(): Pool {
  return mysql.createPool({
    host: process.env.TIDB_HOST,
    port: Number(process.env.TIDB_PORT || "4000"),
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    idleTimeout: 60000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    ssl: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
    },
  });
}

export const dbPool: Pool = globalForDb.tidbPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.tidbPool = dbPool;
}