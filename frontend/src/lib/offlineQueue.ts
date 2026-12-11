import { NetworkError, transactionsApi, type NewTransaction } from "./api"

// New transactions added without a signal wait here, on this phone, until
// they can be sent
const STORAGE_KEY = "bb-pending-transactions"

export function pendingTransactions(): NewTransaction[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]")
  } catch {
    return []
  }
}

function savePending(items: NewTransaction[]) {
  if (items.length === 0) localStorage.removeItem(STORAGE_KEY)
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

export function queueTransaction(transaction: NewTransaction) {
  savePending([...pendingTransactions(), transaction])
}

let syncing = false

// Sends the waiting transactions in the order they were added and returns how
// many were sent. Stops at the first one that can't be sent for lack of a
// signal; one the server rejects is dropped so it can't block the rest.
export async function sendPendingTransactions(): Promise<{ sent: number; rejected: number }> {
  if (syncing) return { sent: 0, rejected: 0 }
  syncing = true
  let sent = 0
  let rejected = 0
  try {
    for (const transaction of pendingTransactions()) {
      try {
        await transactionsApi.create(transaction)
        sent++
      } catch (error) {
        if (error instanceof NetworkError) break
        rejected++
      }
      savePending(pendingTransactions().slice(1))
    }
  } finally {
    syncing = false
  }
  return { sent, rejected }
}
