// import React, { createContext, useState, useContext, useEffect } from "react";

// const AuthContext = createContext();

// export const useAuth = () => {
//   const context = useContext(AuthContext);
//   if (!context) {
//     throw new Error("useAuth must be used within an AuthProvider");
//   }
//   return context;
// };

// export const AuthProvider = ({ children }) => {
//   const [user, setUser] = useState(null);
//   const [loading, setLoading] = useState(true);

//   useEffect(() => {
//     const token = localStorage.getItem("authToken");
//     const userData = localStorage.getItem("userData");

//     if (token && userData) {
//       setUser(JSON.parse(userData));
//     }
//     setLoading(false);
//   }, []);

//   const login = (token, userData) => {
//     localStorage.setItem("authToken", token);
//     localStorage.setItem("userData", JSON.stringify(userData));
//     setUser(userData);
//   };

//   const logout = () => {
//     localStorage.removeItem("authToken");
//     localStorage.removeItem("userData");
//     setUser(null);
//   };

//   const isAuthenticated = () => {
//     return !!localStorage.getItem("authToken");
//   };

//   const isAdmin = () => {
//     return user?.role === "admin";
//   };

//   const isUser = () => {
//     return user?.role === "subadmin";
//   };

//   const getDefaultRoute = () => {
//     if (user?.role === "admin") {
//       return "/admin/users";
//     }
//     return "/dashboard";
//   };

//   const value = {
//     user,
//     login,
//     logout,
//     isAuthenticated,
//     isAdmin,
//     isUser,
//     getDefaultRoute,
//     loading,
//   };

//   return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
// };



import React, { createContext, useState, useContext, useEffect } from "react";

const AuthContext = createContext();
const TOKEN_EXPIRY_TIME = 24 * 60 * 60 * 1000;
// const TOKEN_EXPIRY_TIME = 1 * 60 * 1000;


export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

const isTokenExpired = () => {
  const tokenTimestamp = localStorage.getItem("tokenTimestamp");
  if (!tokenTimestamp) return true;

  const tokenAge = Date.now() - parseInt(tokenTimestamp, 10);
  return tokenAge > TOKEN_EXPIRY_TIME;
};

const clearAuthData = () => {
  localStorage.removeItem("authToken");
  localStorage.removeItem("userData");
  localStorage.removeItem("tokenTimestamp");
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("authToken");
    const userData = localStorage.getItem("userData");

    if (token && userData) {
      if (isTokenExpired()) {
        clearAuthData();
        setUser(null);
      } else {
        setUser(JSON.parse(userData));
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const tokenCheckInterval = setInterval(() => {
      if (isTokenExpired() && localStorage.getItem("authToken")) {
        clearAuthData();
        setUser(null);
        if (!window.location.pathname.includes("/login")) {
          window.location.href = "/login";
        }
      }
    }, 60000);

    return () => clearInterval(tokenCheckInterval);
  }, []);

  const login = (token, userData) => {
    localStorage.setItem("authToken", token);
    localStorage.setItem("userData", JSON.stringify(userData));
    localStorage.setItem("tokenTimestamp", Date.now().toString());
    setUser(userData);
  };

  const logout = () => {
    clearAuthData();
    setUser(null);
  };

  const isAuthenticated = () => {
    const token = localStorage.getItem("authToken");
    if (!token) return false;
    if (isTokenExpired()) {
      clearAuthData();
      return false;
    }
    return true;
  };

  const isAdmin = () => {
    return user?.role === "admin" || user?.role === "superadmin";
  };

  const isUser = () => {
    return user?.role === "subadmin";
  };

  const getDefaultRoute = () => {
    if (user?.role === "admin" || user?.role === "superadmin") {
      return "/admin/users";
    }
    return "/dashboard";
  };

  const value = {
    user,
    login,
    logout,
    isAuthenticated,
    isAdmin,
    isUser,
    getDefaultRoute,
    loading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
