import React, { useState, useEffect, useRef } from "react";
import { useAuth } from "../../context/AuthContext";
import { useNavigate, useLocation, Link } from "react-router-dom";
import {
  FaEnvelope,
  FaLock,
  FaSpinner,
  FaEye,
  FaEyeSlash,
  FaCheck,
  FaQrcode,
} from "react-icons/fa";
import { authAPI } from "../../services/api";
import toast from "react-hot-toast";
import QRCode from "qrcode";

const Login = () => {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [otpError, setOtpError] = useState("");
  const [sessionToken, setSessionToken] = useState("");
  const [userData, setUserData] = useState(null);
  const [qrCode, setQrCode] = useState("");
  const otpInputRefs = useRef([]);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = location.state?.from?.pathname;

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await authAPI.login(formData.email, formData.password);

      if (response && (response.status === 200 || response.status === 201)) {
        const data = response.data;

        console.log("login data", data);

        if (data.needsOTPVerification || data.requiresOTP) {
          toast.success(data.message || "Please verify with OTP");
          setSessionToken(data.tempToken);

          if (data.qrCode) {
            setQrCode(data.qrCode);
          }

          setUserData(data.user);
          setRequiresOtp(true);
        } else {
          toast.success(data.message);
          login(data.token, data.user);
          navigate("/dashboard", { replace: true });
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Login failed");
      setError(error.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    const digit = value.replace(/[^0-9]/g, "");
    const newOtpDigits = [...otpDigits];
    newOtpDigits[index] = digit ? digit[0] : "";
    setOtpDigits(newOtpDigits);
    setOtpError("");

    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpBackspace = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text");
    const pastedDigits = pastedData.replace(/[^0-9]/g, "").slice(0, 6);
    
    if (pastedDigits.length > 0) {
      const newOtpDigits = [...otpDigits];
      for (let i = 0; i < pastedDigits.length && i < 6; i++) {
        newOtpDigits[i] = pastedDigits[i];
      }
      setOtpDigits(newOtpDigits);
      
      if (pastedDigits.length === 6) {
        otpInputRefs.current[5]?.focus();
      } else {
        otpInputRefs.current[Math.min(pastedDigits.length, 5)]?.focus();
      }
    }
  };

  const handleOtpSubmit = async (e) => {
    e.preventDefault();
    const otp = otpDigits.join("");
    if (otp.length !== 6) {
      setOtpError("Please enter a valid 6-digit OTP");
      return;
    }

    setLoading(true);
    setOtpError("");

    try {
      const response = await authAPI.verifyLogin(otp, sessionToken);
      console.log("verifyLogin data", response);
      if (response && response.status === 200) {
        const data = response.data;

        console.log("verifyLogin data", data);

        toast.success(data.message || "Login successful!");
        login(data.token, data.user);
        setTimeout(() => {
          navigate("/dashboard", { replace: true });
        }, 800);
      }
    } catch (error) {
      const errorMsg =
        error.response?.data?.message || "OTP verification failed";
      toast.error(errorMsg);
      setOtpError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-purple-100 py-12 px-4 sm:px-6 lg:px-8">
      <div
        className={`w-full ${qrCode && requiresOtp ? "max-w-6xl" : "max-w-md"}`}
      >
        <div
          className={`${
            qrCode && requiresOtp
              ? "grid grid-cols-1 md:grid-cols-2 gap-8 items-center"
              : ""
          }`}
        >
          <div
            className={`${
              qrCode && requiresOtp ? "max-w-md mx-auto md:mx-0" : "mx-auto"
            } w-full bg-white rounded-3xl shadow-xl border border-gray-100 p-8`}
          >
            <div className={requiresOtp ? "space-y-6" : "space-y-8"}>
              <div>
                <h2 className="text-center text-3xl font-extrabold text-gray-900">
                  {requiresOtp ? "OTP Authentication" : "Sign in to your account"}
                </h2>
                {requiresOtp && (
                  <p className="mt-1 text-center text-sm text-gray-600">
                    Enter the 6 digit OTP sent to your email.
                  </p>
                )}
                {!requiresOtp && (
                  <p className="mt-2 text-center text-sm text-gray-600">
                    Welcome back to your wallet
                  </p>
                )}
              </div>

              <form
                className={requiresOtp ? "space-y-4" : "space-y-6"}
                onSubmit={requiresOtp ? handleOtpSubmit : handleSubmit}
              >
                {(error || otpError) && (
                  <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-xl text-sm">
                    {error || otpError}
                  </div>
                )}

                {!requiresOtp ? (
                  <>
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="email"
                          className="block text-sm font-medium text-gray-700"
                        >
                          Email address
                        </label>
                        <div className="mt-1 relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <FaEnvelope className="h-5 w-5 text-gray-400" />
                          </div>
                          <input
                            id="email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            required
                            value={formData.email}
                            onChange={handleChange}
                            disabled={loading}
                            className="appearance-none relative block w-full pl-10 pr-3 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-2xl focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm disabled:opacity-50"
                            placeholder="Enter your email"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="password"
                          className="block text-sm font-medium text-gray-700"
                        >
                          Password
                        </label>
                        <div className="mt-1 relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <FaLock className="h-5 w-5 text-gray-400" />
                          </div>
                          <input
                            id="password"
                            name="password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            required
                            value={formData.password}
                            onChange={handleChange}
                            disabled={loading}
                            className="appearance-none relative block w-full pl-10 pr-10 py-3 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-2xl focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm disabled:opacity-50"
                            placeholder="Enter your password"
                          />
                          <button
                            type="button"
                            className="absolute inset-y-0 right-0 pr-3 flex items-center"
                            onClick={() => setShowPassword(!showPassword)}
                            disabled={loading}
                          >
                            {showPassword ? (
                              <FaEyeSlash className="h-5 w-5 text-gray-400" />
                            ) : (
                              <FaEye className="h-5 w-5 text-gray-400" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="group relative w-full flex justify-center py-3 px-4 border border-transparent text-sm font-medium rounded-2xl text-white bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-all duration-200"
                      >
                        {loading ? (
                          <FaSpinner className="animate-spin h-5 w-5" />
                        ) : (
                          "Sign in"
                        )}
                      </button>
                    </div>

                    <div className="text-center">
                      <span className="text-sm text-gray-600">
                        Don't have an account?{" "}
                        <Link
                          to="/signup"
                          className="font-medium text-blue-600 hover:text-blue-500"
                        >
                          Sign up
                        </Link>
                      </span>
                    </div>

                    <div className="text-center text-xs text-gray-500 mt-6">
                      <p className="font-semibold mb-2">Demo credentials:</p>
                      <p>Admin: admin@example.com / admin123</p>
                      <p>User: user@example.com / user123</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-center gap-4 py-6">
                      {otpDigits.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => (otpInputRefs.current[index] = el)}
                          type="text"
                          inputMode="numeric"
                          maxLength="1"
                          value={digit}
                          onChange={(e) => handleOtpChange(index, e.target.value)}
                          onKeyDown={(e) => handleOtpBackspace(index, e)}
                          onPaste={index === 0 ? handleOtpPaste : undefined}
                          disabled={loading}
                          placeholder="0"
                          className="w-14 h-14 text-center text-2xl font-bold border-2 border-gray-300 placeholder-gray-400 text-gray-900 rounded-lg focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 disabled:opacity-50 transition-all duration-200"
                        />
                      ))}
                    </div>

                    <div className="space-y-2">
                      <button
                        type="submit"
                        disabled={loading || otpDigits.some((d) => d === "")}
                        className="w-full flex justify-center items-center py-3 px-4 border border-transparent text-sm font-medium rounded-2xl text-white bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition-all duration-200"
                      >
                        {loading ? (
                          <FaSpinner className="animate-spin h-5 w-5" />
                        ) : (
                          <>
                            <FaCheck className="mr-2" /> Verify OTP
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRequiresOtp(false);
                          setOtpDigits(["", "", "", "", "", ""]);
                          setOtpError("");
                          setSessionToken("");
                          setUserData(null);
                          setQrCode("");
                        }}
                        className="w-full text-sm text-blue-600 hover:text-blue-500 hover:bg-blue-50 font-medium py-3 px-4 border border-gray-300 rounded-2xl transition-all duration-200"
                      >
                        Back to Login
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          </div>

          {qrCode && requiresOtp && (
            <div className="p-5 flex flex-col items-center justify-center space-y-6">
              <div className="bg-gradient-to-br from-blue-50 to-purple-50 p-8 rounded-3xl shadow-xl border border-gray-200">
                <img
                  src={qrCode}
                  alt="QR Code for 2FA Setup"
                  className="w-72 h-72 object-contain"
                  onError={(e) => {
                    e.target.src =
                      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='288' height='288'%3E%3Crect width='288' height='288' fill='%23f3f4f6'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dy='.3em' font-family='sans-serif' font-size='18' fill='%236b7280'%3EQR Code%3C/text%3E%3C/svg%3E";
                  }}
                />
              </div>
              <div className="w-full">
                <h3 className="text-center text-2xl font-bold text-gray-900 mb-2">
                  Scan QR Code
                </h3>
                <p className="text-center text-sm text-gray-600 mb-6">
                  Open Google Authenticator and scan this code
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Login;
