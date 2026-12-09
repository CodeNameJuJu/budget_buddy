import { useEffect, useState } from "react"
import { Crown, Users } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { accountsApi, type AccountMember } from "@/lib/api"
import { useAuth } from "@/hooks"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

interface AccountMembersCardProps {
  // Changing this reloads the list, for example after joining an account
  refreshKey?: number
}

function fullName(member: AccountMember): string {
  return [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email
}

function initials(member: AccountMember): string {
  const name = fullName(member)
  return name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")
}

// Everyone who shares this account, shown at the top of the Partners page
export default function AccountMembersCard({ refreshKey = 0 }: AccountMembersCardProps) {
  const { user } = useAuth()
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"

  const [members, setMembers] = useState<AccountMember[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setIsLoading(true)
    accountsApi.members()
      .then((response) => {
        setMembers(response.data || [])
        setError(null)
      })
      .catch((err) => setError(err instanceof Error && err.message ? err.message : "Could not load the people on your account"))
      .finally(() => setIsLoading(false))
  }, [refreshKey])

  const partners = members.filter((m) => m.id !== user?.id)

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderMember(member: AccountMember) {
    const isYou = member.id === user?.id
    return (
      <li key={member.id} className="flex items-center gap-3 py-3 border-b glass-divider last:border-b-0">
        {member.profile_picture_url ? (
          <img
            src={member.profile_picture_url}
            alt=""
            className="h-10 w-10 rounded-full object-cover border-2 border-[#6BAF92] flex-shrink-0"
          />
        ) : (
          <div className="h-10 w-10 rounded-full bg-[#6BAF92] text-white text-sm font-semibold flex items-center justify-center flex-shrink-0" aria-hidden="true">
            {initials(member)}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className={cn("text-sm font-medium truncate", strongText)}>
            {fullName(member)}
            {isYou && <span className={cn("font-normal", mutedText)}> (you)</span>}
          </p>
          <p className={cn("text-xs truncate", mutedText)}>{member.email}</p>
        </div>
        {member.is_owner && (
          <Badge variant="outline" className="flex items-center gap-1 text-xs flex-shrink-0">
            <Crown className="h-3 w-3" />
            Owner
          </Badge>
        )}
      </li>
    )
  }

  function render() {
    return (
      <Card className="glass-card border">
        <CardHeader className="pb-2">
          <CardTitle className={cn("text-base flex items-center gap-2", strongText)}>
            <Users className="h-4 w-4 text-[#6BAF92]" />
            People on this account
          </CardTitle>
          <p className={cn("text-xs", mutedText)}>
            {partners.length === 0
              ? "Only you use this account. Invite a partner below to budget together."
              : "Everyone here can see and change all budgets, bills and transactions."}
          </p>
        </CardHeader>
        <CardContent>
          {isLoading && members.length === 0 && <p className={cn("text-sm", mutedText)}>Loading...</p>}
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          {members.length > 0 && <ul>{members.map(renderMember)}</ul>}
        </CardContent>
      </Card>
    )
  }

  return render()
}
