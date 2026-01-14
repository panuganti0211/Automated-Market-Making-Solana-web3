import { FaBars, FaBell, FaUserCircle, FaSearch, FaCog } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";

const AdminNavbar = ({ setSidebarOpen, isMobile }) => {
  const { user } = useAuth();

  return (
    <header className="sticky top-6 z-10 border-b border-gray-200/60 mx-4 lg:mx-6 mt-4 lg:mt-6 rounded-2xl shadow-xl bg-gradient-to-br from-blue-200 via-white to-purple-100">
      <div className="flex items-center justify-between h-16 lg:h-20 px-4 lg:px-6">
        {/* Left side - Menu button and Search */}
        <div className="flex items-center space-x-4 lg:space-x-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 lg:p-3 rounded-2xl text-gray-600 hover:bg-white/80 hover:text-gray-900 lg:hidden transition-all duration-200 hover:shadow-md"
          >
            <FaBars className="h-4 w-4 lg:h-5 lg:w-5" />
          </button>

          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <FaSearch className="h-3 w-3 lg:h-4 lg:w-4 text-gray-400" />
            </div>
            <input
              type="text"
              placeholder="Search anything..."
              className="pl-10 lg:pl-12 pr-3 lg:pr-4 py-2 lg:py-3 bg-white/50 border border-gray-300/50 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white w-40 sm:w-56 lg:w-80 transition-all duration-200 shadow-sm text-sm lg:text-base"
            />
          </div>
        </div>

        {/* Right side - Notifications and User */}
        <div className="flex items-center space-x-2 lg:space-x-4">
          <button className="p-2 lg:p-3 text-gray-600 hover:bg-white/80 hover:text-gray-900 rounded-2xl transition-all duration-200 hover:shadow-md relative">
            <FaBell className="h-4 w-4 lg:h-5 lg:w-5" />
            <span className="absolute top-1 right-1 lg:top-2 lg:right-2 w-1.5 h-1.5 lg:w-2 lg:h-2 bg-red-400 rounded-full"></span>
          </button>

          <button className="p-2 lg:p-3 text-gray-600 hover:bg-white/80 hover:text-gray-900 rounded-2xl transition-all duration-200 hover:shadow-md">
            <FaCog className="h-4 w-4 lg:h-5 lg:w-5" />
          </button>

          <div className="flex items-center space-x-3 lg:space-x-4 pl-3 lg:pl-4 border-l border-gray-300/50">
            <div className="hidden sm:block text-right">
              <p className="text-xs lg:text-sm font-semibold text-gray-800">
                {user?.name || "Admin User"}
              </p>
              <p className="text-xs text-gray-600">{user?.role || "Admin"}</p>
            </div>
            <div className="relative">
              <div className="w-8 h-8 lg:w-12 lg:h-12 bg-gradient-to-br from-green-400 to-green-600 rounded-xl lg:rounded-2xl flex items-center justify-center shadow-md cursor-pointer hover:shadow-lg transition-shadow duration-200">
                <span className="text-white text-xs lg:text-sm font-semibold">
                  {user?.name?.charAt(0) || "A"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};

export default AdminNavbar;
