import type { Location } from "react-router-dom"

// Where to go after logging in or registering. ProtectedRoute stores the page
// the user tried to open (for example a partner invite link) in
// location.state.from; anything else goes Home.
export function getReturnPath(location: Location): string {
  const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from
  if (!from?.pathname || from.pathname === "/login" || from.pathname === "/register") return "/"
  return `${from.pathname}${from.search || ""}`
}
