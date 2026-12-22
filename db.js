(() => {
  'use strict';

  const DATABASE_NAME = 'pill-tracker';
  const DATABASE_VERSION = 1;
  const PILL_STORE = 'pills';
  const DOSE_STORE = 'doses';
  let databasePromise;

  function storageError(message, cause) {
    const error = new Error(message);
    if (cause) error.cause = cause;
    return error;
  }

  function makeId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  function openDatabase() {
    if (!('indexedDB' in globalThis)) {
      return Promise.reject(storageError('This browser does not support local database storage.'));
    }
    if (databasePromise) return databasePromise;

    databasePromise = new Promise((resolve, reject) => {
      let request;
      try {
        request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        reject(storageError('The local pill database could not be opened.', error));
        return;
      }

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(PILL_STORE)) {
          database.createObjectStore(PILL_STORE, { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains(DOSE_STORE)) {
          const doses = database.createObjectStore(DOSE_STORE, { keyPath: 'id' });
          doses.createIndex('pillId', 'pillId', { unique: false });
          doses.createIndex('takenAt', 'takenAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          databasePromise = undefined;
        };
        resolve(database);
      };
      request.onerror = () => reject(storageError('The local pill database could not be opened.', request.error));
      request.onblocked = () => reject(storageError('The local pill database is busy in another tab. Close other Pill Tracker tabs and try again.'));
    }).catch((error) => {
      databasePromise = undefined;
      throw error;
    });

    return databasePromise;
  }

  async function transact(storeNames, mode, action) {
    let database;
    try {
      database = await openDatabase();
      return await new Promise((resolve, reject) => {
        let transaction;
        let result;
        try {
          transaction = database.transaction(storeNames, mode);
          const request = action(transaction);
          if (request && 'onsuccess' in request) {
            request.onsuccess = () => { result = request.result; };
          }
        } catch (error) {
          reject(storageError('The local pill data could not be accessed.', error));
          return;
        }

        transaction.oncomplete = () => resolve(result);
        transaction.onerror = () => reject(storageError('The local pill data could not be saved or read.', transaction.error));
        transaction.onabort = () => reject(storageError('The local pill data change was cancelled.', transaction.error));
      });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('The local pill')) throw error;
      throw storageError('The local pill data could not be saved or read.', error);
    }
  }

  const api = {
    open: openDatabase,

    async addPill(pill) {
      const record = { ...pill, id: pill.id || makeId() };
      await transact([PILL_STORE], 'readwrite', (tx) => tx.objectStore(PILL_STORE).add(record));
      return record;
    },
    async getPill(id) {
      return transact([PILL_STORE], 'readonly', (tx) => tx.objectStore(PILL_STORE).get(id));
    },
    async getAllPills() {
      return transact([PILL_STORE], 'readonly', (tx) => tx.objectStore(PILL_STORE).getAll());
    },
    async updatePill(pill) {
      if (!pill?.id) throw storageError('A pill ID is required to update a pill.');
      await transact([PILL_STORE], 'readwrite', (tx) => tx.objectStore(PILL_STORE).put({ ...pill }));
      return pill;
    },
    setPillLastNotifiedDueAt(pillId, dueAt) {
      if (dueAt !== null && !Number.isFinite(dueAt)) {
        return Promise.reject(storageError('The notified due time must be a timestamp or null.'));
      }
      return transact([PILL_STORE], 'readwrite', (tx) => {
        const store = tx.objectStore(PILL_STORE);
        const request = store.get(pillId);
        request.onsuccess = () => {
          const pill = request.result;
          if (!pill) {
            tx.abort();
            return;
          }
          if (dueAt === null) delete pill.lastNotifiedDueAt;
          else pill.lastNotifiedDueAt = dueAt;
          store.put(pill);
        };
      });
    },
    claimPillNotification(pillId, dueAt) {
      if (!Number.isFinite(dueAt)) return Promise.reject(storageError('A valid due timestamp is required to claim a reminder.'));
      return openDatabase().then((database) => new Promise((resolve, reject) => {
        let transaction;
        let claimed = false;
        try {
          transaction = database.transaction([PILL_STORE], 'readwrite');
          const store = transaction.objectStore(PILL_STORE);
          const request = store.get(pillId);
          request.onsuccess = () => {
            const pill = request.result;
            if (!pill) {
              transaction.abort();
              return;
            }
            if (pill.lastNotifiedDueAt === dueAt) return;
            pill.lastNotifiedDueAt = dueAt;
            store.put(pill);
            claimed = true;
          };
          transaction.oncomplete = () => resolve(claimed);
          transaction.onerror = () => reject(storageError('The notification reminder could not be recorded.', transaction.error));
          transaction.onabort = () => reject(storageError('The notification reminder could not be recorded.', transaction.error));
        } catch (error) {
          reject(storageError('The notification reminder could not be recorded.', error));
        }
      }));
    },
    releasePillNotificationClaim(pillId, dueAt) {
      return transact([PILL_STORE], 'readwrite', (tx) => {
        const store = tx.objectStore(PILL_STORE);
        const request = store.get(pillId);
        request.onsuccess = () => {
          const pill = request.result;
          if (!pill || pill.lastNotifiedDueAt !== dueAt) return;
          delete pill.lastNotifiedDueAt;
          store.put(pill);
        };
      });
    },
    deletePill(id) {
      return transact([PILL_STORE], 'readwrite', (tx) => tx.objectStore(PILL_STORE).delete(id));
    },
    deletePillAndDoses(id) {
      return transact([PILL_STORE, DOSE_STORE], 'readwrite', (tx) => {
        tx.objectStore(PILL_STORE).delete(id);
        const doseIndex = tx.objectStore(DOSE_STORE).index('pillId');
        const cursorRequest = doseIndex.openKeyCursor(IDBKeyRange.only(id));
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          tx.objectStore(DOSE_STORE).delete(cursor.primaryKey);
          cursor.continue();
        };
      });
    },

    async addDose(dose) {
      const record = { ...dose, id: dose.id || makeId() };
      await transact([DOSE_STORE], 'readwrite', (tx) => tx.objectStore(DOSE_STORE).add(record));
      return record;
    },
    async getDose(id) {
      return transact([DOSE_STORE], 'readonly', (tx) => tx.objectStore(DOSE_STORE).get(id));
    },
    async getDosesForPill(pillId) {
      return transact([DOSE_STORE], 'readonly', (tx) => tx.objectStore(DOSE_STORE).index('pillId').getAll(pillId));
    },
    async getAllDoses() {
      return transact([DOSE_STORE], 'readonly', (tx) => tx.objectStore(DOSE_STORE).getAll());
    },
    async updateDose(dose) {
      if (!dose?.id) throw storageError('A dose ID is required to update a dose.');
      await transact([DOSE_STORE], 'readwrite', (tx) => tx.objectStore(DOSE_STORE).put({ ...dose }));
      return dose;
    },
    deleteDose(id) {
      return transact([DOSE_STORE], 'readwrite', (tx) => tx.objectStore(DOSE_STORE).delete(id));
    }
  };

  globalThis.PillTrackerDB = Object.freeze(api);
})();
