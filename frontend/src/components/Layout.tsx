import { useState, useEffect, useRef } from "react"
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
  Sparkles,
  Star,
  TrendingUp,
  CheckCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import TutorialOverlay from "@/components/tutorial/TutorialOverlay"
import { useAuth } from "@/hooks"
import { alertsApi, accountsApi, type Alert } from "@/lib/api"
import { Badge } from "@/components/ui/badge"
import { useTheme } from "@/contexts/ThemeContext"

// Kept short on purpose: the monthly routine is plan (budgets and bills),
// record (transactions), save, and review (insights)
const navItems = [
  { to: "/", icon: LayoutDashboard, label: "Home" },
  { to: "/budgets", icon: PiggyBank, label: "Budgets and bills" },
  { to: "/transactions", icon: ArrowLeftRight, label: "Transactions" },
  { to: "/savings", icon: Landmark, label: "Savings and credit" },
  { to: "/insights", icon: BarChart3, label: "Insights" },
]

// Less frequent destinations live in the profile menu
const profileMenuItems = [
  { to: "/profile", icon: User, label: "Profile and settings" },
  { to: "/partners", icon: Users, label: "Partners" },
  { to: "/guide", icon: BookOpen, label: "User guide" },
]

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [unreadAlertCount, setUnreadAlertCount] = useState(0)
  const [showReleaseNotes, setShowReleaseNotes] = useState(false)
  const sidebarRef = useRef<HTMLElement>(null)
  const profileDropdownRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { logout, user } = useAuth()
  const { theme, toggleTheme } = useTheme()

  // Load unread alert count
  useEffect(() => {
    async function loadUnreadAlerts() {
      try {
        const accountResponse = await accountsApi.getMyAccount()
        if (accountResponse.data && accountResponse.data.length > 0) {
          // New accounts go through the setup wizard before using the app
          // except when opening a partner invite, which joins an existing account
          if (accountResponse.data[0].onboarding_completed_at === null && location.pathname !== "/partners") {
            navigate("/setup", { replace: true })
            return
          }
          const accountId = accountResponse.data[0].id
          const alertsResponse = await alertsApi.list(accountId)
          const unreadCount = alertsResponse.data?.filter((a: Alert) => !a.is_read).length || 0
          setUnreadAlertCount(unreadCount)
        }
      } catch (error) {
        console.error('Failed to load unread alerts:', error)
      }
    }
    loadUnreadAlerts()
  }, [])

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

  return (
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
          theme === "light" ? "bg-[#E8DCC5] border-[#E6E0D6]" : "bg-[#201E1B]/95 border-[#38352F]",
          "shadow-[0_18px_50px_rgb(var(--glass-shadow)/calc(var(--glass-shadow-alpha)*2))]",
          sidebarOpen && !isClosing ? "translate-x-0" : "-translate-x-[calc(100%+1rem)] lg:translate-x-0",
          "lg:w-64"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Sidebar Header */}
          <div className={cn(
            "p-4 xs:p-5 lg:p-6 border-b",
            "glass-divider"
          )}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 xs:gap-4">
                <div>
                  <h1 className={cn(
                    "brand-name text-lg xs:text-xl lg:text-2xl",
                    theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"
                  )}>Bêre Bietjie</h1>
                  <p className={cn(
                    "text-xs xs:text-sm hidden md:block",
                    theme === "light" ? "text-[#6C7A73]" : "text-[#ABA9A2]"
                  )}>Your local financial companion</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* Theme Toggle */}
                <button
                  onClick={toggleTheme}
                  className={cn(
                    "p-2 rounded-lg transition-colors duration-200",
                    theme === "light"
                      ? "hover:bg-[#D9B44A] text-[#6C7A73]"
                      : "hover:bg-[#C9A24A] text-[#ABA9A2]"
                  )}
                  aria-label="Toggle theme"
                >
                  {theme === "light" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                </button>
                <button
                  onClick={closeSidebar}
                  className="lg:hidden p-2 xs:p-2.5 rounded-full hover:bg-zinc-700/50 transition-colors mobile-button-sm"
                >
                  <ChevronLeft className="h-5 w-5 xs:h-6 xs:w-6" />
                </button>
              </div>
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
                      isActive
                        ? theme === "light"
                          ? "bg-gradient-to-r from-[#6BAF92] to-[#5E9C7E] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_18px_rgba(94,156,126,0.4)] transform scale-[1.02]"
                          : "bg-gradient-to-r from-[#6BAF92] to-[#5E9C7E] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_18px_rgba(94,156,126,0.4)] transform scale-[1.02]"
                        : theme === "light"
                          ? "text-[#6C7A73] hover:bg-white/50 hover:text-[#1F2A24] hover:shadow-sm hover:transform hover:translate-x-1"
                          : "text-[#ABA9A2] hover:bg-white/10 hover:text-[#EDEBE6] hover:shadow-sm hover:transform hover:translate-x-1"
                    )
                  }
                >
                  <div className={cn(
                    "p-1.5 rounded-lg transition-all duration-200 flex-shrink-0 relative",
                    "group-hover:scale-110 group-[.active]:bg-white/20"
                  )}>
                    <item.icon className="h-4 w-5 xs:h-5 xs:w-5" />
                    {item.to === "/insights" && unreadAlertCount > 0 && (
                      <Badge className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-xs bg-red-500 hover:bg-red-600">
                        {unreadAlertCount > 9 ? '9+' : unreadAlertCount}
                      </Badge>
                    )}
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
                theme === "light" ? "text-[#6C7A73] hover:text-[#1F2A24]" : "text-[#ABA9A2] hover:text-[#EDEBE6]"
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
                {profileMenuItems.map((item) => (
                  <button
                    key={item.to}
                    onClick={() => handleProfileMenuItem(item.to)}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-3 text-left transition-all duration-200",
                      theme === "light"
                        ? "text-[#6C7A73] hover:bg-white/50 hover:text-[#1F2A24]"
                        : "text-[#ABA9A2] hover:bg-white/10 hover:text-[#EDEBE6]"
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
                  theme === "light" ? "text-[#6C7A73] hover:text-[#6BAF92]" : "text-[#ABA9A2] hover:text-[#88B39B]"
                )}
              >
                v0.1.0
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto mobile-scroll">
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
                  : "text-[#ABA9A2] hover:bg-[#C9A24A]"
              )}
            >
              <Menu className="h-5 w-5 xs:h-6 xs:w-6 group-hover:scale-110 transition-transform" />
            </button>
            <div className="flex items-center gap-2 xs:gap-3">
              <div className={cn(
                "p-1 xs:p-1.5 rounded-full text-white shadow-md transition-transform duration-300 hover:scale-110 hidden sm:block",
                theme === "light"
                  ? "bg-gradient-to-br from-[#6BAF92] to-[#5E9C7E]"
                  : "bg-gradient-to-br from-[#6BAF92] to-[#5E9C7E]"
              )}>
                <img src="/src/images/bere_bietjie_logo.jpeg" alt="Bêre Bietjie" className="h-4 w-4 xs:h-5 xs:w-5 object-cover rounded-full" />
              </div>
              <span className={cn(
                "brand-name text-base xs:text-lg sm:text-xl",
                theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"
              )}>Bêre Bietjie</span>
            </div>
            <button
              onClick={toggleTheme}
              className={cn(
                "p-2.5 xs:p-3 rounded-full transition-all duration-200",
                theme === "light"
                  ? "text-[#6C7A73] hover:bg-[#D9B44A]"
                  : "text-[#ABA9A2] hover:bg-[#C9A24A]"
              )}
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon className="h-5 w-5 xs:h-6 xs:w-6" /> : <Sun className="h-5 w-5 xs:h-6 xs:w-6" />}
            </button>
          </div>
        </div>

        {/* Page content with smooth transitions */}
        <div className={cn(
          "responsive-padding transition-all duration-300",
          sidebarOpen ? "opacity-50" : "opacity-100"
        )}>
          <div className="responsive-container">
            <Outlet />
          </div>
        </div>
      </main>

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
                      What's New
                    </h2>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge className={cn("text-xs", theme === "light" ? "bg-[#6BAF92] text-white" : "bg-[#6BAF92] text-white")}>
                        v0.1.0
                      </Badge>
                      <span className={cn("text-xs", theme === "light" ? "text-[#6C7A73]" : "text-[#ABA9A2]")}>
                        Latest Release
                      </span>
                    </div>
                  </div>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={() => setShowReleaseNotes(false)}
                  className={cn(theme === "light" ? "hover:bg-[#E6E0D6]" : "hover:bg-[#38352F]")}
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>

              <div className={cn("space-y-6", theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]")}>
                {/* New Features */}
                <div className={cn(
                  "rounded-xl p-4 border",
                  "glass-card"
                )}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={cn("p-1.5 rounded-md", "bg-[#6BAF92]/20")}>
                      <Star className={cn("h-4 w-4", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")} />
                    </div>
                    <h3 className="font-semibold text-lg">New Features</h3>
                  </div>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added Credits feature to track credit and debt payoff progress</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Credit pots with monthly payment setup and payoff forecast</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Combined Finance page with Categories, Budgets, and Transactions</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Budget transactions modal (click on budget cards to view transactions)</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added budget editing functionality</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added category editing with custom color picker</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added savings pot editing with custom color picker</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added category filter to transactions page</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added configurable billing cycle day</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Clickable version number with release notes modal</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Added default budgets and categories on account creation to help new users get started</span>
                    </li>
                  </ul>
                </div>

                {/* Improvements */}
                <div className={cn(
                  "rounded-xl p-4 border",
                  "glass-card"
                )}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={cn("p-1.5 rounded-md", "bg-[#D9B44A]/20")}>
                      <TrendingUp className={cn("h-4 w-4", theme === "light" ? "text-[#D9B44A]" : "text-[#C9A24A]")} />
                    </div>
                    <h3 className="font-semibold text-lg">Improvements</h3>
                  </div>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Mobile responsiveness improvements for FinancePage and AlertsPage</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Moved export functionality to transactions page</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Changed "Advanced" button to "Add transaction" with green styling</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Removed quick add transaction for cleaner UI</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Updated transactions to default to current billing cycle</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Updated analytics to use billing cycle instead of calendar month</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Moved User Guide to bottom of navigation list</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Integrated alert preferences with backend API</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#D9B44A]" : "bg-[#C9A24A]")} />
                      <span>Updated README and user guide with recent changes</span>
                    </li>
                  </ul>
                </div>

                {/* Bug Fixes */}
                <div className={cn(
                  "rounded-xl p-4 border",
                  "glass-card"
                )}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={cn("p-1.5 rounded-md", "bg-[#6BAF92]/20")}>
                      <CheckCircle className={cn("h-4 w-4", theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]")} />
                    </div>
                    <h3 className="font-semibold text-lg">Bug Fixes</h3>
                  </div>
                  <ul className="space-y-2 text-sm">
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed frequent logouts bug</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed profile switching bug</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed transactions filter not working</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed transaction form duplicate fields and added description</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed transaction form structure to match original TransactionsPage layout</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed budget card click functionality</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed verify email flow</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed account invite links</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <div className={cn("w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0", theme === "light" ? "bg-[#6BAF92]" : "bg-[#88B39B]")} />
                      <span>Fixed signup timezone and dashboard save</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
