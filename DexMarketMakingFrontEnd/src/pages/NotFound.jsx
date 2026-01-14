import React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { FaHome, FaArrowLeft } from "react-icons/fa";

const NotFound = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isAdmin } = useAuth();

  const handleGoBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      // If no history, go to appropriate dashboard
      const defaultRoute = isAuthenticated()
        ? isAdmin()
          ? "/admin/dashboard"
          : "/dashboard"
        : "/login";
      navigate(defaultRoute);
    }
  };

  const handleGoHome = () => {
    const defaultRoute = isAuthenticated()
      ? isAdmin()
        ? "/admin/dashboard"
        : "/dashboard"
      : "/login";
    navigate(defaultRoute);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-purple-100 px-4">
      <div className="max-w-md w-full text-center">
        <div className="mb-8">
          <div className="text-9xl font-bold text-gray-300 mb-4">404</div>
          <h1 className="text-4xl font-bold text-gray-800 mb-4">
            Page Not Found
          </h1>
          <p className="text-gray-600 text-lg mb-8">
            The page you're looking for doesn't exist or has been moved.
          </p>
        </div>

        <div className="space-y-4">
          <button
            onClick={handleGoBack}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white py-3 px-6 rounded-2xl hover:from-blue-600 hover:to-blue-700 transition-all duration-200 font-semibold shadow-lg"
          >
            <FaArrowLeft className="w-4 h-4" />
            Go Back
          </button>

          <button
            onClick={handleGoHome}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-purple-500 to-purple-600 text-white py-3 px-6 rounded-2xl hover:from-purple-600 hover:to-purple-700 transition-all duration-200 font-semibold shadow-lg"
          >
            <FaHome className="w-4 h-4" />
            Go to {isAuthenticated() ? "Dashboard" : "Home"}
          </button>
        </div>

        <div className="mt-8 text-sm text-gray-500">
          <p>If you believe this is an error, please contact support.</p>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
