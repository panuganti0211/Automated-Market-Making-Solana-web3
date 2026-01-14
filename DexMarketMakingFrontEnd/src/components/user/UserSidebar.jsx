import { useState, useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  FaHome,
  FaCog,
  FaTimes,
  FaChevronDown,
  FaChevronRight,
  FaSignOutAlt,
  FaFileAlt,
  FaUsers,
  FaPlus,
  FaRobot,
  FaHistory,
  FaWallet,
} from "react-icons/fa";

// All menu items in one array
const allMenuItems = [
  // { path: "/dashboard", name: "Dashboard", icon: <FaHome /> },
  { path: "/network", name: "Network", icon: <FaFileAlt /> },
  // { path: "/symbol", name: "Symbol", icon: <FaFileAlt /> },
  { path: "/tokens", name: "Tokens", icon: <FaFileAlt /> },
  { path: "/pairs", name: "Pairs", icon: <FaFileAlt /> },
  { path: "/onboarding", name: "Onboarding", icon: <FaFileAlt /> },
  { path: "/reconciliation", name: "Reconciliation", icon: <FaFileAlt /> },
  { path: "/rebalance", name: "Rebalance", icon: <FaFileAlt /> },
  { path: "/raydium", name: "Raydium", icon: <FaFileAlt /> },
  // { path: "/harvested-pools", name: "Harvested Pools", icon: <FaHistory /> },
  // { path: "/reback-data", name: "Reback Data", icon: <FaHistory /> },
  // { path: "/deposit-history", name: "Deposit History", icon: <FaHistory /> },
  { path: "/mainwallet", name: "Main Wallet", icon: <FaCog /> },
  // Admin-only menu items
  // { path: "/users", name: "Users", icon: <FaUsers />, adminOnly: true },
  { path: "/settings", name: "Settings", icon: <FaCog />, adminOnly: true },
  {
    path: "/useractivity",
    name: "User Activity",
    icon: <FaFileAlt />,
    adminOnly: true,
  },
  {
    name: "Add Bots",
    icon: <FaPlus />,
    adminOnly: true,
    children: [
      { path: "/singlebot", name: "Single Wallet", icon: <FaRobot /> },
      { path: "/multiplebot", name: "Multiple Wallet", icon: <FaRobot /> },
      { path: "/bundlebot", name: "Bundle Wallet", icon: <FaRobot /> },
      // { path: "/multiplebundlebot", name: "Multiple Bundle Wallet", icon: <FaRobot /> },
    ],
  },
];

const UserSidebar = ({ sidebarOpen, setSidebarOpen, isMobile }) => {
  const [openSubmenu, setOpenSubmenu] = useState(null);
  const location = useLocation();
  const { logout, user, isAdmin } = useAuth();

  // Filter menu items based on user role
  const getFilteredMenuItems = () => {
    if (isAdmin()) {
      return allMenuItems; // Show all items for admin
    }
    return allMenuItems.filter((item) => !item.adminOnly); // Only show non-admin items for subadmin
  };

  const filteredMenuItems = getFilteredMenuItems();

  const handleDropdownClick = (menuName) => {
    setOpenSubmenu(openSubmenu === menuName ? null : menuName);
  };

  const handleNonDropdownItemClick = () => {
    setOpenSubmenu(null);
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleChildItemClick = () => {
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  // Auto-open dropdown when a child route is active
  useEffect(() => {
    const currentPath = location.pathname;
    filteredMenuItems.forEach((item) => {
      if (item.children) {
        const isChildActive = item.children.some(
          (child) => child.path === currentPath
        );
        if (isChildActive) {
          setOpenSubmenu(item.name);
        }
      }
    });
  }, [location.pathname, filteredMenuItems]);

  const handleLogout = () => {
    logout();
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  // Close sidebar when clicking outside on mobile
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (isMobile && sidebarOpen && !event.target.closest("aside")) {
        setSidebarOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isMobile, sidebarOpen, setSidebarOpen]);

  return (
    <>
      {/* Mobile Overlay */}
      {sidebarOpen && isMobile && (
        <div
          className="fixed inset-0 bg-black/50 z-20 lg:hidden backdrop-blur-md transition-all duration-500"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Card */}
      <aside
        className={`
        fixed lg:sticky lg:top-6 inset-y-0 left-0 z-30 
        w-72 md:w-80 mx-2 my-4 md:mx-4 md:my-6 rounded-3xl
        bg-gradient-to-br from-indigo-50 via-white to-cyan-50
        border border-indigo-200/50
        shadow-2xl
        backdrop-blur-lg
        transform transition-all duration-500 ease-in-out
        flex flex-col
        h-[calc(100vh-2rem)] lg:h-[calc(100vh-3rem)]
        lg:translate-x-0 lg:inset-0 lg:mx-0 lg:my-0
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
      `}
      >
        {/* Sidebar Header */}
        <div className="flex-shrink-0 flex items-center justify-between h-16 lg:h-20 px-6 lg:px-8 border-b border-indigo-200/50">
          <div className="flex items-center space-x-4">
            <div
              className={`w-10 h-10 lg:w-12 lg:h-12 rounded-xl lg:rounded-2xl flex items-center justify-center shadow-lg ${
                isAdmin()
                  ? "bg-gradient-to-br from-red-500 to-red-600 shadow-red-500/25"
                  : "bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-indigo-500/25"
              }`}
            >
              <span className="text-white font-bold text-base lg:text-lg">
                {isAdmin() ? "A" : "U"}
              </span>
            </div>
            <div>
              <h2 className="text-lg lg:text-xl font-bold text-gray-800">
                Dashboard
              </h2>
              <p className="text-xs text-gray-600">
                {user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : "User"}
              </p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-white/60 lg:hidden transition-all duration-300"
          >
            <FaTimes className="h-4 w-4 lg:h-5 lg:w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 lg:px-5 py-5 lg:py-7 space-y-2 overflow-y-auto sidebar-scroll">
          {/* <div className="px-4 lg:px-5 py-3">
            <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
              {isAdmin() ? "All Menu Items" : "User Menu"}
            </span>
          </div> */}

          {filteredMenuItems.map((item) => {
            const isChildActive = item.children && item.children.some(child => location.pathname === child.path);
            
            return (
            <div key={item.name} className="px-2 lg:px-3">
              {item.children ? (
                <>
                  <button
                    onClick={() => handleDropdownClick(item.name)}
                    className={`flex items-center justify-between w-full px-4 lg:px-5 py-4 lg:py-5 text-sm font-medium rounded-2xl transition-all duration-300 group ${
                      isChildActive
                        ? "bg-gradient-to-r from-red-50 to-red-100 text-red-700 font-semibold border border-red-200 shadow-lg"
                        : "text-gray-700 hover:bg-white/90 hover:text-gray-900 hover:shadow-lg"
                    }`}
                  >
                    <div className="flex items-center">
                      <span className={`mr-4 lg:mr-5 text-base lg:text-lg transition-colors duration-300 ${
                        isChildActive
                          ? "text-red-500"
                          : "text-gray-500 group-hover:text-red-500"
                      }`}>
                        {item.icon}
                      </span>
                      <span className="text-sm">{item.name}</span>
                    </div>
                    {openSubmenu === item.name ? (
                      <FaChevronDown className="h-3 w-3 text-gray-400 transition-transform duration-200" />
                    ) : (
                      <FaChevronRight className="h-3 w-3 text-gray-400 transition-transform duration-200" />
                    )}
                  </button>

                  {openSubmenu === item.name && (
                    <div className="ml-4 lg:ml-8 mt-2 space-y-2 bg-white/30 rounded-2xl p-2 lg:p-3 border border-white/50">
                      {item.children.map((child) => (
                        <NavLink
                          key={child.path}
                          to={child.path}
                          className={({ isActive }) =>
                            `flex items-center px-4 lg:px-5 py-3 lg:py-4 text-sm rounded-xl transition-all duration-200 group ${
                              isActive
                                ? "bg-red-200 border-l-4 border-red-500 text-red-700 font-bold shadow"
                                : "text-gray-600 hover:bg-white/80 hover:text-gray-900"
                            }`
                          }
                          onClick={handleChildItemClick}
                        >
                          {({ isActive }) => (
                            <>
                              <span
                                className={`mr-3 text-sm transition-colors duration-200 ${
                                  isActive
                                    ? "text-red-700"
                                    : "text-gray-400 group-hover:text-red-500"
                                }`}
                              >
                                {child.icon}
                              </span>
                              {child.name}
                            </>
                          )}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <NavLink
                  to={item.path}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-4 lg:px-5 py-4 lg:py-5 text-sm font-medium rounded-2xl transition-all duration-300 group relative ${
                      isActive
                        ? item.adminOnly
                          ? "bg-gradient-to-r from-red-50 to-red-100 text-red-700 font-semibold border border-red-200 shadow-lg"
                          : "bg-gradient-to-r from-indigo-100 to-cyan-100 text-indigo-700 font-semibold border border-indigo-200 shadow-lg"
                        : "text-gray-700 hover:bg-white/90 hover:text-gray-900 hover:shadow-lg"
                    }`
                  }
                  onClick={handleNonDropdownItemClick}
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center">
                        <span
                          className={`mr-4 lg:mr-5 text-base lg:text-lg transition-colors duration-300 ${
                            isActive
                              ? item.adminOnly
                                ? "text-red-500"
                                : "text-indigo-500"
                              : item.adminOnly
                              ? "text-gray-500 group-hover:text-red-500"
                              : "text-gray-500 group-hover:text-indigo-500"
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="text-sm">{item.name}</span>
                      </div>
                    </>
                  )}
                </NavLink>
              )}
            </div>
            );
          })}
        </nav>

        {/* Logout Button */}
        <div className="flex-shrink-0 p-5 lg:p-7 border-t border-indigo-200/50">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white py-4 px-6 rounded-2xl text-base font-semibold shadow-lg hover:from-amber-600 hover:to-orange-600 hover:shadow-xl hover:scale-105 transition-all duration-300"
          >
            <FaSignOutAlt className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
};

export default UserSidebar;
