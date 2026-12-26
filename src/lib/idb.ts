/* Tiny key-value store over IndexedDB. Unlike localStorage it can hold a CryptoKey. */

const DB_NAME = 'vacaciones'
const STORE = 'kv'

let oOpening: Promise<IDBDatabase> | null = null

const openDb = (): Promise<IDBDatabase> =>
  (oOpening ??= new Promise((fnResolve, fnReject) => {
    const oRequest = indexedDB.open(DB_NAME, 1)
    oRequest.onupgradeneeded = () => oRequest.result.createObjectStore(STORE)
    oRequest.onsuccess = () => fnResolve(oRequest.result)
    oRequest.onerror = () => {
      oOpening = null
      fnReject(oRequest.error)
    }
  }))

const run = async <T>(sMode: IDBTransactionMode, fnAction: (oStore: IDBObjectStore) => IDBRequest): Promise<T> => {
  const oDb = await openDb()
  return new Promise((fnResolve, fnReject) => {
    const oTransaction = oDb.transaction(STORE, sMode)
    const oRequest = fnAction(oTransaction.objectStore(STORE))
    oTransaction.oncomplete = () => fnResolve(oRequest.result as T)
    oTransaction.onerror = () => fnReject(oTransaction.error)
    oTransaction.onabort = () => fnReject(oTransaction.error)
  })
}

export const idbGet = <T>(sKey: string): Promise<T | undefined> => run<T | undefined>('readonly', (oStore) => oStore.get(sKey))
export const idbSet = (sKey: string, vValue: unknown): Promise<void> => run('readwrite', (oStore) => oStore.put(vValue, sKey))
export const idbDelete = (sKey: string): Promise<void> => run('readwrite', (oStore) => oStore.delete(sKey))
