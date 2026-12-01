import { useEffect, useState } from "react"
import { AlertTriangle, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { accountsApi, authApi } from "@/lib/api"
import { useAuth } from "@/hooks"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

// "Delete my account" on the Profile page. Deletion is permanent, so it
// explains exactly what happens and asks for the password again.
export default function DeleteAccountCard() {
  const { logout } = useAuth()
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"

  const [isOpen, setIsOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [partnerCount, setPartnerCount] = useState(0)

  useEffect(() => {
    accountsApi.members()
      .then((response) => setPartnerCount(Math.max(0, (response.data?.length || 1) - 1)))
      .catch(() => setPartnerCount(0))
  }, [])

  function openDialog() {
    setPassword("")
    setError(null)
    setIsOpen(true)
  }

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault()
    setIsDeleting(true)
    setError(null)
    try {
      await authApi.deleteAccount(password)
      setIsOpen(false)
      // The session no longer exists, so this just clears the browser and
      // returns to the login page
      logout()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not delete your account. Please try again.")
      setIsDeleting(false)
    }
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderConsequences() {
    if (partnerCount > 0) {
      return (
        <ul className={cn("list-disc pl-5 space-y-1 text-sm", mutedText)}>
          <li>Your login, profile and profile picture are deleted.</li>
          <li>You are removed from the budget you share. Your partner keeps it, including the budgets, bills and transactions you added.</li>
          <li>You will be logged out on every device.</li>
        </ul>
      )
    }
    return (
      <ul className={cn("list-disc pl-5 space-y-1 text-sm", mutedText)}>
        <li>Your login, profile and profile picture are deleted.</li>
        <li>All your budgets, bills, income, transactions, savings, credits and alerts are deleted.</li>
        <li>You will be logged out on every device.</li>
      </ul>
    )
  }

  function render() {
    return (
      <section className="glass-strong rounded-2xl shadow-xl border border-red-500/30 p-4 xs:p-6 mb-4 xs:mb-6 w-full">
        <h2 className={cn("text-lg xs:text-xl font-semibold flex items-center gap-2", strongText)}>
          <AlertTriangle className="h-5 w-5 flex-shrink-0 text-red-400" />
          Delete my account
        </h2>
        <p className={cn("text-sm mt-1", mutedText)}>
          {partnerCount > 0
            ? "Permanently delete your login. Your partner keeps the budget you share."
            : "Permanently delete your account and everything in it. This cannot be undone."}
        </p>
        <Button variant="destructive" className="mt-4" onClick={openDialog}>
          <Trash2 className="h-4 w-4 mr-2" />
          Delete my account
        </Button>

        <Dialog open={isOpen} onOpenChange={(open) => !isDeleting && setIsOpen(open)}>
          <DialogContent className="sm:max-w-[460px]">
            <form onSubmit={handleDelete} className="space-y-4">
              <DialogHeader>
                <DialogTitle className={strongText}>Delete your account?</DialogTitle>
                <DialogDescription className={mutedText}>This is permanent and cannot be undone.</DialogDescription>
              </DialogHeader>
              {renderConsequences()}
              <div className="space-y-1">
                <label htmlFor="delete-account-password" className={cn("text-sm font-medium", mutedText)}>Enter your password to confirm</label>
                <Input
                  id="delete-account-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
              <DialogFooter className="flex gap-2 sm:justify-end">
                <Button type="button" variant="outline" onClick={() => setIsOpen(false)} disabled={isDeleting}>Keep my account</Button>
                <Button type="submit" variant="destructive" disabled={isDeleting || !password}>
                  {isDeleting ? "Deleting..." : "Delete permanently"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </section>
    )
  }

  return render()
}
