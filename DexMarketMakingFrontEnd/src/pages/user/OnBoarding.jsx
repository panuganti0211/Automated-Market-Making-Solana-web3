// src/pages/user/OnBoarding.jsx
import { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import {
  FaSync,
  FaTrash,
  FaCheckCircle,
  FaCheck,
  FaTimes,
  FaEye,
  FaEyeSlash,
  FaWallet,
  FaExclamationTriangle,
  FaCopy,
  FaChevronLeft,
  FaChevronRight,
  FaChevronDown,
} from "react-icons/fa";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";

const CustomDropdown = ({
  label,
  icon,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [buttonRect, setButtonRect] = useState(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        buttonRef.current &&
        !buttonRef.current.contains(event.target) &&
        menuRef.current &&
        !menuRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  const handleToggle = () => {
    if (!disabled) {
      if (!isOpen) {
        const rect = buttonRef.current?.getBoundingClientRect();
        setButtonRect(rect);
      }
      setIsOpen(!isOpen);
    }
  };

  const handleSelectOption = (optionValue) => {
    onChange(optionValue);
    setIsOpen(false);
  };

  const selectedLabel =
    options.find((opt) => opt.value === value)?.label || placeholder;

  return (
    <div className="group">
      <label className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
        <span>{icon}</span>
        {label}
      </label>
      <div className="relative w-full">
        <button
          ref={buttonRef}
          onClick={handleToggle}
          disabled={disabled}
          className={`w-full px-4 py-4 bg-white/90 border-2 rounded-2xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-base font-medium shadow-lg group-hover:shadow-xl flex items-center justify-between gap-2 ${
            disabled
              ? "border-slate-100 text-slate-400 cursor-not-allowed opacity-60"
              : "border-slate-200 text-slate-700"
          }`}
        >
          <span className="truncate">{selectedLabel}</span>
          <FaChevronDown
            size={14}
            className={`transition-transform flex-shrink-0 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {isOpen &&
          !disabled &&
          buttonRect &&
          createPortal(
            <div
              ref={menuRef}
              className="fixed bg-white border border-slate-300 rounded-2xl shadow-xl z-50 overflow-y-auto max-h-64"
              style={{
                left: `${buttonRect.left}px`,
                top: `${buttonRect.bottom + 8}px`,
                width: `${buttonRect.width}px`,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {options.map((option) => (
                <button
                  key={option.value}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSelectOption(option.value);
                  }}
                  className={`w-full text-left px-4 py-3 font-medium transition-all whitespace-nowrap ${
                    value === option.value
                      ? "bg-gradient-to-r from-blue-600 to-cyan-600 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  } ${
                    option.value === options[0].value ? "rounded-t-2xl" : ""
                  } ${
                    option.value === options[options.length - 1].value
                      ? "rounded-b-2xl"
                      : ""
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>,
            document.body
          )}
      </div>
    </div>
  );
};

const OnBoarding = () => {
  // Responsive truncation helper
  const truncateResponsive = (value) => {
    if (typeof value !== "string" || value.length <= 16) return value;
    if (window.innerWidth >= 1024) {
      // Large screens (lg+)
      return `${value.slice(0, 12)}...${value.slice(-12)}`;
    } else if (window.innerWidth >= 640) {
      // Medium screens (sm/md)
      return `${value.slice(0, 8)}...${value.slice(-8)}`;
    } else {
      // Small screens
      return `${value.slice(0, 5)}...${value.slice(-5)}`;
    }
  };

  const truncateAddress = (address) => {
    if (!address || typeof address !== "string") return address;
    if (address.length <= 16) return address;
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  // State for number of wallets to generate
  const [numWallets, setNumWallets] = useState("");

  const [mainWallets, setMainWallets] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [poolTypes, setPoolTypes] = useState([]);
  const [pairs, setPairs] = useState([]);

  const [MWalletNumber, setMWalletNumber] = useState("");
  const [tokenNumber, setTokenNumber] = useState("");
  const [poolNumber, setPoolNumber] = useState("");
  const [pairType, setPairType] = useState("");

  // State for wallet data from API response
  const [walletData, setWalletData] = useState(null);
  const [selectedWalletIds, setSelectedWalletIds] = useState([]);

  const [reconciliationData, setReconciliationData] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [_totalRecords, _setTotalRecords] = useState(0);
  const [limit] = useState(10);

  // Fetch main wallets on mount
  // Fetch pool types function (moved outside useEffect)
  const fetchPoolTypes = async (tokenNum) => {
    try {
      if (!tokenNum) {
        setPoolTypes([]);
        return;
      }

      const response = await subAdminAPI.getTokensWithPools({
        tokenNumber: tokenNum,
      });
      if (response && response.status === 200) {
        const poolTypesArray = response.data.data[0]?.poolTypes || [];
        console.log(
          "fetchPoolTypes response poolTypes:",
          response.data.data[0]
        );

        // Transform API response to dropdown format
        const poolTypesData = poolTypesArray.map((poolType) => ({
          value: poolType.toLowerCase(),
          label: poolType,
        }));

        setPoolTypes(poolTypesData);
      }
    } catch (error) {
      console.log("Error in fetchPoolTypes:", error);
      setPoolTypes([]);
    }
  };

  // Fetch main wallets on mount
  useEffect(() => {
    fetchPoolTypes();
  }, []);

  // Fetch main wallets on mount
  useEffect(() => {
    const fetchMainWallets = async () => {
      try {
        const response = await subAdminAPI.getMainWallets();
        if (response && response.status === 200) {
          setMainWallets(response.data.data || []);
        }
      } catch (error) {
        console.log("Error in fetchMainWallets:", error);
      }
    };
    fetchMainWallets();
  }, []);

  // Fetch tokens and pool types when main wallet changes
  useEffect(() => {
    if (!MWalletNumber) {
      setTokens([]);
      setTokenNumber("");
      setPoolTypes([]);
      setPairType("");
      setPairs([]);
      setPoolNumber("");
      return;
    }
    const fetchTokens = async () => {
      try {
        const response = await subAdminAPI.getTokens({ MWalletNumber });
        console.log("fetchTokens response:", response.data.data);
        if (response && response.status === 200) {
          setTokens(response.data.data || []);
        }
      } catch (error) {
        console.log("Error in fetchTokens:", error);
      }
    };
    fetchTokens();
    setTokenNumber("");
    setPoolTypes([]);
    setPairType("");
    setPairs([]);
    setPoolNumber("");
  }, [MWalletNumber]);

  // Fetch pool types when token changes
  useEffect(() => {
    if (!tokenNumber) {
      setPoolTypes([]);
      setPairType("");
      setPairs([]);
      setPoolNumber("");
      return;
    }
    fetchPoolTypes(tokenNumber);
    setPairType("");
    setPairs([]);
    setPoolNumber("");
  }, [tokenNumber]);

  // Fetch pairs when pool type (pairType) changes
  useEffect(() => {
    if (!pairType) {
      setPairs([]);
      setPoolNumber("");
      return;
    }

    console.log("pairType changed:", pairType);
    console.log("tokenNumber:", tokenNumber);

    const fetchGetLiquidityPools = async () => {
      try {
        const response = await subAdminAPI.getLiquidityPools({
          poolType: pairType,
          tokenNumber: tokenNumber,
        });
        console.log("fetchGetLiquidityPools response:", response.data.data);
        if (response && response.status === 200) {
          setPairs(response.data.data || []);
        }
      } catch (error) {
        console.log("Error in fetchGetLiquidityPools:", error);
      }
    };
    fetchGetLiquidityPools();
    setPoolNumber("");
  }, [pairType]);

  const handleCreateWalletString = async (count = numWallets) => {
    console.log(
      "MWalletNumber:",
      MWalletNumber,
      tokenNumber,
      poolNumber,
      pairType
    );

    // Only proceed if all selections are made
    if (!MWalletNumber || !tokenNumber || !poolNumber || !pairType || !count) {
      alert(
        "Please select all configuration options and enter number of wallets."
      );
      return;
    }
    const data = {
      MWalletNumber,
      tokenNumber,
      poolNumber,
      pairType,
      count: count,
    };

    console.log("Creating wallet string with data:", data);

    try {
      const response = await subAdminAPI.createWalletString(data);
      console.log("createWalletString response:", response);
      if (response && response.status === 200) {
        const walletData = response.data;
        setWalletData(walletData);
        setSelectedWalletIds(walletData.walletIds || []);
        setNumWallets(count); // Update the count in state
      }
    } catch (error) {
      console.log(
        "Error in createWalletString in handleCreateWalletString:",
        error
      );
    }
  };

  const handleGeneratePoolWallets = async () => {
    if (!selectedWalletIds.length) {
      alert("Please select at least one wallet to generate");
      return;
    }

    const data = {
      walletIds: selectedWalletIds,
    };

    console.log("DATA", data);

    try {
      const response = await subAdminAPI.generatePoolWallets(data);
      if (response && response.status === 200) {
        setWalletData(null);
        setSelectedWalletIds([]);
        setMWalletNumber("");
        setTokenNumber("");
        setPoolNumber("");
        setPairType("");
        setNumWallets("");
        fetchReconciliationData(); // Fetch latest reconciliation data after generation
      }
    } catch (error) {
      console.log(
        "Error in generatePoolWallets in handleGeneratePoolWallets:",
        error
      );
    }
  };

  const handleClearWalletData = () => {
    setWalletData(null);
    setSelectedWalletIds([]);
  };

  const handleRemoveWalletId = async (walletIdToRemove) => {
    // Remove the specific wallet and regenerate with count-1
    const newCount = numWallets - 1;

    if (newCount > 0) {
      // Call the API again with the updated count
      await handleCreateWalletString(newCount);
    } else {
      // If no wallets left, clear the data
      setWalletData(null);
      setSelectedWalletIds([]);
      setNumWallets("");
    }
  };

  const handleSelectAll = () => {
    if (selectedWalletIds.length === walletData.walletIds.length) {
      setSelectedWalletIds([]);
    } else {
      setSelectedWalletIds([...walletData.walletIds]);
    }
  };

  const fetchReconciliationData = async (page = 1) => {
    try {
      console.log(
        `[OnBoarding] Fetching reconciliation data - Page: ${page}, Limit: ${limit}`
      );

      const response = await subAdminAPI.reconciliation({ page, limit });

      if (response && response.status === 200) {
        console.log("[OnBoarding] API Response:", response.data);

        const { data: wallets, pagination } = response.data;

        if (pagination) {
          console.log("[OnBoarding] Pagination Info:", pagination);
          console.log(
            `[OnBoarding] Total Pages: ${pagination.totalPages}, Total Records: ${pagination.totalWallets}, Current Page: ${pagination.currentPage}`
          );
          setTotalPages(pagination.totalPages || 1);
          _setTotalRecords(pagination.totalWallets || 0);
        } else {
          console.warn("[OnBoarding] No pagination info in response");
        }

        console.log(`[OnBoarding] Wallets count: ${wallets.length}`);
        console.log(`[OnBoarding] Setting current page to: ${page}`);
        setReconciliationData(wallets);
        setCurrentPage(page);
      }
    } catch (error) {
      console.error("[OnBoarding] Error fetching reconciliation data:", error);
    }
  };

  useEffect(() => {
    fetchReconciliationData();
  }, []);

  // No Data Component
  const NoDataMessage = ({
    message = "No data found",
    icon: Icon = FaExclamationTriangle,
  }) => (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="p-4 bg-slate-100 rounded-full mb-4">
        <Icon className="h-8 w-8 text-slate-400" />
      </div>
      <h3 className="text-lg font-semibold text-slate-600 mb-2">{message}</h3>
      <p className="text-slate-500 text-sm">
        Data will appear here once available
      </p>
    </div>
  );

  const handlePageChange = (newPage) => {
    console.log(
      `[OnBoarding] Page change attempted: ${newPage}, Current: ${currentPage}, Total Pages: ${totalPages}`
    );
    if (newPage >= 1 && newPage <= totalPages) {
      console.log(
        `[OnBoarding] Page change triggered - Fetching page ${newPage}`
      );
      console.log(
        `[OnBoarding] Before update - currentPage: ${currentPage}, totalPages: ${totalPages}`
      );
      fetchReconciliationData(newPage);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      console.warn(
        `[OnBoarding] Page ${newPage} out of bounds (1-${totalPages})`
      );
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
      <div className="flex items-center justify-center gap-2">
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className={`px-4 py-2 rounded-xl border transition-all duration-200 ${
            currentPage === 1
              ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-blue-500"
          }`}
        >
          <FaChevronLeft className="h-4 w-4" />
        </button>

        {startPage > 1 && (
          <>
            <button
              onClick={() => handlePageChange(1)}
              className="px-4 py-2 rounded-xl border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-blue-500 transition-all duration-200"
            >
              1
            </button>
            {startPage > 2 && <span className="px-2 text-gray-400">...</span>}
          </>
        )}

        {pages.map((page) => (
          <button
            key={page}
            onClick={() => handlePageChange(page)}
            className={`px-4 py-2 rounded-xl border transition-all duration-200 ${
              currentPage === page
                ? "bg-gradient-to-r from-blue-500 to-cyan-600 text-white border-blue-600 shadow-lg"
                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-blue-500"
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
              className="px-4 py-2 rounded-xl border bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-blue-500 transition-all duration-200"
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
              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-blue-500"
          }`}
        >
          <FaChevronRight className="h-4 w-4" />
        </button>
      </div>
    );
  };

  console.log(
    `[OnBoarding] Rendering component - currentPage: ${currentPage}, totalPages: ${totalPages}, reconciliationData count: ${reconciliationData.length}`
  );

  return (
    <div className="px-1 py-2 sm:px-2 sm:py-4 md:px-6 md:py-8 lg:px-10 lg:py-10 space-y-4 md:space-y-6 lg:space-y-8">
      {/* Header Section */}
      <div className="max-w-7xl mx-auto mb-2 px-1 sm:px-2 md:px-4 lg:px-0">
        <div className="text-center">
          <div className="inline-flex items-center gap-2 mb-1">
            <div className="p-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl shadow-lg">
              <FaWallet className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-4xl md:text-5xl font-black bg-gradient-to-r from-blue-600 via-purple-600 to-pink-500 bg-clip-text text-transparent">
              Wallet Onboarding
            </h1>
          </div>
        </div>
      </div>

      {/* Configuration Card */}
      <div className="max-w-7xl mx-auto mb-2 px-1 sm:px-2 md:px-4 lg:px-0">
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-white/60 p-3 sm:p-4 md:p-6 lg:p-8 relative overflow-visible space-y-3 md:space-y-1">
          {/* Background Gradient */}
          <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-br from-blue-400/20 via-purple-400/20 to-pink-400/20 rounded-full blur-3xl -translate-y-20 translate-x-20"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-pink-400/20 to-blue-400/20 rounded-full blur-3xl translate-y-20 -translate-x-20"></div>

          <div className="relative z-10 overflow-visible">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-4 gap-3">
              <div>
                <h2 className="text-3xl font-black bg-gradient-to-r from-blue-700 to-purple-700 bg-clip-text text-transparent mb-3">
                  Configuration
                </h2>
              </div>
            </div>

            {/* Configuration Grid - Individual Dropdowns */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2 mb-4 items-end overflow-visible">
              {/* Main Wallet Dropdown */}
              <CustomDropdown
                label="Main Wallet"
                icon="💼"
                value={MWalletNumber}
                onChange={setMWalletNumber}
                placeholder="Select Main Wallet"
                options={[
                  { value: "", label: "Select Main Wallet" },
                  ...mainWallets.map((option) => ({
                    value: option.MWalletNumber,
                    label: `${option.MWalletNumber}${
                      option.tokenName ? ` - ${option.tokenName}` : ""
                    }`,
                  })),
                ]}
              />

              {/* Token Dropdown (filtered by main wallet) */}
              <CustomDropdown
                label="Token"
                icon="🪙"
                value={tokenNumber}
                onChange={setTokenNumber}
                placeholder={
                  MWalletNumber ? "Select Token" : "Select Main Wallet First"
                }
                disabled={!MWalletNumber}
                options={[
                  {
                    value: "",
                    label: MWalletNumber
                      ? "Select Token"
                      : "Select Main Wallet First",
                  },
                  ...tokens.map((option) => ({
                    value: option.tokenNumber,
                    label: `${option.tokenNumber}${
                      option.tokenName ? ` - ${option.tokenName}` : ""
                    }`,
                  })),
                ]}
              />

              {/* Pool Type Dropdown */}
              <CustomDropdown
                label="Pool Type"
                icon="💧"
                value={pairType}
                onChange={setPairType}
                placeholder="Select Pool Type"
                disabled={!tokenNumber}
                options={[
                  { value: "", label: "Select Pool Type" },
                  ...poolTypes.map((option) => ({
                    value: option.label,
                    label: option.label,
                  })),
                ]}
              />

              {/* Pair Dropdown (filtered by pool type) */}
              <CustomDropdown
                label="Pair"
                icon="🔗"
                value={poolNumber}
                onChange={setPoolNumber}
                placeholder={
                  pairType ? "Select Pair" : "Select Pool Type First"
                }
                disabled={!pairType}
                options={[
                  {
                    value: "",
                    label: pairType ? "Select Pair" : "Select Pool Type First",
                  },
                  ...pairs.map((option) => ({
                    value: option.poolNumber,
                    label: `${option.poolNumber} - ${option.mintASymbol}-${option.mintBSymbol}`,
                  })),
                ]}
              />

              {/* Number of Wallets Input */}
              <div className="group">
                <label className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
                  <span>🔢</span>
                  Number of Wallets
                </label>
                <input
                  type="number"
                  value={numWallets}
                  onChange={(e) =>
                    setNumWallets(parseInt(e.target.value) || "")
                  }
                  placeholder="Enter number"
                  className="w-full px-4 py-4 bg-white/90 border-2 border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-base font-medium shadow-lg group-hover:shadow-xl"
                />
              </div>
            </div>

            {/* Generate Button */}
            <div className="flex justify-end pt-4 border-t border-slate-200/60">
              <button
                onClick={() => handleCreateWalletString(numWallets)}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl border border-blue-700 font-bold text-base transition-all duration-200 flex items-center gap-2 shadow-md"
              >
                <FaSync className="h-4 w-4 animate-spin-slow" />
                Generate
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Generated Wallet Data Section */}
      {walletData && (
        <div className="max-w-7xl mx-auto mb-6 px-1 sm:px-2 md:px-4 lg:px-0">
          <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-orange-200/60 p-3 sm:p-4 md:p-6 lg:p-8 relative overflow-hidden space-y-3 md:space-y-1">
            {/* Orange Gradient Background */}
            <div className="absolute inset-0 bg-gradient-to-br from-orange-400/10 to-amber-400/10"></div>
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-orange-400/20 to-amber-400/20 rounded-full blur-3xl -translate-y-20 translate-x-20"></div>

            <div className="relative z-10">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-4 gap-3">
                <div>
                  <h2 className="text-3xl font-black bg-gradient-to-r from-orange-700 to-amber-600 bg-clip-text text-transparent mb-3 flex items-center gap-3">
                    <FaCheckCircle className="h-8 w-8 text-orange-500 animate-pulse" />
                    Generated Wallet Data
                  </h2>
                  <p className="text-slate-600 text-lg font-medium">
                    {selectedWalletIds.length} of {walletData.walletIds.length}{" "}
                    wallets selected for generation
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={handleSelectAll}
                    className="px-3 py-1 bg-slate-600 hover:bg-slate-700 text-white rounded-xl border border-slate-700 font-bold text-sm transition-all duration-200 flex items-center gap-1 shadow-md"
                  >
                    {selectedWalletIds.length ===
                    walletData.walletIds.length ? (
                      <FaEyeSlash className="h-3 w-3" />
                    ) : (
                      <FaEye className="h-3 w-3" />
                    )}
                    {selectedWalletIds.length === walletData.walletIds.length
                      ? "Deselect All"
                      : "Select All"}
                  </button>

                  <button
                    onClick={handleGeneratePoolWallets}
                    disabled={selectedWalletIds.length === 0}
                    className="px-3 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded-xl border border-blue-700 font-bold text-sm transition-all duration-200 flex items-center gap-1 shadow-md"
                  >
                    <FaCheck className="h-3 w-3" />
                    Confirm ({selectedWalletIds.length})
                  </button>

                  <button
                    onClick={handleClearWalletData}
                    className="px-3 py-1 bg-red-500 hover:bg-red-600 text-white rounded-xl border border-red-600 font-bold text-sm transition-all duration-200 flex items-center gap-1 shadow-md"
                  >
                    <FaTimes className="h-3 w-3" />
                    Clear All
                  </button>
                </div>
              </div>

              {/* Basic Info Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                {[
                  {
                    label: "Wallet Base",
                    value: walletData.walletStringBase,
                    color: "from-blue-500 to-cyan-500",
                  },
                  {
                    label: "Main Wallet",
                    value: walletData.MWalletAddress,
                    color: "from-purple-500 to-pink-500",
                  },
                  {
                    label: "Token Address",
                    value: walletData.tokenAddress,
                    color: "from-orange-500 to-amber-500",
                  },
                ].map((item, index) => (
                  <div
                    key={index}
                    className="bg-white rounded-lg border border-slate-200 p-3 shadow-sm"
                  >
                    <div className="text-xs font-bold text-slate-600 mb-1">
                      {item.label}
                    </div>
                    <div
                      className={`text-lg font-mono font-extrabold bg-gradient-to-r ${item.color} bg-clip-text text-transparent break-all select-text`}
                      title={item.value}
                      style={{ wordBreak: "break-all" }}
                    >
                      {truncateResponsive(item.value)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Wallet IDs Table - Updated with Modern Responsive Design */}
              <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-slate-200/60 shadow-xl overflow-hidden">
                {walletData.walletIds.length === 0 ? (
                  <NoDataMessage message="No wallet data generated" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px]">
                      <thead>
                        <tr className="bg-gradient-to-r from-orange-50 to-amber-50/80 border-b border-orange-200/60">
                          <th className="px-4 py-4 text-center text-sm font-black text-orange-800 uppercase tracking-wider">
                            Select
                          </th>
                          <th className="px-4 py-4 text-center text-sm font-black text-orange-800 uppercase tracking-wider">
                            Wallet ID
                          </th>
                          <th className="px-4 py-4 text-center text-sm font-black text-orange-800 uppercase tracking-wider">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {walletData.walletIds.map((walletId, index) => (
                          <tr
                            key={walletId}
                            className={`group hover:bg-orange-50/50 transition-all duration-300 ${
                              !selectedWalletIds.includes(walletId)
                                ? "opacity-70"
                                : ""
                            }`}
                          >
                            <td className="px-4 py-4 text-center">
                              <div className="flex items-center justify-center">
                                <input
                                  type="checkbox"
                                  checked={selectedWalletIds.includes(walletId)}
                                  onChange={() => {
                                    if (selectedWalletIds.includes(walletId)) {
                                      setSelectedWalletIds((prev) =>
                                        prev.filter((id) => id !== walletId)
                                      );
                                    } else {
                                      setSelectedWalletIds((prev) => [
                                        ...prev,
                                        walletId,
                                      ]);
                                    }
                                  }}
                                  className="h-5 w-5 text-orange-600 focus:ring-2 focus:ring-orange-500 border-2 border-slate-300 rounded-lg transition-all duration-200"
                                />
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="flex items-center justify-center gap-3">
                                <div
                                  className={`w-3 h-3 rounded-full ${
                                    selectedWalletIds.includes(walletId)
                                      ? "bg-gradient-to-r from-green-500 to-emerald-500 shadow-lg"
                                      : "bg-gradient-to-r from-orange-400 to-amber-400"
                                  }`}
                                ></div>
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                  <span className="font-mono text-sm font-bold text-slate-800 break-all">
                                    {walletId}
                                  </span>
                                  <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2 py-1 rounded-full whitespace-nowrap">
                                    #{index + 1}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <button
                                onClick={() => handleRemoveWalletId(walletId)}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-xl transition-all duration-300 transform hover:scale-110 shadow-sm hover:shadow-md inline-block"
                                title="Remove wallet"
                              >
                                <FaTrash className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reconciliation Data Table - Updated with Modern Responsive Design */}
      <div className="max-w-7xl mx-auto px-1 sm:px-2 md:px-4 lg:px-0">
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-blue-200/60 p-3 sm:p-4 md:p-6 lg:p-8 relative overflow-hidden">
          {/* Blue Gradient Background */}
          <div className="absolute inset-0 bg-gradient-to-br from-blue-400/10 to-indigo-400/10"></div>
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-bl from-blue-400/20 to-indigo-400/20 rounded-full blur-3xl -translate-y-20 translate-x-20"></div>

          <div className="relative z-10">
            <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-slate-200/60 shadow-xl overflow-hidden">
              {reconciliationData.length === 0 ? (
                <NoDataMessage message="No data available" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1000px]">
                    <thead className="bg-gradient-to-r from-blue-50 to-indigo-50/80 sticky top-0 z-10">
                      <tr>
                        {[
                          "S.No",
                          "Wallet ID",
                          "Main Wallet",
                          "Pair",
                          "Token",
                          "Wallet Address",
                        ].map((header) => (
                          <th
                            key={header}
                            className="px-4 py-4 text-center text-xs sm:text-sm font-black text-blue-800 uppercase tracking-wider whitespace-nowrap"
                          >
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60">
                      {reconciliationData.map((data, index) => {
                        const truncateAddr = (addr) =>
                          typeof addr === "string" && addr.length > 8
                            ? `${addr.slice(0, 6)}...${addr.slice(-4)}`
                            : addr;
                        return (
                          <tr
                            key={index}
                            className="hover:bg-blue-50/50 transition-all duration-200 group"
                          >
                            <td className="px-4 py-4 text-center">
                              <div className="text-xs sm:text-sm font-mono font-bold text-slate-600">
                                {(currentPage - 1) * limit + index + 1}
                              </div>
                            </td>

                            <td className="px-4 py-4 text-center">
                              <div className="text-xs sm:text-sm font-mono font-bold text-slate-800 bg-slate-50 px-3 py-2 rounded-lg inline-block">
                                {data.wallet.walletId}
                              </div>
                            </td>
                            <td className="px-4 py-4 text-center">
                              <span className="text-xs sm:text-sm font-semibold text-slate-700 mr-2">
                                {data.MWallet.MWalletNumber}
                              </span>
                              {/* <span
                                className="cursor-pointer font-mono text-xs text-blue-700 hover:text-blue-900 break-all hover:underline transition-all duration-200"
                                title="Click to copy"
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    data.MWallet.MWalletAddress
                                  );
                                  toast.success("Copied to clipboard!");
                                }}
                              >
                                {truncateAddr(data.MWallet.MWalletAddress)}
                              </span> */}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <span className="text-xs sm:text-sm font-semibold text-slate-700 mr-2">
                                {data.pool.poolNumber} - {data.pool.mintASymbol}
                                -{data.pool.mintBSymbol}
                              </span>
                              {/* <span
                                className="cursor-pointer font-mono text-xs text-green-700 hover:text-green-900 break-all hover:underline transition-all duration-200"
                                title="Click to copy"
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    data.pool.pairAddress
                                  );
                                  toast.success("Copied to clipboard!");
                                }}
                              >
                                {truncateAddr(data.pool.pairAddress)}
                              </span> */}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <span className="text-xs sm:text-sm font-semibold text-slate-700 mr-2">
                                {data.pool.tokenNumber} -{" "}
                                {data.pool.mintBSymbol}
                              </span>
                              {/* <span
                                className="cursor-pointer font-mono text-xs text-purple-700 hover:text-purple-900 break-all hover:underline transition-all duration-200"
                                title="Click to copy"
                                onClick={() => {
                                  navigator.clipboard.writeText(
                                    data.pool.mintBAddress
                                  );
                                  toast.success("Copied to clipboard!");
                                }}
                              >
                                {truncateAddr(data.pool.mintBAddress)}
                              </span> */}
                            </td>
                            <td className="px-4 py-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <div className="bg-orange-100 px-2 py-1 rounded border border-orange-200">
                                  <span className="text-xs font-mono text-gray-900">
                                    {truncateAddress(data.wallet.address)}
                                  </span>
                                </div>
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(
                                      data.wallet.address
                                    );
                                    toast.success("Copied to clipboard!");
                                  }}
                                  className="text-gray-400 hover:text-orange-600 transition-colors p-1"
                                  title="Copy wallet address"
                                >
                                  <FaCopy className="text-xs" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Pagination and Total Records */}
            {reconciliationData.length > 0 && (
              <div className="flex items-center justify-between mt-4">
                <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-xl">
                  <span className="text-sm font-bold text-blue-700">
                    Total Records: {_totalRecords}
                  </span>
                </div>
                <div className="flex-1 flex justify-center">
                  {renderPagination()}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnBoarding;
