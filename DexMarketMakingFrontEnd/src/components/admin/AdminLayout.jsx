import React, { useState, useEffect } from 'react';
import AdminSidebar from './AdminSidebar';
import AdminNavbar from './AdminNavbar';

const AdminLayout = ({ children }) => {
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
    window.addEventListener('resize', checkScreenSize);
    return () => window.removeEventListener('resize', checkScreenSize);
  }, []);

  return (
    <div className="flex min-h-screen bg-gray-50">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        isMobile={isMobile}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:ml-0">
        <AdminNavbar setSidebarOpen={setSidebarOpen} isMobile={isMobile} />
        
        <main className="flex-1 overflow-y-auto px-4 lg:px-6 pb-4 lg:pb-6 pt-2 lg:pt-4 min-h-0">
          <div className="max-w-full h-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;