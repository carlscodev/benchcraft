import { migrateSave, type PersistedSave } from './Migrations';
import { SAVE_STORE } from './Migrations';

export interface SaveIndexedDb {
  load(): Promise<PersistedSave | null>;
  save(data: PersistedSave): Promise<void>;
  clear(): Promise<void>;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('benchcraft', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SAVE_STORE)) {
        db.createObjectStore(SAVE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB no disponible'));
    request.onblocked = () => reject(new Error('IndexedDB bloqueada por otra pestaña'));
  });
}

/** Guardado local con versión; la migración se aplica al leer, nunca al escribir. */
export class Storage implements SaveIndexedDb {
  private db: IDBDatabase | null = null;
  private readonly available: boolean;

  constructor() {
    this.available = typeof indexedDB !== 'undefined';
  }

  get isAvailable(): boolean {
    return this.available;
  }

  private async database(): Promise<IDBDatabase> {
    if (!this.available) throw new Error('IndexedDB no disponible en este navegador');
    if (this.db) return this.db;
    this.db = await openDatabase();
    return this.db;
  }

  async load(): Promise<PersistedSave | null> {
    try {
      const db = await this.database();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const transaction = db.transaction(SAVE_STORE, 'readonly');
        const request = transaction.objectStore(SAVE_STORE).get('save');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Lectura fallida'));
      });
      return migrateSave(raw);
    } catch (error) {
      console.warn('[benchcraft] no se pudo cargar el guardado:', error);
      return null;
    }
  }

  async save(data: PersistedSave): Promise<void> {
    try {
      const db = await this.database();
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(SAVE_STORE, 'readwrite');
        transaction.objectStore(SAVE_STORE).put({ ...data, savedAt: Date.now() }, 'save');
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('Escritura fallida'));
        transaction.onabort = () => reject(transaction.error ?? new Error('Escritura abortada'));
      });
    } catch (error) {
      console.warn('[benchcraft] no se pudo guardar:', error);
    }
  }

  async clear(): Promise<void> {
    try {
      const db = await this.database();
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction(SAVE_STORE, 'readwrite');
        transaction.objectStore(SAVE_STORE).delete('save');
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('Borrado fallido'));
      });
    } catch (error) {
      console.warn('[benchcraft] no se pudo borrar el guardado:', error);
    }
  }
}
