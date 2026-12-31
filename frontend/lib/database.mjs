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

  const query = async (sql, params) => {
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

  // A query run on every search is compiled once: query.prepared(sql) returns
  // a function that runs it with the parameters it is given. Each run must
  // give every parameter, as a statement keeps those of its last run.
  query.prepared = (sql) => {
    let preparing;

    const prepare = async () => {
      const db = await open();
      preparing ??= new Promise((resolve, reject) => {
        const statement = db.prepare(sql, (err) => {
          if (err) {
            preparing = undefined;
            reject(err);
          } else {
            resolve(statement);
          }
        });
      });
      return preparing;
    };

    return async (params) => {
      const statement = await prepare();
      return new Promise((resolve, reject) => {
        statement.all(params, (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve(rows);
          }
        });
      });
    };
  };

  return query;
};
