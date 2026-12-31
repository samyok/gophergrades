import sqlite3 from "sqlite3";

/**
 * Returns a function running a query against the database file at dbPath.
 *
 * The file is opened on the first query. A file that cannot be opened fails
 * that query and is tried again on the next one, so a database that is put
 * back is picked up without a restart.
 */
export const createQuery = (dbPath) => {
  let opening;

  const open = () => {
    opening ??= new Promise((resolve, reject) => {
      const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
        if (err) {
          opening = undefined;
          reject(err);
        } else {
          resolve(db);
        }
      });
    });
    return opening;
  };

  return async (sql, params) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      db.all(sql, params, (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  };
};
