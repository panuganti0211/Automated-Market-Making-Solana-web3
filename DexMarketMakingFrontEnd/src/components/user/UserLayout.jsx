import React, { useState, useEffect } from "react";
import UserSidebar from "./UserSidebar";
import UserNavbar from "./UserNavbar";

const UserLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkScreenSize = () => {
      setIsMobile(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) {
        setSidebarOpen(false);
      }
    };

    checkScreenSize();
    window.addEventListener("resize", checkScreenSize);
    return () => window.removeEventListener("resize", checkScreenSize);
  }, []);

  return (
    <div className="flex min-h-screen bg-gray-50">
      <UserSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        isMobile={isMobile}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:ml-0">
        <UserNavbar setSidebarOpen={setSidebarOpen} isMobile={isMobile} />

        <main className="flex-1 overflow-y-auto px-4 lg:px-6 pb-4 lg:pb-6 pt-2 lg:pt-4 min-h-0">
          <div className="max-w-full h-full">{children}</div>
        </main>
      </div>
    </div>
  );
};

export default UserLayout;
