import { useSearchParams } from "react-router-dom"

// Keeps the active tab in the URL (?tab=bills) so links, redirects and the tour
// can open a specific tab. Unknown values fall back to the first tab.
export function useTabParam<T extends string>(tabIds: readonly T[]): [T, (tab: T) => void] {
  const [searchParams, setSearchParams] = useSearchParams()
  const param = searchParams.get("tab")
  const activeTab = tabIds.includes(param as T) ? (param as T) : tabIds[0]

  function setActiveTab(tab: T) {
    setSearchParams({ tab }, { replace: true })
  }

  return [activeTab, setActiveTab]
}
