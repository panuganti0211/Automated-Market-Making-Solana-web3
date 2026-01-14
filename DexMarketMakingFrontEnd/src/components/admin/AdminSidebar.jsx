import { useState, useEffect } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  FaTimes,
  FaChevronDown,
  FaChevronRight,
  FaSignOutAlt,
  FaUsers,
  FaUserShield,
  FaCog,
  FaFileAlt,
  FaPlus,
} from "react-icons/fa";
import { authAPI } from "../../services/api";
import toast from "react-hot-toast";

const AdminSidebar = ({ sidebarOpen, setSidebarOpen, isMobile }) => {
  const [openSubmenu, setOpenSubmenu] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const menuItems = [
    {
      name: "User Management",
      icon: <FaUsers />,
      children: [
        { path: "/admin/users", name: "All Users", icon: <FaUsers /> },
        {
          path: "/admin/roles",
          name: "Roles & Permissions",
          icon: <FaUserShield />,
        },
      ],
    },
    { path: "/admin/settings", name: "Settings", icon: <FaCog /> },
    { path: "/admin/useractivity", name: "User Activity", icon: <FaFileAlt /> },
    {
      name: "Add Bots",
      icon: <FaPlus />,
      children: [
        { path: "/admin/singlebot", name: "Single Bot", icon: <FaPlus /> },
        { path: "/admin/multiplebot", name: "Multiple Bot", icon: <FaPlus /> },
        { path: "/admin/bundlebot", name: "Bundle Bot", icon: <FaPlus /> },
        { path: "/admin/multiplebundlebot", name: "Multiple Bundle Bot", icon: <FaPlus /> },
      ],
    },
  ];

  // Auto-open dropdown when a child route is active
  useEffect(() => {
    const currentPath = location.pathname;
    menuItems.forEach((item) => {
      if (item.children) {
        const isChildActive = item.children.some(
          (child) => child.path === currentPath
        );
        if (isChildActive) {
          setOpenSubmenu(item.name);
        }
      }
    });
  }, [location.pathname]);

  const handleDropdownClick = (menuName) => {
    setOpenSubmenu(openSubmenu === menuName ? null : menuName);
  };

  const handleMainItemClick = () => {
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleChildItemClick = () => {
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleNonDropdownItemClick = () => {
    setOpenSubmenu(null);
    if (isMobile) {
      setSidebarOpen(false);
    }
  };

  const handleLogout = async () => {
    try {
      // Call logout API
      await authAPI.logout();

      // Clear local storage and user state
      logout();

      // Show success message
      toast.success("Logged out successfully");

      // Redirect to login page
      navigate("/login");

      // Close sidebar on mobile
      if (isMobile) {
        setSidebarOpen(false);
      }
    } catch (error) {
      console.error("Logout error:", error);

      // Even if API call fails, clear local storage and redirect
      logout();
      navigate("/login");

      // Show error message if API call failed
      if (error.response) {
        toast.error(error.response?.data?.message || "Logout failed");
      } else {
        toast.error("Logged out locally");
      }

      if (isMobile) {
        setSidebarOpen(false);
      }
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
          className="fixed inset-0 bg-black/40 z-20 lg:hidden backdrop-blur-sm transition-all duration-300"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Card - Fixed height and sticky */}
      <aside
        className={`
        fixed lg:sticky lg:top-6 inset-y-0 left-0 z-30 
        w-80 mx-2 my-4 lg:mx-4 lg:my-6 rounded-3xl
        bg-gradient-to-br from-green-200 via-white to-purple-100
        border border-white/60
        shadow-xl
        backdrop-blur-sm
        transform transition-transform duration-300 ease-in-out
        flex flex-col
        h-[calc(100vh-2rem)] lg:h-[calc(100vh-3rem)]
        lg:translate-x-0 lg:static lg:inset-0 lg:mx-0 lg:my-0
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
      `}
      >
        {/* Sidebar Header */}
        <div className="flex-shrink-0 flex items-center justify-between h-16 lg:h-20 px-4 lg:px-6 border-b border-green-100/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 lg:w-12 lg:h-12 bg-gradient-to-br from-green-500 to-green-600 rounded-xl lg:rounded-2xl flex items-center justify-center shadow-lg shadow-green-500/25">
              <span className="text-white font-bold text-base lg:text-lg">
                A
              </span>
            </div>
            <div>
              <h2 className="text-lg lg:text-xl font-bold text-gray-800">
                Admin Panel
              </h2>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-2 rounded-xl text-gray-400 hover:text-gray-600 hover:bg-white/50 lg:hidden transition-all duration-200"
          >
            <FaTimes className="h-4 w-4 lg:h-5 lg:w-5" />
          </button>
        </div>

        {/* Navigation - Scrollable area */}
        <nav className="flex-1 px-2 lg:px-4 py-4 lg:py-6 space-y-1 overflow-y-auto sidebar-scroll">
          <div className="px-3 lg:px-4 py-2">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Admin Menu
            </span>
          </div>

          {menuItems.map((item) => (
            <div key={item.name} className="px-1 lg:px-2">
              {item.children ? (
                <>
                  <button
                    onClick={() => handleDropdownClick(item.name)}
                    className="flex items-center justify-between w-full px-3 lg:px-4 py-3 lg:py-4 text-sm font-medium rounded-2xl text-gray-700 hover:bg-white/80 hover:text-gray-900 hover:shadow-md transition-all duration-200 group"
                  >
                    <div className="flex items-center">
                      <span className="mr-3 lg:mr-4 text-base lg:text-lg text-gray-500 group-hover:text-green-500 transition-colors duration-200">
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
                            `flex items-center px-3 lg:px-4 py-2 lg:py-3 text-sm rounded-xl transition-all duration-200 group ${
                              isActive
                                ? "bg-green-200 border-l-4 border-green-500 text-green-700 font-bold shadow"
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
                                    ? "text-green-700"
                                    : "text-gray-400 group-hover:text-green-500"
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
                    `flex items-center justify-between px-3 lg:px-4 py-3 lg:py-4 text-sm font-medium rounded-2xl transition-all duration-200 group relative ${
                      isActive
                        ? "bg-gradient-to-r from-green-50 to-green-100/50 text-green-600 font-medium border border-green-100 shadow-md"
                        : "text-gray-700 hover:bg-white/80 hover:text-gray-900 hover:shadow-md"
                    }`
                  }
                  onClick={handleNonDropdownItemClick}
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center">
                        <span
                          className={`mr-3 lg:mr-4 text-base lg:text-lg transition-colors duration-200 ${
                            isActive
                              ? "text-green-500"
                              : "text-gray-500 group-hover:text-green-500"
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
          ))}
        </nav>

        {/* Logout Button */}
        <div className="flex-shrink-0 p-4 lg:p-6 border-t border-green-100/50">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-red-400 to-red-500 text-white py-3 px-6 rounded-xl text-base font-semibold shadow-md hover:from-red-500 hover:to-red-600 hover:shadow-lg transition-all duration-200"
          >
            <FaSignOutAlt className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
};

export default AdminSidebar;
