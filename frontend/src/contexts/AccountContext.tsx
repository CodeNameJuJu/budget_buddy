import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { accountsApi, type Account } from "@/lib/api"

interface AccountContextType {
  account: Account | null
  // Shortcut for account?.id, which most pages need to load their data
  accountId: number | null
  // Fetch the account again after it changes, e.g. joining a partner's account
  reloadAccount: () => Promise<void>
}

const AccountContext = createContext<AccountContextType | undefined>(undefined)

// Loads the signed-in user's account once for every page in the app, instead
// of each page looking it up again when it opens
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null)

  const reloadAccount = useCallback(async () => {
    try {
      const response = await accountsApi.getMyAccount()
      setAccount(response.data?.[0] ?? null)
    } catch (error) {
      console.error("Failed to load account", error)
    }
  }, [])

  useEffect(() => {
    reloadAccount()
  }, [reloadAccount])

  return (
    <AccountContext.Provider value={{ account, accountId: account?.id ?? null, reloadAccount }}>
      {children}
    </AccountContext.Provider>
  )
}

export function useAccount() {
  const context = useContext(AccountContext)
  if (!context) throw new Error("useAccount must be used inside an AccountProvider")
  return context
}
