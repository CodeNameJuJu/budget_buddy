import { useState, useEffect, useRef, Suspense } from "react"
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  LayoutDashboard,
  ArrowLeftRight,
  PiggyBank,
  Landmark,
  BarChart3,
  Users,
  Menu,
  X,
  ChevronLeft,
  User,
  LogOut,
  ChevronUp,
  Moon,
  Sun,
  BookOpen,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  TrendingUp,
  CheckCircle,
  Plus,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import TutorialOverlay from "@/components/tutorial/TutorialOverlay"
import PageLoading from "@/components/PageLoading"
import { useAuth } from "@/hooks"
import { useAccount } from "@/contexts/AccountContext"
import AlertsBell from "@/components/AlertsBell"
import { APP_VERSION, releases, hasSeenReleaseNotes, markReleaseNotesSeen } from "@/lib/releaseNotes"
import InstallAppDialog from "@/components/InstallAppDialog"
import { useInstallApp } from "@/lib/installApp"
import { AlertsProvider } from "@/contexts/AlertsContext"
import { Badge } from "@/components/ui/badge"
import { useTheme } from "@/contexts/ThemeContext"
import { useTransactionSheet } from "@/contexts/TransactionSheetContext"
import { usePullToRefresh, PULL_THRESHOLD } from "@/hooks/usePullToRefresh"
import { haptic } from "@/lib/utils"

// Pages that reload their own lists when a transaction changes; any other
// page is opened again so it shows the change
const PAGES_THAT_RELOAD_THEMSELVES = ["/transactions", "/budgets"]

// Kept short on purpose: the monthly routine is plan (budgets and bills),
// record (transactions), save, and review (insights)
// Each section has its own tone (see .tone-* in index.css), shared with its
// page heading so the colour tells you where you are
// shortLabel is used by the bottom tab bar on phones
const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Home", shortLabel: "Home", tone: "tone-green" },
  { to: "/budgets", icon: PiggyBank, label: "Budgets and bills", shortLabel: "Budgets", tone: "tone-terracotta" },
  { to: "/transactions", icon: ArrowLeftRight, label: "Transactions", shortLabel: "Transactions", tone: "tone-sky" },
  { to: "/savings", icon: Landmark, label: "Savings and credit", shortLabel: "Savings", tone: "tone-gold" },
  { to: "/insights", icon: BarChart3, label: "Insights", shortLabel: "Insights", tone: "tone-plum" },
]

// Less frequent destinations live in the profile menu
const profileMenuItems = [
  { to: "/profile", icon: User, label: "Profile and settings" },
  { to: "/partners", icon: Users, label: "Partners" },
  { to: "/guide", icon: BookOpen, label: "User guide" },
  { to: "/privacy", icon: Shield, label: "Privacy and terms" },
]

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [showReleaseNotes, setShowReleaseNotes] = useState(false)
  const [showInstallSteps, setShowInstallSteps] = useState(false)
  const installApp = useInstallApp()
  const sidebarRef = useRef<HTMLElement>(null)
  const profileDropdownRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { logout, user } = useAuth()
  const { theme, toggleTheme } = useTheme()

  const { account, reloadAccount } = useAccount()
  const { openAdd, version } = useTransactionSheet()
  const mainRef = useRef<HTMLElement>(null)
  // Changing it opens the current page again, reloading everything on it
  const [refreshKey, setRefreshKey] = useState(0)

  const pull = usePullToRefresh(mainRef, () => {
    haptic(10)
    reloadAccount()
    setRefreshKey((key) => key + 1)
  })

  const firstVersion = useRef(version)
  useEffect(() => {
    if (version === firstVersion.current) return
    if (!PAGES_THAT_RELOAD_THEMSELVES.includes(location.pathname)) setRefreshKey((key) => key + 1)
  }, [version])

  // What's new opens by itself once after an update, but not during setup
  useEffect(() => {
    if (account?.onboarding_completed_at && !hasSeenReleaseNotes()) setShowReleaseNotes(true)
  }, [account])

  function closeReleaseNotes() {
    markReleaseNotesSeen()
    setShowReleaseNotes(false)
  }

  // New accounts go through the setup wizard before using the app
  // except when opening a partner invite, which joins an existing account
  useEffect(() => {
    if (account && account.onboarding_completed_at === null && location.pathname !== "/partners") {
      navigate("/setup", { replace: true })
    }
  }, [account])

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false)
  }, [location])

  // Handle swipe gestures for mobile
  useEffect(() => {
    const handleSwipe = (e: TouchEvent) => {
      if (!sidebarRef.current) return
      
      const touchStartX = e.changedTouches[0].clientX
      const touchEndX = e.changedTouches[0].clientX
      const swipeThreshold = 50

      if (touchEndX - touchStartX > swipeThreshold && !sidebarOpen) {
        // Swipe right to open
        setSidebarOpen(true)
      } else if (touchStartX - touchEndX > swipeThreshold && sidebarOpen) {
        // Swipe left to close
        closeSidebar()
      }
    }

    const handleTouchStart = (e: TouchEvent) => {
      const touchStartX = e.touches[0].clientX
      const sidebar = sidebarRef.current
      
      if (sidebar && !sidebarOpen && touchStartX < 20) {
        // Touch started near left edge - enable swipe to open
        document.addEventListener('touchend', handleSwipe, { once: true })
      } else if (sidebar && sidebarOpen) {
        // Touch anywhere when sidebar is open - enable swipe to close
        document.addEventListener('touchend', handleSwipe, { once: true })
      }
    }

    if (window.innerWidth < 1024) {
      document.addEventListener('touchstart', handleTouchStart)
    }

    return () => {
      document.removeEventListener('touchstart', handleTouchStart)
      document.removeEventListener('touchend', handleSwipe)
    }
  }, [sidebarOpen])

  // Handle escape key to close sidebar
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sidebarOpen) {
        closeSidebar()
      }
      if (e.key === 'Escape' && profileDropdownOpen) {
        setProfileDropdownOpen(false)
      }
    }

    if (sidebarOpen || profileDropdownOpen) {
      document.addEventListener('keydown', handleEscape)
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
    }
  }, [sidebarOpen, profileDropdownOpen])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false)
      }
    }

    if (profileDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [profileDropdownOpen])

  const closeSidebar = () => {
    // Simulate haptic feedback
    if ('vibrate' in navigator) {
      navigator.vibrate(10)
    }
    setIsClosing(true)
    setTimeout(() => {
      setSidebarOpen(false)
      setIsClosing(false)
    }, 300)
  }

  const openSidebar = () => {
    // Simulate haptic feedback
    if ('vibrate' in navigator) {
      navigator.vibrate(10)
    }
    setSidebarOpen(true)
    setIsClosing(false)
  }

  const handleProfileClick = () => {
    setProfileDropdownOpen(!profileDropdownOpen)
  }

  // Opens the browser's install prompt, or the steps when there isn't one
  const handleInstallApp = async () => {
    setProfileDropdownOpen(false)
    if (!(await installApp.promptInstall())) setShowInstallSteps(true)
  }

  const handleProfileMenuItem = (to: string) => {
    setProfileDropdownOpen(false)
    closeSidebar()
    navigate(to)
  }

  const handleLogout = async () => {
    try {
      await logout()
      setProfileDropdownOpen(false)
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  const handleNavClick = () => {
    // Simulate haptic feedback for navigation
    if ('vibrate' in navigator) {
      navigator.vibrate(5)
    }
  }

  function renderReleaseSection(title: string, items: string[], Icon: typeof Star) {
    if (items.length === 0) return null
    const accent = theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"
    return (
      <div className="rounded-xl p-4 border glass-card">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-1.5 rounded-md bg-[#6BAF92]/20">
            <Icon className={cn("h-4 w-4", accent)} />
          </div>
          <h3 className="font-semibold text-lg">{title}</h3>
        </div>
        <ul className="space-y-2 text-sm">
          {items.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <AlertsProvider>
    <div className={cn(
      "app-backdrop flex h-screen relative mobile-safe-area transition-colors duration-300"
    )}>
      {/* Mobile overlay with backdrop blur */}
      {sidebarOpen && (
        <div
          className={cn(
            "fixed inset-0 bg-black/60 mobile-backdrop z-40 lg:hidden transition-opacity duration-300",
            isClosing ? "opacity-0" : "opacity-100"
          )}
          onClick={closeSidebar}
        />
      )}

      {/* Swipe indicator for mobile */}
      {!sidebarOpen && (
        <div className="swipe-indicator lg:hidden" />
      )}

      {/* Sidebar */}
      <aside
        ref={sidebarRef}
        className={cn(
          // Floating glass panel: inset from the viewport edges with rounded corners
          // on every side, both as the mobile drawer and the desktop sidebar
          "fixed lg:sticky top-3 bottom-3 left-3 lg:top-4 lg:bottom-auto lg:left-auto lg:ml-4 lg:my-4 lg:h-[calc(100vh-2rem)] lg:flex-shrink-0 z-50 w-72 xs:w-80 rounded-3xl overflow-hidden border backdrop-blur-xl transform transition-all duration-300 ease-out",
          // Keep the original sidebar surface colours rather than the translucent glass
          theme === "light" ? "bg-[#DCCDB0] border-[#D2C2A2]" : "bg-[#201E1B]/95 border-[#38352F]",
          "shadow-[0_18px_50px_rgb(var(--glass-shadow)/calc(var(--glass-shadow-alpha)*2))]",
          sidebarOpen && !isClosing ? "translate-x-0" : "-translate-x-[calc(100%+1rem)] lg:translate-x-0",
          "lg:w-64"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Sidebar Header: the brand stacked in the middle, with the theme and close
              buttons in the corner so the name never has to wrap */}
          <div className={cn(
            "relative px-4 pt-6 pb-5 lg:px-6 border-b",
            "glass-divider"
          )}>
            <div className="absolute top-2 right-2 flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className={cn(
                  "p-2 rounded-lg transition-colors duration-200",
                  theme === "light"
                    ? "hover:bg-[#D9B44A] text-[#6C7A73]"
                    : "hover:bg-[#C9A24A] text-[#B5AD9F]"
                )}
                aria-label="Toggle theme"
              >
                {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              </button>
              <button
                onClick={closeSidebar}
                aria-label="Close menu"
                className={cn(
                  "lg:hidden p-2 rounded-lg transition-colors",
                  theme === "light" ? "text-[#6C7A73] hover:bg-white/50" : "text-[#B5AD9F] hover:bg-white/10"
                )}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-col items-center text-center">
              <img src="/logo.svg" alt="" className="h-14 w-14" />
              <h1 className={cn(
                "brand-name text-2xl whitespace-nowrap mt-2",
                theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"
              )}>Bêre Bietjie</h1>
              <p className={cn(
                "text-xs mt-1",
                theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
              )}>Your local financial companion</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4 xs:p-5 lg:p-6 space-y-1 overflow-y-auto mobile-scroll flex flex-col justify-start">
            <div className="space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => {
                    closeSidebar()
                    handleNavClick()
                  }}
                  className={({ isActive }) =>
                    cn(
                      "group flex items-center justify-start gap-2 xs:gap-3 px-2 xs:px-3 py-2 xs:py-2.5 rounded-xl text-sm font-medium transition-all duration-200 mobile-app-button nav-item-mobile",
                      item.tone,
                      isActive
                        ? "nav-active font-semibold"
                        : theme === "light"
                          ? "text-[#6C7A73] hover:bg-white/50 hover:text-[#1F2A24] hover:shadow-sm hover:transform hover:translate-x-1"
                          : "text-[#B5AD9F] hover:bg-white/10 hover:text-[#EDEBE6] hover:shadow-sm hover:transform hover:translate-x-1"
                    )
                  }
                >
                  <div className="icon-chip p-1.5 rounded-lg transition-all duration-200 relative group-hover:scale-110">
                    <item.icon className="h-4 w-5 xs:h-5 xs:w-5" />
                  </div>
                  <span className="truncate font-medium">{item.label}</span>
                </NavLink>
              ))}
            </div>
          </nav>

          {/* Sidebar Footer */}
          <div className={cn(
            "p-4 xs:p-5 lg:p-6 border-t relative",
            "glass-divider"
          )} ref={profileDropdownRef}>
            <button
              onClick={handleProfileClick}
              className={cn(
                "glass-card glass-hover group flex items-center gap-3 xs:gap-4 w-full px-3 xs:px-4 py-3 xs:py-3.5 rounded-xl text-sm xs:text-base font-medium mobile-app-button",
                theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#B5AD9F] hover:text-[#EDEBE6]"
              )}
            >
              {user?.profile_picture_url ? (
                <img 
                  src={user.profile_picture_url} 
                  alt="Profile" 
                  className={cn(
                    "w-8 h-8 xs:w-10 xs:h-10 rounded-full object-cover border-2 group-hover:scale-110 transition-all duration-200 flex-shrink-0",
                    theme === "light" ? "border-[#6BAF92]" : "border-[#6BAF92]"
                  )}
                />
              ) : (
                <div className={cn(
                  "p-2 rounded-lg transition-all duration-200 flex-shrink-0 group-hover:scale-110",
                  theme === "light" ? "bg-[#6BAF92]/30 group-hover:bg-[#6BAF92]/50" : "bg-[#6BAF92]/30 group-hover:bg-[#6BAF92]/50"
                )}>
                  <User className="h-5 w-5 xs:h-6 xs:w-6" />
                </div>
              )}
              <span className="truncate font-medium flex-1 text-left">
                {user?.first_name || user?.email || 'Profile'}
              </span>
              <ChevronUp className={cn(
                "h-4 w-4 xs:h-5 xs:w-5 transition-transform duration-200 flex-shrink-0",
                profileDropdownOpen ? "rotate-180" : ""
              )} />
            </button>

            {/* Dropdown Menu */}
            {profileDropdownOpen && (
              <div className={cn(
                "glass-strong absolute bottom-full left-4 xs:left-5 lg:left-6 right-4 xs:right-5 lg:right-6 mb-2 rounded-xl overflow-hidden z-50"
              )}>
                {!installApp.isInstalled && (
                  <button
                    onClick={handleInstallApp}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-3 text-left transition-all duration-200",
                      theme === "light"
                        ? "text-[#6C7A73] hover:bg-white/50 hover:text-[#1F2A24]"
                        : "text-[#B5AD9F] hover:bg-white/10 hover:text-[#EDEBE6]"
                    )}
                  >
                    <Smartphone className="h-4 w-4" />
                    <span className="font-medium">Install app</span>
                  </button>
                )}
                {profileMenuItems.map((item) => (
                  <button
                    key={item.to}
                    onClick={() => handleProfileMenuItem(item.to)}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-3 text-left transition-all duration-200",
                      theme === "light"
                        ? "text-[#6C7A73] hover:bg-white/50 hover:text-[#1F2A24]"
                        : "text-[#B5AD9F] hover:bg-white/10 hover:text-[#EDEBE6]"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    <span className="font-medium">{item.label}</span>
                  </button>
                ))}
                <div className={cn("border-t", "glass-divider")} />
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left text-red-400 hover:bg-red-900/20 hover:text-red-300 transition-all duration-200"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="font-medium">Log out</span>
                </button>
              </div>
            )}

            {/* Version number */}
            <div className="mt-3 text-center">
              <button
                onClick={() => setShowReleaseNotes(true)}
                className={cn(
                  "text-xs font-medium hover:underline transition-colors",
                  theme === "light" ? "text-[#6C7A73] hover:text-[#6BAF92]" : "text-[#B5AD9F] hover:text-[#88B39B]"
                )}
              >
                v{APP_VERSION}
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main ref={mainRef} className="flex-1 overflow-y-auto overflow-x-hidden mobile-scroll">
        {/* Pull to refresh indicator */}
        {pull > 0 && (
          <div
            className="lg:hidden fixed left-1/2 z-40 -translate-x-1/2 flex items-center gap-2 rounded-full glass-strong border px-3 py-1.5 text-xs font-medium shadow-lg"
            style={{ top: `calc(env(safe-area-inset-top) + ${pull}px)` }}
            aria-hidden
          >
            <RefreshCw className="h-3.5 w-3.5" style={{ transform: `rotate(${pull * 4}deg)` }} />
            {pull >= PULL_THRESHOLD ? "Release to refresh" : "Pull to refresh"}
          </div>
        )}
        {/* Mobile header with enhanced design */}
        <div className={cn(
          "glass-strong lg:hidden sticky top-0 z-30 border-x-0 border-t-0 rounded-none responsive-padding transition-colors duration-300"
        )}>
          <div className="flex items-center justify-between">
            <button
              onClick={openSidebar}
              className={cn(
                "p-2.5 xs:p-3 rounded-full transition-all duration-200 mobile-app-button group",
                theme === "light"
                  ? "text-[#6C7A73] hover:bg-[#D9B44A]"
                  : "text-[#B5AD9F] hover:bg-[#C9A24A]"
              )}
            >
              <Menu className="h-5 w-5 xs:h-6 xs:w-6 group-hover:scale-110 transition-transform" />
            </button>
            <div className="flex items-center gap-2 xs:gap-3">
              <img src="/logo.svg" alt="" className="h-9 w-9" />
              <span className={cn(
                "brand-name text-base xs:text-lg sm:text-xl",
                theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"
              )}>Bêre Bietjie</span>
            </div>
            <div className="flex items-center gap-1">
            <AlertsBell />
            <button
              onClick={toggleTheme}
              className={cn(
                "p-2.5 xs:p-3 rounded-full transition-all duration-200",
                theme === "light"
                  ? "text-[#6C7A73] hover:bg-[#D9B44A]"
                  : "text-[#B5AD9F] hover:bg-[#C9A24A]"
              )}
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon className="h-5 w-5 xs:h-6 xs:w-6" /> : <Sun className="h-5 w-5 xs:h-6 xs:w-6" />}
            </button>
            </div>
          </div>
        </div>

        {/* Desktop header with the alerts bell */}
        <div className="hidden lg:flex justify-end responsive-padding pb-0">
          <AlertsBell />
        </div>

        {/* Page content with smooth transitions; the bottom padding keeps the
            end of the page clear of the tab bar on phones */}
        <div className={cn(
          "responsive-padding pb-40 lg:pb-28 transition-all duration-300",
          sidebarOpen ? "opacity-50" : "opacity-100"
        )}>
          <div className="responsive-container">
            <Suspense fallback={<PageLoading />}>
              <div key={refreshKey}>
                <Outlet />
              </div>
            </Suspense>
          </div>
        </div>
      </main>

      {/* Bottom tab bar on phones and tablets; the menu keeps profile, partners and the guide */}
      <nav
        aria-label="Main"
        className="glass-strong lg:hidden fixed bottom-0 inset-x-0 z-30 border-x-0 border-b-0 rounded-none pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={handleNavClick}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center gap-1 pt-2 pb-2.5 text-[11px] font-medium transition-colors",
                  item.tone,
                  isActive ? "text-foreground" : "text-muted-foreground"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={cn(
                    "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                    isActive && "bg-[rgb(var(--tone)/0.2)] text-[rgb(var(--tone))]"
                  )}>
                    <item.icon className="h-5 w-5" />
                  </span>
                  <span className="max-w-full truncate px-0.5">{item.shortLabel}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Add a transaction from any page */}
      <button
        type="button"
        onClick={() => {
          haptic(10)
          openAdd()
        }}
        aria-label="Add transaction"
        title="Add transaction"
        className={cn(
          "fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:right-8 lg:bottom-8 z-30 flex h-14 w-14 items-center justify-center rounded-full shadow-xl transition-transform active:scale-95 hover:scale-105",
          "bg-[#6BAF92] text-white hover:bg-[#5E9F84]",
          sidebarOpen && "hidden"
        )}
      >
        <Plus className="h-6 w-6" />
      </button>

      <InstallAppDialog open={showInstallSteps} onOpenChange={setShowInstallSteps} />

      {/* Tutorial Overlay */}
      <TutorialOverlay />

      {/* Release Notes Modal */}
      {showReleaseNotes && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className={cn(
            "w-full max-w-2xl max-h-[85vh] overflow-auto rounded-2xl shadow-2xl relative",
            "glass-strong"
          )}>
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "p-2 rounded-lg",
                    theme === "light" ? "bg-[#6BAF92]/20" : "bg-[#6BAF92]/20"
                  )}>
                    <Sparkles className={cn("h-5 w-5", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")} />
                  </div>
                  <div>
                    <h2 className={cn("text-xl font-bold", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                      What's new
                    </h2>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge className="text-xs bg-none bg-[#6BAF92] text-white">
                        v{APP_VERSION}
                      </Badge>
                      <span className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                        Latest release
                      </span>
                    </div>
                  </div>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={closeReleaseNotes}
                  className={cn(theme === "light" ? "hover:bg-[#E6E0D6]" : "hover:bg-[#38352F]")}
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className={cn("space-y-6", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                {releases.map((release, index) => (
                  <div key={release.version} className="space-y-4">
                    {index > 0 && (
                      <h3 className={cn("text-sm font-semibold pt-2 border-t glass-divider", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>
                        v{release.version} · {release.date}
                      </h3>
                    )}
                    {index === 0 && release.summary && (
                      <p className={cn("text-sm", theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]")}>{release.date}. {release.summary}</p>
                    )}
                    {renderReleaseSection("New features", release.features, Star)}
                    {renderReleaseSection("Improvements", release.improvements, TrendingUp)}
                    {renderReleaseSection("Bug fixes", release.fixes, CheckCircle)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </AlertsProvider>
  )
}
