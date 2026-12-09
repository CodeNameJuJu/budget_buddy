import { useState } from "react"
import AccountMembersCard from "@/components/AccountMembersCard"
import AccountMerge from "@/components/AccountMerge"
import { useAccount } from "@/contexts/AccountContext"

export default function PartnersPage() {
  // Bumped after joining a shared account so the list of people reloads
  const [membersVersion, setMembersVersion] = useState(0)
  const { reloadAccount } = useAccount()

  // Joining moves you to another account, so every page needs the new one
  function handleJoined() {
    setMembersVersion((v) => v + 1)
    reloadAccount()
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <AccountMembersCard refreshKey={membersVersion} />
      <AccountMerge onJoined={handleJoined} />
    </div>
  )
}
