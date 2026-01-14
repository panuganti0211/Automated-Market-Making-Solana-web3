import React, { useState, useEffect } from "react";
import { FaSearch, FaFilter, FaChevronLeft, FaChevronRight, FaTimes } from "react-icons/fa";
import { authAPI } from "../../services/api";

const Useractivity = () => {
  const [activities, setActivities] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(10);
  const [filterType, setFilterType] = useState(null); // 'admin' or 'subadmin'

  useEffect(() => {
    fetchUserActivity(currentPage, filterType);
  }, [currentPage, filterType]);

  const fetchUserActivity = async (page = 1, type = null) => {
    try {
      setLoading(true);
      setError(null);
      const params = { page, limit };
      if (type) {
        params.type = type;
      }
      const response = await authAPI.getUserActivity(params);
      
      // Handle different response structures
      if (response.data) {
        if (response.data.data && Array.isArray(response.data.data)) {
          setActivities(response.data.data);
          // Check for pagination metadata
          if (response.data.pagination) {
            setTotalPages(response.data.pagination.totalPages || 1);
            setTotal(response.data.pagination.total || 0);
          } else if (response.data.totalPages) {
            setTotalPages(response.data.totalPages);
            setTotal(response.data.totalRecords || response.data.total || response.data.data.length);
          } else {
            setTotalPages(1);
            setTotal(response.data.totalRecords || response.data.data.length);
          }
        } else if (Array.isArray(response.data)) {
          setActivities(response.data);
          setTotalPages(1);
          setTotal(response.data.length);
        } else {
          setActivities([]);
          setTotalPages(1);
          setTotal(0);
        }
      } else {
        setActivities([]);
        setTotalPages(1);
        setTotal(0);
      }
    } catch (err) {
      console.error("Error fetching user activity:", err);
      setError("Failed to fetch user activity data");
      setActivities([]);
    } finally {
      setLoading(false);
    }
  };

  // Handle search input change
  const handleSearchChange = (e) => {
    const value = e.target.value.toLowerCase().trim();
    setSearchTerm(e.target.value);
    
    // Check if user typed "admin" or "subadmin"
    if (value === "admin") {
      setFilterType("admin");
      setCurrentPage(1); // Reset to first page
    } else if (value === "subadmin") {
      setFilterType("subadmin");
      setCurrentPage(1); // Reset to first page
    } else if (value === "") {
      // Clear filter when search is empty
      setFilterType(null);
      setCurrentPage(1);
    }
    // For other search terms, we'll do client-side filtering
  };

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm("");
    setFilterType(null);
    setCurrentPage(1);
  };

  // Client-side filtering for other search terms (name, action, description)
  const filteredActivities = activities.filter((activity) => {
    // If search term is "admin" or "subadmin", don't filter (API handles it)
    const searchLower = searchTerm.toLowerCase().trim();
    if (searchLower === "admin" || searchLower === "subadmin" || !searchTerm) {
      return true;
    }
    
    // Otherwise, filter by name, action, or description
    return (
      (activity.name &&
        activity.name.toLowerCase().includes(searchLower)) ||
      (activity.action &&
        activity.action.toLowerCase().includes(searchLower)) ||
      (activity.description &&
        activity.description.toLowerCase().includes(searchLower))
    );
  });

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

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

  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (err) {
      return dateString;
    }
  };

  const getActionColor = (action) => {
    if (!action) return "bg-gray-100 text-gray-800";
    const actionUpper = action.toUpperCase();
    if (actionUpper.includes("DELETE")) {
      return "bg-red-100 text-red-800";
    } else if (actionUpper.includes("CREATE") || actionUpper.includes("ADD")) {
      return "bg-green-100 text-green-800";
    } else if (actionUpper.includes("UPDATE") || actionUpper.includes("EDIT")) {
      return "bg-blue-100 text-blue-800";
    } else {
      return "bg-gray-100 text-gray-800";
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 mb-2">
          User Activity
        </h1>
        <p className="text-sm lg:text-base text-gray-600">
          Monitor and track all user activities across the system.
        </p>
      </div>

      {/* Controls Section */}
      <div className="flex flex-col gap-4 mb-6">
        {/* Search and Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1 sm:max-w-xs">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <FaSearch className="h-4 w-4 text-gray-400" />
            </div>
            <input
              type="text"
              placeholder="Search activities or type 'admin'/'subadmin'..."
              value={searchTerm}
              onChange={handleSearchChange}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                }
              }}
              className="pl-10 pr-4 py-3 w-full bg-white border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base"
            />
          </div>

          {/* Filter Button */}
          <button className="px-4 py-3 bg-white border border-gray-300 rounded-2xl hover:bg-gray-50 transition-all duration-200 flex items-center gap-2 text-sm lg:text-base">
            <FaFilter className="h-4 w-4 text-gray-600" />
            <span>Filter</span>
          </button>

          {/* Clear Filters Button */}
          {(filterType || searchTerm) && (
            <button
              onClick={clearFilters}
              className="px-4 py-3 bg-red-50 border border-red-200 text-red-600 rounded-2xl hover:bg-red-100 transition-all duration-200 flex items-center gap-2 text-sm lg:text-base"
            >
              <FaTimes className="h-4 w-4" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {/* Active Filter Indicator */}
        {filterType && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">Filtered by:</span>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800 capitalize">
              {filterType}
            </span>
            <span className="text-sm text-gray-500">
              ({total} {total === 1 ? "record" : "records"})
            </span>
          </div>
        )}
      </div>

      {/* Activities Table */}
      <div className="bg-white rounded-3xl shadow-xl border border-white/60 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px]">
            <thead className="bg-gradient-to-r from-green-50 to-green-100/50 border-b border-green-100">
              <tr>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  User Name
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Action
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Description
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  IP Address
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  User Agent
                </th>
                <th className="px-4 lg:px-6 py-4 lg:py-5 text-left text-xs lg:text-sm font-semibold text-gray-700 uppercase tracking-wider">
                  Date & Time
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200/60">
              {filteredActivities.map((activity, index) => (
                <tr
                  key={activity._id || index}
                  className="hover:bg-gray-50/80 transition-colors duration-150"
                >
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <div className="text-sm lg:text-base font-semibold text-gray-900">
                      {activity.name || "N/A"}
                    </div>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs lg:text-sm font-medium ${getActionColor(
                        activity.action
                      )}`}
                    >
                      {activity.action || "N/A"}
                    </span>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <div
                      className="text-sm lg:text-base text-gray-600 max-w-xs truncate"
                      title={activity.description}
                    >
                      {activity.description || "N/A"}
                    </div>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <div className="text-sm lg:text-base text-gray-600 font-mono">
                      {activity.ipAddress || "N/A"}
                    </div>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5">
                    <div
                      className="text-xs lg:text-sm text-gray-600 max-w-xs truncate"
                      title={activity.userAgent}
                    >
                      {activity.userAgent || "N/A"}
                    </div>
                  </td>
                  <td className="px-4 lg:px-6 py-4 lg:py-5 text-sm lg:text-base text-gray-500">
                    {formatDate(activity.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredActivities.length === 0 && (
          <div className="text-center py-12 lg:py-16">
            <div className="text-gray-400 text-4xl mb-4">📊</div>
            <h3 className="text-lg lg:text-xl font-semibold text-gray-600 mb-2">
              No activities found
            </h3>
            <p className="text-gray-500 text-sm lg:text-base">
              {searchTerm
                ? "Try adjusting your search terms"
                : error
                ? error
                : "No user activity records available"}
            </p>
            {error && (
              <button
                onClick={() => fetchUserActivity(currentPage, filterType)}
                className="mt-4 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pagination */}
      {renderPagination()}
    </div>
  );
};

export default Useractivity;

