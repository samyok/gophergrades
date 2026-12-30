import sqlite3 from "sqlite3";

/**
 * Returns a function running a query against the database file at dbPath.
 */
export const createQuery = (dbPath) => {
  const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY);

  return (sql, params) =>
    new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
};
