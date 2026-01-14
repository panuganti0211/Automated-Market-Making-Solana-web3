import React, { useState, useEffect } from "react";
import {
  FaSearch,
  FaFilter,
  FaEdit,
  FaTimes,
  FaChevronLeft,
  FaChevronRight,
} from "react-icons/fa";
import { authAPI } from "../../services/api";
import toast, { Toaster } from "react-hot-toast";

const AllUsers = () => {
  const [users, setUsers] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permissions, setPermissions] = useState({
    canCreate: false,
    canRead: false,
    canUpdate: false,
    canDelete: false,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalAdmins, setTotalAdmins] = useState(0);
  const [totalSubadmins, setTotalSubadmins] = useState(0);
  const [limit] = useState(10);

  // Debounce search term to avoid too many API calls
  useEffect(() => {
    console.log("=== SEARCH INPUT CHANGED ===");
    console.log("Input Search Term:", searchTerm);
    console.log("Starting debounce timer (500ms)");
    
    const timer = setTimeout(() => {
      console.log("=== DEBOUNCE COMPLETED ===");
      console.log("Previous Debounced Term:", debouncedSearchTerm);
      console.log("New Debounced Term:", searchTerm);
      
      setDebouncedSearchTerm(searchTerm);
      // Reset to page 1 when search term changes
      if (searchTerm !== debouncedSearchTerm) {
        console.log("Search term changed - Resetting to page 1");
        setCurrentPage(1);
      } else {
        console.log("Search term unchanged");
      }
    }, 500); // 500ms delay

    return () => {
      console.log("Debounce timer cleared - search input changed before completion");
      clearTimeout(timer);
    };
  }, [searchTerm]);

  // Close filter menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (showFilterMenu && !event.target.closest('.filter-dropdown-container')) {
        setShowFilterMenu(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showFilterMenu]);

  // Fetch users from backend with pagination and search
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setLoading(true);
        const params = { 
          page: currentPage, 
          limit 
        };
        
        // Add search parameter if exists
        if (debouncedSearchTerm.trim()) {
          params.name = debouncedSearchTerm.trim();
        }
        
        // Add filter type if not 'all'
        if (filterType !== "all") {
          params.type = filterType;
        }
        
        console.log("=== PAGINATION REQUEST ===");
        console.log("Current Page:", currentPage);
        console.log("Limit:", limit);
        console.log("Search Term:", debouncedSearchTerm);
        console.log("Filter Type:", filterType);
        console.log("Request Params:", params);
        
        const response = await authAPI.getUsers(params);
        const users = response.data;
        
        console.log("=== PAGINATION RESPONSE ===");
        console.log("Full Response:", response);
        console.log("Response Data:", users);
        console.log("Status:", response.status);
        
        if (users.success && users.data) {
          console.log("✅ SUCCESS - Data received successfully");
          console.log("Users Count:", users.data.length);
          console.log("Total Pages:", users.totalPages);
          console.log("Total Records:", users.totalRecords);
          console.log("Admin Count:", users.adminCount);
          console.log("Sub Admin Count:", users.subadminCount);
          console.log("Users Data:", users.data);
          
          setUsers(users.data);
          setTotalPages(users.totalPages);
          setTotalRecords(users.totalRecords);
          setTotalAdmins(users.adminCount);
          setTotalSubadmins(users.subadminCount);
          
          console.log("=== STATE UPDATED ===");
          console.log("State - Current Page:", currentPage);
          console.log("State - Total Pages:", users.totalPages);
        } else {
          console.log("❌ FAILED - Invalid response structure");
          console.log("Response Success Flag:", users.success);
          console.log("Response Data:", users.data);
        }
      } catch (error) {
        console.error("=== ERROR FETCHING USERS ===");
        console.error("Error Object:", error);
        console.error("Error Message:", error.message);
        console.error("Error Response:", error.response?.data);
        console.error("Error Status:", error.response?.status);
        toast.error("Failed to fetch users");
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, [currentPage, limit, debouncedSearchTerm, filterType]);

  // Handle opening permissions modal
  const handleEditPermissions = (user) => {
    setSelectedUser(user);
    
    // Handle permissions - could be an object or need to be fetched
    let userPermissions = {
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
    };
    
    // If user.permissions is an object with permission flags, use it
    if (user.permissions && typeof user.permissions === 'object') {
      userPermissions = {
        canCreate: user.permissions.canCreate || false,
        canRead: user.permissions.canRead || false,
        canUpdate: user.permissions.canUpdate || false,
        canDelete: user.permissions.canDelete || false,
      };
    }
    
    setPermissions(userPermissions);
    setShowPermissionsModal(true);
  };

  // Handle closing permissions modal
  const handleCloseModal = () => {
    setShowPermissionsModal(false);
    setSelectedUser(null);
    setPermissions({
      canCreate: false,
      canRead: false,
      canUpdate: false,
      canDelete: false,
    });
  };

  // Handle permission toggle
  const handlePermissionToggle = (permission, value) => {
    setPermissions((prev) => ({
      ...prev,
      [permission]: value,
    }));
  };

  // Handle submit permissions
  const handleSubmitPermissions = async () => {
    try {
      // Convert permissions object to array of permission names
      const permissionsArray = Object.keys(permissions).filter(
        (key) => permissions[key] === true
      );
      
      // Call API to save permissions to database
      const response = await authAPI.assignPermissions(selectedUser._id, permissionsArray);
      
      if (response.data.success) {
        // Update the user's permissions in the users array
        setUsers((prevUsers) =>
          prevUsers.map((user) =>
            user._id === selectedUser._id
              ? { ...user, permissions: permissions }
              : user
          )
        );
        
        // Close the modal
        handleCloseModal();
        
        // Show success toast notification
        toast.success("Permissions updated successfully!", {
          duration: 4000,
          position: "top-right",
        });
      } else {
        toast.error("Failed to update permissions: " + (response.data.message || "Unknown error"), {
          duration: 4000,
          position: "top-right",
        });
      }
    } catch (error) {
      console.error("Error updating permissions:", error);
      toast.error("Error: " + (error.response?.data?.message || error.message || "Internal server error"), {
        duration: 4000,
        position: "top-right",
      });
    }
  };

  // Format date function
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  // Handle filter type change
  const handleFilterChange = (type) => {
    console.log("=== FILTER CHANGED ===");
    console.log("Previous Filter Type:", filterType);
    console.log("New Filter Type:", type);
    console.log("Resetting to page 1");
    setFilterType(type);
    setCurrentPage(1); // Reset to first page when filter changes
    setShowFilterMenu(false);
  };

  // Handle page change
  const handlePageChange = (newPage) => {
    console.log("=== PAGE CHANGE ===");
    console.log("Previous Page:", currentPage);
    console.log("New Page:", newPage);
    console.log("Total Pages Available:", totalPages);
    console.log("Validation - New Page >= 1:", newPage >= 1);
    console.log("Validation - New Page <= Total Pages:", newPage <= totalPages);
    
    if (newPage >= 1 && newPage <= totalPages) {
      console.log("✅ Page change valid - Updating state");
      setCurrentPage(newPage);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      console.log("❌ Page change invalid - Out of bounds");
    }
  };

  // Render pagination component
  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pages = [];
    const maxVisiblePages = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

    if (endPage - startPage < maxVisiblePages - 1) {
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    return (
      <div className="flex items-center justify-center gap-2 mt-6">
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className={`px-4 py-2 rounded-xl border transition-all duration-200 ${
            currentPage === 1
              ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-green-500"
          }`}
        >
          <FaChevronLeft className="h-4 w-4" />
        </button>

        {startPage > 1 && (
          <>
            <button
              onClick={() => handlePageChange(1)}
              className="px-4 py-2 rounded-xl border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-green-500 transition-all duration-200"
            >
              1
            </button>
            {startPage > 2 && (
              <span className="px-2 text-gray-400">...</span>
            )}
          </>
        )}

        {pages.map((page) => (
          <button
            key={page}
            onClick={() => handlePageChange(page)}
            className={`px-4 py-2 rounded-xl border transition-all duration-200 ${
              currentPage === page
                ? "bg-gradient-to-r from-green-500 to-green-600 text-white border-green-600 shadow-lg"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-green-500"
            }`}
          >
            {page}
          </button>
        ))}

        {endPage < totalPages && (
          <>
            {endPage < totalPages - 1 && (
              <span className="px-2 text-gray-400">...</span>
            )}
            <button
              onClick={() => handlePageChange(totalPages)}
              className="px-4 py-2 rounded-xl border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-green-500 transition-all duration-200"
            >
              {totalPages}
            </button>
          </>
        )}

        <button
          onClick={() => handlePageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className={`px-4 py-2 rounded-xl border transition-all duration-200 ${
            currentPage === totalPages
              ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-green-500"
          }`}
        >
          <FaChevronRight className="h-4 w-4" />
        </button>
      </div>
    );
  };

  const getRoleColor = (role) => {
    return role === "admin"
      ? "bg-purple-100 text-purple-800"
      : "bg-blue-100 text-blue-800";
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  // Log current pagination state when component renders
  console.log("=== CURRENT PAGINATION STATE ===");
  console.log("Current Page:", currentPage);
  console.log("Total Pages:", totalPages);
  console.log("Users on current page:", users.length);
  console.log("Total Records:", totalRecords);
  console.log("Admin Count:", totalAdmins);
  console.log("Sub Admin Count:", totalSubadmins);
  console.log("Search Filter:", debouncedSearchTerm || "none");
  console.log("Type Filter:", filterType);
  console.log("Page Size (Limit):", limit);
  console.log("=== END STATE ===");

  return (
    <div className="fade-in">
      {/* Toast Notification Container */}
      <Toaster />
      
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 mb-2">
          All Users
        </h1>
        <p className="text-sm lg:text-base text-gray-600">
          Manage system users and their permissions
        </p>
      </div>

      {/* Controls Section */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        {/* Search Input */}
        <div className="relative flex-1 sm:max-w-xs">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <FaSearch className="h-4 w-4 text-gray-400" />
          </div>
          <input
            type="text"
            placeholder="Search users by name..."
            value={searchTerm}
            onChange={(e) => {
              console.log("Search input value changed to:", e.target.value);
              setSearchTerm(e.target.value);
            }}
            className="pl-10 pr-10 py-3 w-full bg-white border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
            >
              <FaTimes className="h-4 w-4" />
            </button>
          )}
          {loading && searchTerm && (
            <div className="absolute inset-y-0 right-8 pr-3 flex items-center">
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-green-500"></div>
            </div>
          )}
        </div>

        {/* Filter Button with Dropdown */}
        <div className="relative filter-dropdown-container">
          <button 
            onClick={() => setShowFilterMenu(!showFilterMenu)}
            className={`px-4 py-3 bg-white border rounded-2xl hover:bg-gray-50 transition-all duration-200 flex items-center gap-2 text-sm lg:text-base ${
              filterType !== "all" 
                ? "border-green-500 text-green-600" 
                : "border-gray-300 text-gray-700"
            }`}
          >
            <FaFilter className="h-4 w-4" />
            <span>
              {filterType === "all" ? "Filter" : 
               filterType === "admin" ? "Admin" : "Sub Admin"}
            </span>
          </button>
          
          {/* Filter Dropdown Menu */}
          {showFilterMenu && (
            <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-10">
              <button
                onClick={() => handleFilterChange("all")}
                className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${
                  filterType === "all" ? "bg-green-50 text-green-600 font-medium" : "text-gray-700"
                }`}
              >
                All Users
              </button>
              <button
                onClick={() => handleFilterChange("admin")}
                className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${
                  filterType === "admin" ? "bg-green-50 text-green-600 font-medium" : "text-gray-700"
                }`}
              >
                Admin Only
              </button>
              <button
                onClick={() => handleFilterChange("subadmin")}
                className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors ${
                  filterType === "subadmin" ? "bg-green-50 text-green-600 font-medium" : "text-gray-700"
                }`}
              >
                Sub Admin Only
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-700 mb-2">
            Total Users
          </h3>
          <p className="text-3xl font-bold text-green-600">{totalRecords}</p>
        </div>
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-700 mb-2">
            Sub Admin Users
          </h3>
          <p className="text-3xl font-bold text-purple-600">
            {totalSubadmins}
          </p>
        </div>
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-700 mb-2">
            Admin Users
          </h3>
          <p className="text-3xl font-bold text-blue-600">
            {totalAdmins}
          </p>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-3xl shadow-xl border border-white/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px]">
            <thead className="bg-gradient-to-r from-green-50 to-green-100/50 border-b border-green-100">
              <tr>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  User
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Joined Date
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-center text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Permissions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200/60">
              {users.map((user) => (
                <tr
                  key={user._id}
                  className="hover:bg-gray-50/80 transition-colors duration-150"
                >
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <div className="flex items-center">
                      <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-xl flex items-center justify-center mr-3">
                        <span className="text-white font-bold text-sm">
                          {user.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <div className="text-sm lg:text-base font-semibold text-gray-900">
                          {user.name}
                        </div>
                        <div className="text-sm text-gray-500">
                          {user.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs lg:text-sm font-medium ${getRoleColor(
                        user.role
                      )}`}
                    >
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5 text-sm lg:text-base text-gray-500">
                    {formatDate(user.createdAt)}
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <div className="flex items-center justify-center">
                      <button 
                        onClick={() => handleEditPermissions(user)}
                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-all duration-200"
                        title="Edit Permissions"
                      >
                        <FaEdit className="h-5 w-5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {users.length === 0 && !loading && (
          <div className="text-center py-12 lg:py-16">
            <div className="text-gray-400 text-4xl mb-4">👥</div>
            <h3 className="text-lg lg:text-xl font-semibold text-gray-600 mb-2">
              No users found
            </h3>
            <p className="text-gray-500 text-sm lg:text-base">
              {searchTerm || filterType !== "all"
                ? "Try adjusting your search or filter"
                : "Get started by adding your first user"}
            </p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {renderPagination()}

      {/* Permissions Modal */}
      {showPermissionsModal && selectedUser && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black bg-opacity-50 transition-opacity"
            onClick={handleCloseModal}
          ></div>

          {/* Modal Container */}
          <div className="flex min-h-screen items-center justify-center p-4">
            <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-2xl mx-auto transform transition-all">
              {/* Modal Header */}
              <div className="flex items-center justify-between p-4 lg:p-5 border-b border-gray-200">
                <div>
                  <h2 className="text-lg lg:text-xl font-bold text-gray-800">
                    Permissions
                  </h2>
                  <p className="text-xs lg:text-sm text-gray-600 mt-1">
                    Manage permissions for {selectedUser.name}
                  </p>
                </div>
                <button
                  onClick={handleCloseModal}
                  className="p-2 hover:bg-gray-100 rounded-xl transition-all duration-200"
                >
                  <FaTimes className="h-4 w-4 text-gray-500" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 lg:p-5">
                {/* User Info Card */}
                <div className="bg-gradient-to-r from-blue-50 to-blue-100/50 rounded-xl p-3 flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-blue-600 rounded-lg flex items-center justify-center">
                    <span className="text-white font-bold text-sm">
                      {selectedUser.name.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-800">
                      {selectedUser.name}
                    </h3>
                    <p className="text-xs text-gray-600">{selectedUser.email}</p>
                  </div>
                </div>

                {/* Permissions Table */}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-100 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-semibold text-gray-700">
                          Permission
                        </th>
                        <th className="px-4 py-2 text-center text-xs font-semibold text-gray-700">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-800">
                          Can Create
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2 justify-center">
                            <button
                              onClick={() => handlePermissionToggle("canCreate", true)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                permissions.canCreate
                                  ? "bg-green-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Allow
                            </button>
                            <button
                              onClick={() => handlePermissionToggle("canCreate", false)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                !permissions.canCreate
                                  ? "bg-red-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Denied
                            </button>
                          </div>
                        </td>
                      </tr>
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-800">
                          Can Read
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2 justify-center">
                            <button
                              onClick={() => handlePermissionToggle("canRead", true)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                permissions.canRead
                                  ? "bg-green-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Allow
                            </button>
                            <button
                              onClick={() => handlePermissionToggle("canRead", false)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                !permissions.canRead
                                  ? "bg-red-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Denied
                            </button>
                          </div>
                        </td>
                      </tr>
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-800">
                          Can Update
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2 justify-center">
                            <button
                              onClick={() => handlePermissionToggle("canUpdate", true)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                permissions.canUpdate
                                  ? "bg-green-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Allow
                            </button>
                            <button
                              onClick={() => handlePermissionToggle("canUpdate", false)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                !permissions.canUpdate
                                  ? "bg-red-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Denied
                            </button>
                          </div>
                        </td>
                      </tr>
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-800">
                          Can Delete
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-2 justify-center">
                            <button
                              onClick={() => handlePermissionToggle("canDelete", true)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                permissions.canDelete
                                  ? "bg-green-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Allow
                            </button>
                            <button
                              onClick={() => handlePermissionToggle("canDelete", false)}
                              className={`px-4 py-1.5 rounded-lg font-medium text-xs transition-all duration-200 ${
                                !permissions.canDelete
                                  ? "bg-red-500 text-white shadow-md"
                                  : "bg-white text-gray-600 border border-gray-300 hover:bg-gray-50"
                              }`}
                            >
                              Denied
                            </button>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex flex-col sm:flex-row gap-2 p-4 lg:p-5 border-t border-gray-200">
                <button
                  onClick={handleCloseModal}
                  className="flex-1 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-all duration-200 font-medium text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSubmitPermissions}
                  className="flex-1 px-4 py-2 bg-gradient-to-r from-green-500 to-green-600 text-white rounded-xl hover:from-green-600 hover:to-green-700 transition-all duration-200 font-medium text-sm shadow-lg"
                >
                  Submit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AllUsers;
