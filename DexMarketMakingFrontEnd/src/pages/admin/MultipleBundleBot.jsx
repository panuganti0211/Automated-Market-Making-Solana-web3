import React, { useEffect, useState, useRef } from "react";
import { adminAPI } from "../../services/api";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";
import {
  FaChevronDown,
  FaSync,
  FaPlus,
  FaMinus,
  FaArrowsAltV,
  FaSearch,
  FaEdit,
  FaTrash,
  FaChevronLeft,
  FaChevronRight,
  FaTimes,
} from "react-icons/fa";

const MultipleBundleBot = () => {
  const [formData, setFormData] = useState({
    swapString: "",
    buyAmount: "",
    sellAmount: "",
    botStatus: "",
    address: "",
    swapType: "bundle",
    MWalletAddress: "",
    pairAddress: "",
    tokenAddress: "",
    poolType: "",
    buyCount: "0",
    sellCount: "0",
    chainType: "",
    tradeMode: "",
    walletCount: "",
    swapCount: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [walleteInfo, setWalleteInfo] = useState([]);
  const [selectedWalletInfo, setSelectedWalletInfo] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [filteredWallets, setFilteredWallets] = useState([]);
  const [isDraggingBuys, setIsDraggingBuys] = useState(false);
  const buysSliderRef = useRef(null);
  const [swapBots, setSwapBots] = useState([]);
  const [botSearchTerm, setBotSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [showForm, setShowForm] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingBotId, setEditingBotId] = useState(null);
  const [networks, setNetworks] = useState([]);
  const [showChainDropdown, setShowChainDropdown] = useState(false);
  const [chainSearchQuery, setChainSearchQuery] = useState("");
  const [showTradeModeDropdown, setShowTradeModeDropdown] = useState(false);
  const tradeModes = ["Inverse", "Reverse"];

  const handleInputChange = (e) => {
    const { name, value } = e.target;

    // If swapString (walletId) is selected, populate address fields and poolType
    if (name === "swapString" && value) {
      const selectedWallet = walleteInfo.find(
        (wallet) => wallet.walletId === value
      );
      if (selectedWallet) {
        // Handle pooltype as array (backend returns pooltype as array like ["RWA", "Clmm"])
        const poolTypeValue =
          selectedWallet.pooltype &&
          Array.isArray(selectedWallet.pooltype) &&
          selectedWallet.pooltype.length > 0
            ? selectedWallet.pooltype.join(", ") // Join all pool types with comma
            : selectedWallet.pooltype || selectedWallet.poolType || "";

        setSelectedWalletInfo(selectedWallet);

        setFormData((prev) => ({
          ...prev,
          swapString: value,
          address: selectedWallet.address || "",
          MWalletAddress: selectedWallet.MWalletAddress || "",
          pairAddress: selectedWallet.pairAddress || "",
          tokenAddress: selectedWallet.tokenAddress || "",
          poolType: poolTypeValue,
          walletCount: selectedWallet.walletCount || "",
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          [name]: value,
        }));
      }
    } else {
      setFormData((prev) => ({
        ...prev,
        [name]: value,
      }));
    }

    // Clear error when user starts typing
    if (error) setError(null);
    if (success) setSuccess(false);
  };

  // Handle buy/sell count change - Single slider controls both
  const handleCountChange = (increment) => {
    const currentBuyValue = parseInt(formData.buyCount) || 0;
    const newBuyValue = increment
      ? Math.min(currentBuyValue + 1, 10)
      : Math.max(currentBuyValue - 1, 0);
    const newSellValue = 10 - newBuyValue;

    setFormData((prev) => ({
      ...prev,
      buyCount: newBuyValue.toString(),
      sellCount: newSellValue.toString(),
    }));
  };

  // Handle slider drag - Single slider controls both buy and sell
  const handleSliderDrag = (e) => {
    if (!buysSliderRef.current) return;
    const rect = buysSliderRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    const buyValue = Math.round((percentage / 100) * 10);
    const sellValue = 10 - buyValue;

    setFormData((prev) => ({
      ...prev,
      buyCount: buyValue.toString(),
      sellCount: sellValue.toString(),
    }));
  };

  // Handle mouse events for slider
  useEffect(() => {
    const handleMouseMove = (e) => {
      if (isDraggingBuys) {
        handleSliderDrag(e);
      }
    };

    const handleMouseUp = () => {
      setIsDraggingBuys(false);
    };

    if (isDraggingBuys) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingBuys]);

  const fetchwalleteInfo = async () => {
    try {
      const response = await subAdminAPI.getLiquidityPools();
      console.log("API Response from getLiquidityPools:", response);
      if (response && response.status === 200) {
        const poolsData = response.data.data || [];
        console.log("Pools Data:", poolsData);
        const walletsMap = new Map();
        
        // Get unique walletStrings first
        const uniqueWalletStrings = [];
        const seenWallets = new Set();
        poolsData.forEach((pool) => {
          if (!seenWallets.has(pool.walletString)) {
            seenWallets.add(pool.walletString);
            uniqueWalletStrings.push(pool.walletString);
          }
        });
        console.log("Unique Wallet Strings:", uniqueWalletStrings);

        // Fetch wallet count for each unique walletString
        for (const walletString of uniqueWalletStrings) {
          try {
            const walletResponse = await subAdminAPI.getWalletInfo({
              walletString: walletString,
              page: 1,
              limit: 1,
            });
            console.log(`getWalletInfo response for ${walletString}:`, walletResponse);
            
            const walletCount =
              walletResponse?.data?.pagination?.totalWallets ||
              walletResponse?.data?.totalWallets ||
              1;
            console.log(
              `Got walletCount from getWalletInfo for ${walletString}: ${walletCount}`
            );

            // Find first pool with this walletString to get pool details
            const firstPool = poolsData.find(
              (pool) => pool.walletString === walletString
            );

            if (firstPool) {
              walletsMap.set(walletString, {
                walletId: walletString,
                walletString: walletString,
                tokenSymbol: firstPool.mintASymbol || "",
                poolMintASymbol: firstPool.mintASymbol || "",
                poolMintBSymbol: firstPool.mintBSymbol || "",
                address: firstPool.mintAAddress || "",
                MWalletAddress: firstPool.mWalletAddress || "",
                pairAddress: firstPool.pairAddress || "",
                tokenAddress: firstPool.tokenId || "",
                poolType: firstPool.pooltype || "",
                walletCount: walletCount,
              });
            }
          } catch (error) {
            console.error(
              `Error fetching wallet info for ${walletString}:`,
              error
            );
            // Fallback: use 1 if API call fails
            const firstPool = poolsData.find(
              (pool) => pool.walletString === walletString
            );
            if (firstPool) {
              walletsMap.set(walletString, {
                walletId: walletString,
                walletString: walletString,
                tokenSymbol: firstPool.mintASymbol || "",
                poolMintASymbol: firstPool.mintASymbol || "",
                poolMintBSymbol: firstPool.mintBSymbol || "",
                address: firstPool.mintAAddress || "",
                MWalletAddress: firstPool.mWalletAddress || "",
                pairAddress: firstPool.pairAddress || "",
                tokenAddress: firstPool.tokenId || "",
                poolType: firstPool.pooltype || "",
                walletCount: 1,
              });
            }
          }
        }

        const walletsArray = Array.from(walletsMap.values());
        console.log("Final Wallets Array with counts:", walletsArray);
        setWalleteInfo(walletsArray);
        setFilteredWallets(walletsArray);
      }
    } catch (error) {
      console.error("Error in fetchwalleteInfo:", error);
    }
  };
  useEffect(() => {
    fetchwalleteInfo();
  }, []);

  // Filter wallets based on search query
  useEffect(() => {
    if (searchQuery.trim() === "") {
      setFilteredWallets(walleteInfo);
    } else {
      const filtered = walleteInfo.filter((wallet) => {
        const walletDisplay = `${wallet.walletId} (${
          wallet.poolMintASymbol || ""
        }${
          wallet.poolMintBSymbol ? `-${wallet.poolMintBSymbol}` : ""
        })`.toLowerCase();
        return walletDisplay.includes(searchQuery.toLowerCase());
      });
      setFilteredWallets(filtered);
    }
  }, [searchQuery, walleteInfo]);

  // Format wallet display
  const formatWalletDisplay = (wallet) => {
    const symbols =
      wallet.poolMintASymbol && wallet.poolMintBSymbol
        ? `(${wallet.poolMintASymbol}-${wallet.poolMintBSymbol})`
        : wallet.poolMintASymbol
        ? `(${wallet.poolMintASymbol})`
        : "";
    return `${wallet.walletId} ${symbols}`;
  };

  // Handle search input change
  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setShowDropdown(true);
  };

  // Handle wallet selection
  const handleWalletSelect = (wallet) => {
    setFormData((prev) => ({
      ...prev,
      swapString: wallet.walletId,
    }));
    setSearchQuery(formatWalletDisplay(wallet));
    setShowDropdown(false);

    // Trigger the same logic as handleInputChange for swapString
    const poolTypeValue =
      wallet.pooltype &&
      Array.isArray(wallet.pooltype) &&
      wallet.pooltype.length > 0
        ? wallet.pooltype.join(", ") // Join all pool types with comma
        : wallet.pooltype || wallet.poolType || "";

    setSelectedWalletInfo(wallet);

    setFormData((prev) => ({
      ...prev,
      swapString: wallet.walletId,
      address: wallet.address || "",
      MWalletAddress: wallet.MWalletAddress || "",
      pairAddress: wallet.pairAddress || "",
      tokenAddress: wallet.tokenAddress || "",
      poolType: poolTypeValue,
      walletCount: wallet.walletCount || "",
    }));
  };

  // Handle edit bot
  const handleEditBot = (bot) => {
    console.log("Editing bot:", bot);
    console.log("Bot address:", bot.address);

    // Find the wallet info for this bot
    const wallet = walleteInfo.find((w) => w.walletId === bot.swapString);
    console.log("Found wallet:", wallet);

    // Handle poolType - could be array or string, and backend uses 'pooltype' (lowercase)
    let poolTypeValue = bot.poolType || bot.pooltype;
    if (Array.isArray(poolTypeValue)) {
      poolTypeValue = poolTypeValue.join(", ");
    }

    // Get the address - prefer wallet's address
    const addressValue = wallet && wallet.address;
    const mWalletValue = wallet && wallet.MWalletAddress;
    const pairAddressValue = wallet && wallet.pairAddress;
    const tokenAddressValue = wallet && wallet.tokenAddress;

    console.log("Setting address to:", addressValue);

    // Populate form with bot data - use bot's existing data
    setFormData({
      swapString: bot.swapString || "",
      buyAmount: bot.buyAmount || "",
      sellAmount: bot.sellAmount || "",
      botStatus: bot.botStatus || "",
      address: addressValue,
      swapType: "bundle",
      MWalletAddress: mWalletValue,
      pairAddress: pairAddressValue,
      tokenAddress: tokenAddressValue,
      poolType: poolTypeValue,
      buyCount: bot.buyCount ? bot.buyCount.toString() : bot.buysCount ? bot.buysCount.toString() : "0",
      sellCount: bot.sellCount ? bot.sellCount.toString() : bot.sellsCount ? bot.sellsCount.toString() : "0",
      chainType: bot.symbol || bot.chainType || "",
      tradeMode: bot.tradeMode || "",
      walletCount: wallet?.walletCount || bot.walletCount || "",
      swapCount: bot.swapCount || "",
    });

    // Set search query for display
    if (wallet) {
      setSearchQuery(formatWalletDisplay(wallet));
      setSelectedWalletInfo(wallet);
    } else {
      // If wallet not found, just display the swap string
      setSearchQuery(bot.swapString || "");
      setSelectedWalletInfo(null);
    }

    // Set edit mode
    setIsEditMode(true);
    setEditingBotId(bot._id);
    setShowForm(true);

    // Scroll to form
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Handle cancel edit
  const handleCancelEdit = () => {
    setIsEditMode(false);
    setEditingBotId(null);
    setFormData({
      swapString: "",
      buyAmount: "",
      sellAmount: "",
      botStatus: "",
      address: "",
      swapType: "bundle",
      MWalletAddress: "",
      pairAddress: "",
      tokenAddress: "",
      poolType: "",
      buyCount: "0",
      sellCount: "0",
      chainType: "",
      tradeMode: "",
      walletCount: "",
      swapCount: "",
    });
    setSelectedWalletInfo(null);
    setSearchQuery("");
    setShowDropdown(false);
    setShowForm(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      let response;

      if (isEditMode && editingBotId) {
        // Update existing bot - don't send swapString (it can't be changed)
        const updateData = {
          botId: editingBotId,
          buyAmount: formData.buyAmount,
          sellAmount: formData.sellAmount,
          buyCount: parseInt(formData.buyCount),
          sellCount: parseInt(formData.sellCount),
          botStatus: formData.botStatus,
          tradeMode: formData.tradeMode,
          swapCount: formData.swapCount,
        };

        response = await adminAPI.createSingleBot(updateData);
        if (response && (response.status === 200 || response.status === 201)) {
          toast.success(response.data.message || "Bot updated successfully!");
          setSuccess(true);
          // Refresh the bots list
          await fetchSwapBots();
          // Reset form and exit edit mode
          setFormData({
            swapString: "",
            buyAmount: "",
            sellAmount: "",
            botStatus: "",
            address: "",
            swapType: "bundle",
            MWalletAddress: "",
            pairAddress: "",
            tokenAddress: "",
            poolType: "",
            buyCount: "0",
            sellCount: "0",
            chainType: "",
            tradeMode: "",
            walletCount: "",
          });
          setSelectedWalletInfo(null);
          setSearchQuery("");
          setShowDropdown(false);
          setIsEditMode(false);
          setEditingBotId(null);
          setShowForm(false);
        } else {
          toast.error(response.data.message || "Failed to update bot");
        }
      } else {
        // Create new bot - don't include botId and botStatus, but include buyCount and sellCount
        const createData = {
          swapString: formData.swapString,
          buyAmount: formData.buyAmount,
          sellAmount: formData.sellAmount,
          buyCount: parseInt(formData.buyCount),
          sellCount: parseInt(formData.sellCount),
          swapType: "bundle",
          chainType: formData.chainType,
          tradeMode: formData.tradeMode,
          walletCount: formData.walletCount,
          swapCount: formData.swapCount,
        };

        response = await adminAPI.createSingleBot(createData);
        if (response && response.status === 201) {
          toast.success(response.data.message || "Bot created successfully!");
          setSuccess(true);
          // Refresh the bots list
          await fetchSwapBots();
          // Reset form after successful submission
          setFormData({
            swapString: "",
            buyAmount: "",
            sellAmount: "",
            botStatus: "",
            address: "",
            swapType: "bundle",
            MWalletAddress: "",
            pairAddress: "",
            tokenAddress: "",
            poolType: "",
            buyCount: "0",
            sellCount: "0",
            chainType: "",
            tradeMode: "",
            walletCount: "",
            swapCount: "",
          });
          setSelectedWalletInfo(null);
          setSearchQuery("");
          setShowDropdown(false);
          setShowForm(false);
        } else {
          toast.error(response.data.message || "Failed to create bot");
        }
      }
    } catch (err) {
      console.error("Error in handleSubmit:", err);
      const action = isEditMode ? "update" : "create";
      toast.error(
        err.response?.data?.message ||
          `Failed to ${action} bot. Please try again.`
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchSwapBots = async () => {
    try {
      const response = await adminAPI.getSwapBots();
      if (response && response.status === 200) {
        setSwapBots(response.data.bots || []);
      }
    } catch (error) {
      console.error("Error in fetchSwapBots:", error.response?.data?.message);
      toast.error("Failed to fetch swap bots");
    }
  };

  useEffect(() => {
    fetchSwapBots();
  }, []);

  // Reset page to 1 when search term changes
  useEffect(() => {
    setCurrentPage(1);
  }, [botSearchTerm]);

  // Filter bots based on search term and swapType (only bundle)
  const filteredBots = swapBots.filter(
    (bot) =>
      bot.swapType === "bundle" &&
      (bot.swapString?.toLowerCase().includes(botSearchTerm.toLowerCase()) ||
        bot.address?.toLowerCase().includes(botSearchTerm.toLowerCase()) ||
        bot.botStatus?.toLowerCase().includes(botSearchTerm.toLowerCase()))
  );

  // Pagination calculations
  const totalPages = Math.ceil(filteredBots.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentBots = filteredBots.slice(indexOfFirstItem, indexOfLastItem);

  // Handle page change
  const handlePageChange = (pageNumber) => {
    setCurrentPage(pageNumber);
  };

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pageNumbers = [];
    const maxPagesToShow = 5;

    if (totalPages <= maxPagesToShow) {
      for (let i = 1; i <= totalPages; i++) {
        pageNumbers.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 5; i++) {
          pageNumbers.push(i);
        }
        pageNumbers.push("...");
        pageNumbers.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pageNumbers.push(1);
        pageNumbers.push("...");
        for (let i = totalPages - 4; i <= totalPages; i++) {
          pageNumbers.push(i);
        }
      } else {
        pageNumbers.push(1);
        pageNumbers.push("...");
        for (let i = currentPage - 1; i <= currentPage + 1; i++) {
          pageNumbers.push(i);
        }
        pageNumbers.push("...");
        pageNumbers.push(totalPages);
      }
    }

    return pageNumbers;
  };

  const getStatusColor = (status) => {
    return status === "active"
      ? "bg-green-100 text-green-800"
      : "bg-red-100 text-red-800";
  };

  const getSwapTypeColor = (swapType) => {
    return swapType === "bundle"
      ? "bg-purple-100 text-purple-800"
      : "bg-blue-100 text-blue-800";
  };

  const fetchNetworks = async () => {
    try {
      setLoading(true);
      const response = await subAdminAPI.getNetworks();
      console.log("getNetworks response:", response.data.data);
      if (response && response.status === 200) {
        setNetworks(response.data.data || []);
      } else {
        setNetworks([]);
      }
    } catch (error) {
      console.error("Error fetching networks:", error);
      setNetworks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNetworks();
  }, []);

  const filteredChainNetworks = networks.filter((net) =>
    net.name?.toLowerCase().includes(chainSearchQuery.toLowerCase())
  );

  return (
    <div className="fade-in">
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 mb-2">
          {isEditMode ? "Edit Multiple Bundle Bot" : "Multiple Bundle Bot"}
        </h1>
        <p className="text-sm lg:text-base text-gray-600">
          {isEditMode
            ? "Update your bundle bot configuration and status."
            : "Create and configure a new bundle trading bot with your preferred settings."}
        </p>
      </div>

      {showForm && (
        <div className="bg-white rounded-3xl shadow-xl border border-white/60 p-6 lg:p-8 relative">
          {/* Close Form Button */}
          <button
            type="button"
            onClick={() => {
              setShowForm(false);
              if (isEditMode) {
                handleCancelEdit();
              }
            }}
            className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-xl transition-all duration-200"
            title="Close Form"
          >
            <FaTimes className="h-5 w-5 text-gray-500" />
          </button>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-sm lg:text-base">
                {error}
              </div>
            )}

            {/* Success Message */}
            {success && (
              <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-2xl text-sm lg:text-base">
                Bot created successfully!
              </div>
            )}

            {/* Legend Info */}
            <div className="mb-4 text-sm text-gray-700">
              <span className="font-semibold">M:</span> Main Wallet,
              <span className="ml-3 font-semibold">T:</span> Token Address,
              <span className="ml-3 font-semibold">P:</span> Pool Address
              {/* <span className="ml-3 font-semibold">W:</span> Wallet Address */}
            </div>

            {/* Form Grid - Responsive */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Swap String */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pair String *
                </label>
                <div className="relative">
                  {/* Search Icon */}
                  <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                    <FaSearch className="h-4 w-4 text-gray-400" />
                  </div>

                  {/* Search Input */}
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={handleSearchChange}
                    onFocus={() => !isEditMode && setShowDropdown(true)}
                    placeholder={
                      walleteInfo.length === 0
                        ? "Loading wallet strings..."
                        : "Search swap string..."
                    }
                    className={`w-full pl-11 pr-10 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base ${
                      isEditMode ? "bg-gray-50 cursor-not-allowed" : ""
                    }`}
                    disabled={loading || walleteInfo.length === 0 || isEditMode}
                    readOnly={isEditMode}
                    required={!formData.swapString}
                  />

                  {/* Dropdown Icon */}
                  {!isEditMode && (
                    <div
                      className="absolute inset-y-0 right-0 flex items-center pr-3 cursor-pointer"
                      onClick={() => setShowDropdown(!showDropdown)}
                    >
                      <FaChevronDown
                        className={`h-4 w-4 text-gray-400 transition-transform ${
                          showDropdown ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  )}

                  {/* Dropdown List */}
                  {!isEditMode &&
                    showDropdown &&
                    filteredWallets.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-2xl shadow-lg max-h-60 overflow-y-auto">
                        {filteredWallets.map((wallet, index) => (
                          <div
                            key={wallet._id || index}
                            onClick={() => handleWalletSelect(wallet)}
                            className="px-4 py-3 hover:bg-gray-100 cursor-pointer transition-colors border-b border-gray-100 last:border-b-0"
                          >
                            <span className="text-sm lg:text-base text-gray-800">
                              {formatWalletDisplay(wallet)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                  {/* No results message */}
                  {!isEditMode &&
                    showDropdown &&
                    searchQuery &&
                    filteredWallets.length === 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-2xl shadow-lg p-4">
                        <p className="text-sm text-gray-500 text-center">
                          No swap strings found
                        </p>
                      </div>
                    )}

                  {/* Hidden select for form validation */}
                  <select
                    name="swapString"
                    value={formData.swapString}
                    onChange={handleInputChange}
                    className="hidden"
                    required
                  >
                    <option value="">Select</option>
                    {walleteInfo.map((wallet, index) => (
                      <option key={wallet._id || index} value={wallet.walletId}>
                        {wallet.walletId}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Buy Amount */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Buy Amount *
                </label>
                <input
                  type="number"
                  name="buyAmount"
                  value={formData.buyAmount}
                  onChange={handleInputChange}
                  placeholder="Enter buy amount"
                  step="0.01"
                  min="0"
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base"
                  required
                  disabled={loading}
                />
              </div>

              {/* Sell Amount */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Sell Amount *
                </label>
                <input
                  type="number"
                  name="sellAmount"
                  value={formData.sellAmount}
                  onChange={handleInputChange}
                  placeholder="Enter sell amount"
                  step="0.01"
                  min="0"
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base"
                  required
                  disabled={loading}
                />
              </div>

              {/* Bot Status - Only show when editing */}
              {isEditMode && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Bot Status *
                  </label>
                  <div className="relative">
                    <select
                      name="botStatus"
                      value={formData.botStatus}
                      onChange={handleInputChange}
                      className="w-full px-4 py-3 pr-10 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base bg-white appearance-none cursor-pointer"
                      required
                      disabled={loading}
                    >
                      <option value="" disabled>
                        Select Bot Status
                      </option>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                    <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                      <FaChevronDown className="h-4 w-4 text-gray-400" />
                    </div>
                  </div>
                </div>
              )}

              {/* Wallet Address */}
              {/* <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Wallet Address
                </label>
                <input
                  type="text"
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  placeholder="Wallet address"
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base bg-gray-50"
                  disabled={loading}
                  readOnly
                />
              </div> */}

              {/* MWallet Address */}
              {/* <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                MWallet Address
              </label>
              <input
                type="text"
                name="MWalletAddress"
                value={formData.MWalletAddress}
                onChange={handleInputChange}
                placeholder="Main wallet address"
                className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base bg-gray-50"
                disabled={loading}
                readOnly
              />
            </div> */}

              {/* Pair Address */}
              {/* <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Pair Address
              </label>
              <input
                type="text"
                name="pairAddress"
                value={formData.pairAddress}
                onChange={handleInputChange}
                placeholder="Pair address"
                className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base bg-gray-50"
                disabled={loading}
                readOnly
              />
            </div> */}

              {/* Token Address */}
              {/* <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Token Address
              </label>
              <input
                type="text"
                name="tokenAddress"
                value={formData.tokenAddress}
                onChange={handleInputChange}
                placeholder="Token address"
                className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base bg-gray-50"
                disabled={loading}
                readOnly
              />
            </div> */}

              {/* Pool Type */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pool Type
                </label>
                <input
                  type="text"
                  name="poolType"
                  value={formData.poolType}
                  onChange={handleInputChange}
                  placeholder="Pool type"
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base bg-gray-50"
                  disabled={loading}
                  readOnly
                />
              </div>

              {/* Chain Type */}
              {/* <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Chain Type *
                </label>
                <select
                  name="chainType"
                  value={formData.chainType}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl
               focus:ring-2 focus:ring-green-500/20 focus:border-green-500
               transition-all duration-200 text-sm lg:text-base bg-white"
                  required
                >
                  <option value="" disabled>
                    Select chain
                  </option>
                  <option value="sol">SOL</option>
                  <option value="eth">ETH</option>
                  <option value="bsc">BSC</option>
                </select>
              </div> */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Chain Type *
                </label>

                {/* Selected Value Box */}
                <div
                  onClick={() => setShowChainDropdown(!showChainDropdown)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl bg-white flex items-center justify-between cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    {formData.chainType && (
                      <img
                        src={
                          networks.find(
                            (net) => net.name === formData.chainType
                          )?.logo
                        }
                        alt=""
                        className="w-5 h-5"
                      />
                    )}
                    <span className="text-gray-700 text-sm lg:text-base">
                      {formData.chainType || "Select chain"}
                    </span>
                  </div>

                  <FaChevronDown
                    className={`h-4 w-4 text-gray-400 transition-transform ${
                      showChainDropdown ? "rotate-180" : ""
                    }`}
                  />
                </div>

                {/* Dropdown Menu */}
                {showChainDropdown && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-2xl shadow-lg max-h-60 overflow-y-auto">
                    {/* Search Input */}
                    <div className="sticky top-0 bg-white border-b border-gray-200 p-2">
                      <div className="relative">
                        <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-3 w-3" />
                        <input
                          type="text"
                          placeholder="Search network..."
                          value={chainSearchQuery}
                          onChange={(e) => setChainSearchQuery(e.target.value)}
                          className="w-full pl-9 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors text-sm"
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                    </div>
                    {filteredChainNetworks.length > 0 ? (
                      filteredChainNetworks.map((net) => (
                        <div
                          key={net._id}
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              chainType: net.name,
                            }));
                            setShowChainDropdown(false);
                            setChainSearchQuery("");
                          }}
                          className="px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-gray-100 transition-colors"
                        >
                          <img
                            src={net.logo}
                            alt={net.name}
                            className="w-5 h-5"
                          />
                          <span className="text-sm lg:text-base text-gray-800">
                            {net.name.toUpperCase()}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="px-4 py-6 text-center text-gray-500 text-sm">
                        No networks found
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Trade Mode */}
              <div className="relative">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Trade Mode *
                </label>

                {/* Selected Value Box */}
                <div
                  onClick={() =>
                    setShowTradeModeDropdown(!showTradeModeDropdown)
                  }
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl bg-white flex items-center justify-between cursor-pointer"
                >
                  <span className="text-gray-700 text-sm lg:text-base">
                    {formData.tradeMode || "Select trade mode"}
                  </span>

                  <FaChevronDown
                    className={`h-4 w-4 text-gray-400 transition-transform ${
                      showTradeModeDropdown ? "rotate-180" : ""
                    }`}
                  />
                </div>

                {/* Dropdown Menu */}
                {showTradeModeDropdown && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-2xl shadow-lg max-h-60 overflow-y-auto">
                    {tradeModes.map((mode, index) => (
                      <div
                        key={index}
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            tradeMode: mode.toLowerCase(),
                          }));
                          setShowTradeModeDropdown(false);
                        }}
                        className="px-4 py-3 cursor-pointer hover:bg-gray-100 transition-colors"
                      >
                        <span className="text-sm lg:text-base text-gray-800">
                          {mode}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Wallet Count */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Wallet Count
                </label>
                <input
                  type="text"
                  value={formData.walletCount}
                  readOnly
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl bg-gray-50 text-gray-600 cursor-not-allowed text-sm lg:text-base"
                  placeholder="Select a wallet to see count"
                />
              </div>

              {/* Swap Count */}
              {/* <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Swap Count *
                </label>
                <input
                  type="number"
                  name="swapCount"
                  value={formData.swapCount || ""}
                  onChange={handleInputChange}
                  placeholder="Enter swap count"
                  step="1"
                  min="1"
                  className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm lg:text-base"
                  required
                  disabled={loading}
                />
              </div> */}

              {/* Buy and Sell Counts Slider */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-4">
                  Choose no.of wallets *
                </label>

                {/* Slider Container - White Background */}
                <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-4 shadow-sm w-full">
                  {/* Single Slider for Buy/Sell Distribution */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      {/* <div className="flex items-center gap-4">
                                                    <span className="text-sm font-medium text-gray-700">
                                                      Buy Count:
                                                    </span>
                                                    <span className="text-xl font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-lg min-w-[1rem] text-center">
                                                      {formData.buyCount || "0"}
                                                    </span>
                                                  </div>
                                                  <div className="flex items-center gap-4">
                                                    <span className="text-sm font-medium text-gray-700">
                                                      Sell Count:
                                                    </span>
                                                    <span className="text-xl font-bold text-green-600 bg-green-50 px-3 py-1 rounded-lg min-w-[1rem] text-center">
                                                      {formData.sellCount || "0"}
                                                    </span>
                                                  </div> */}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleCountChange(false)}
                        className="w-10 h-10 flex items-center justify-center bg-gray-700 text-white rounded-full hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={parseInt(formData.buyCount) <= 0}
                      >
                        <FaMinus className="w-4 h-4" />
                      </button>

                      {/* Visual Range Slider */}
                      <div className="flex-1 relative flex items-center gap-3">
                        {/* Left Label - 0 */}
                        <span className="text-sm font-medium text-gray-600 w-6 text-center">
                          0
                        </span>

                        <div className="flex-1 relative">
                          <div
                            ref={buysSliderRef}
                            className="relative h-1.5 bg-gray-300 rounded-full cursor-pointer"
                            onClick={handleSliderDrag}
                            onMouseDown={(e) => {
                              setIsDraggingBuys(true);
                              handleSliderDrag(e);
                            }}
                          >
                            <div
                              className="absolute h-full bg-gray-700 rounded-full pointer-events-none"
                              style={{
                                width: `${
                                  (parseInt(formData.buyCount) / 10) * 100
                                }%`,
                              }}
                            />
                            {/* Slider Handle - Exact match to image */}
                            <div
                              className="absolute top-1/2 -translate-y-1/2 w-6 h-7 bg-gray-400 rounded-md shadow-lg cursor-grab active:cursor-grabbing flex items-center justify-center"
                              style={{
                                left: `calc(${
                                  (parseInt(formData.buyCount) / 10) * 100
                                }% - 12px)`,
                              }}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setIsDraggingBuys(true);
                                handleSliderDrag(e);
                              }}
                            >
                              {/* Vertical grooves - darker lines */}
                              <div className="flex gap-0.5">
                                <div className="w-0.5 h-3 bg-gray-600"></div>
                                <div className="w-0.5 h-3 bg-gray-600"></div>
                              </div>
                            </div>

                            {/* Current Value Display - Shows when dragging */}
                            {isDraggingBuys && (
                              <div
                                className="absolute -top-8 bg-gray-800 text-white text-xs px-2 py-1 rounded shadow-lg"
                                style={{
                                  left: `calc(${
                                    (parseInt(formData.buyCount) / 10) * 100
                                  }% - 12px)`,
                                }}
                              >
                                {formData.buyCount}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right Label - 10 */}
                        <span className="text-sm font-medium text-gray-600 w-6 text-center">
                          10
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCountChange(true)}
                        className="w-10 h-10 flex items-center justify-center bg-gray-700 text-white rounded-full hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={parseInt(formData.buyCount) >= 10}
                      >
                        <FaPlus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Buy and Sell Counts Slider */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-4">
                  Set Buy & Sell Counts (Total: 10) *
                </label>

                {/* Slider Container - White Background */}
                <div className="bg-white border border-gray-200 rounded-2xl p-4 mb-4 shadow-sm w-full">
                  {/* Single Slider for Buy/Sell Distribution */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-medium text-gray-700">
                          Buy Count:
                        </span>
                        <span className="text-xl font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-lg min-w-[1rem] text-center">
                          {formData.buyCount || "0"}
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-sm font-medium text-gray-700">
                          Sell Count:
                        </span>
                        <span className="text-xl font-bold text-green-600 bg-green-50 px-3 py-1 rounded-lg min-w-[1rem] text-center">
                          {formData.sellCount || "0"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleCountChange(false)}
                        className="w-10 h-10 flex items-center justify-center bg-gray-700 text-white rounded-full hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={parseInt(formData.buyCount) <= 0}
                      >
                        <FaMinus className="w-4 h-4" />
                      </button>

                      {/* Visual Range Slider */}
                      <div className="flex-1 relative flex items-center gap-3">
                        {/* Left Label - 0 */}
                        <span className="text-sm font-medium text-gray-600 w-6 text-center">
                          0
                        </span>

                        <div className="flex-1 relative">
                          <div
                            ref={buysSliderRef}
                            className="relative h-1.5 bg-gray-300 rounded-full cursor-pointer"
                            onClick={handleSliderDrag}
                            onMouseDown={(e) => {
                              setIsDraggingBuys(true);
                              handleSliderDrag(e);
                            }}
                          >
                            <div
                              className="absolute h-full bg-gray-700 rounded-full pointer-events-none"
                              style={{
                                width: `${
                                  (parseInt(formData.buyCount) / 10) * 100
                                }%`,
                              }}
                            />
                            {/* Slider Handle - Exact match to image */}
                            <div
                              className="absolute top-1/2 -translate-y-1/2 w-6 h-7 bg-gray-400 rounded-md shadow-lg cursor-grab active:cursor-grabbing flex items-center justify-center"
                              style={{
                                left: `calc(${
                                  (parseInt(formData.buyCount) / 10) * 100
                                }% - 12px)`,
                              }}
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setIsDraggingBuys(true);
                                handleSliderDrag(e);
                              }}
                            >
                              {/* Vertical grooves - darker lines */}
                              <div className="flex gap-0.5">
                                <div className="w-0.5 h-3 bg-gray-600"></div>
                                <div className="w-0.5 h-3 bg-gray-600"></div>
                              </div>
                            </div>

                            {/* Current Value Display - Shows when dragging */}
                            {isDraggingBuys && (
                              <div
                                className="absolute -top-8 bg-gray-800 text-white text-xs px-2 py-1 rounded shadow-lg"
                                style={{
                                  left: `calc(${
                                    (parseInt(formData.buyCount) / 10) * 100
                                  }% - 12px)`,
                                }}
                              >
                                {formData.buyCount}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Right Label - 10 */}
                        <span className="text-sm font-medium text-gray-600 w-6 text-center">
                          10
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCountChange(true)}
                        className="w-10 h-10 flex items-center justify-center bg-gray-700 text-white rounded-full hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        disabled={parseInt(formData.buyCount) >= 10}
                      >
                        <FaPlus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-gradient-to-r from-green-500 to-green-600 text-white py-3 px-6 rounded-2xl hover:from-green-600 hover:to-green-700 transition-all duration-200 font-semibold text-sm lg:text-base disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
              >
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></span>
                    {isEditMode ? "Updating Bot..." : "Creating Bot..."}
                  </span>
                ) : isEditMode ? (
                  "Update Bot"
                ) : (
                  "Create Bot"
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isEditMode) {
                    handleCancelEdit();
                  } else {
                    setFormData({
                      swapString: "",
                      buyAmount: "",
                      sellAmount: "",
                      botStatus: "",
                      address: "",
                      swapType: "bundle",
                      MWalletAddress: "",
                      pairAddress: "",
                      tokenAddress: "",
                      poolType: "",
                      buyCount: "0",
                      sellCount: "0",
                      chainType: "",
                      tradeMode: "",
                      walletCount: "",
                      swapCount: "",
                    });
                    setError(null);
                    setSuccess(false);
                    setSelectedWalletInfo(null);
                    setSearchQuery("");
                    setShowDropdown(false);
                  }
                }}
                disabled={loading}
                className="px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-2xl hover:bg-gray-50 transition-all duration-200 font-semibold text-sm lg:text-base disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reset
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Swap Bots Table Section */}
      <div className="mt-8">
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {/* Total Bundle Bots */}
          <div className="bg-white rounded-3xl shadow-xl border border-white/60 p-6">
            <h3 className="text-sm font-medium text-gray-600 mb-2">
              Total Bundle Bots
            </h3>
            <p className="text-4xl font-bold text-green-600">
              {filteredBots.length}
            </p>
          </div>

          {/* Active Bots */}
          <div className="bg-white rounded-3xl shadow-xl border border-white/60 p-6">
            <h3 className="text-sm font-medium text-gray-600 mb-2">
              Active Bots
            </h3>
            <p className="text-4xl font-bold text-purple-600">
              {filteredBots.filter((bot) => bot.botStatus === "active").length}
            </p>
          </div>

          {/* Inactive Bots */}
          <div className="bg-white rounded-3xl shadow-xl border border-white/60 p-6">
            <h3 className="text-sm font-medium text-gray-600 mb-2">
              Inactive Bots
            </h3>
            <p className="text-4xl font-bold text-blue-600">
              {
                filteredBots.filter((bot) => bot.botStatus === "inactive")
                  .length
              }
            </p>
          </div>
        </div>

        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h2 className="text-xl lg:text-2xl font-bold text-gray-800">
            All Bundle Bots
          </h2>
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Add Bot Button */}
            {!showForm && (
              <button
                onClick={() => {
                  setShowForm(true);
                  setIsEditMode(false);
                  setEditingBotId(null);
                  // Reset form data
                  setFormData({
                    swapString: "",
                    buyAmount: "",
                    sellAmount: "",
                    botStatus: "",
                    address: "",
                    swapType: "bundle",
                    MWalletAddress: "",
                    pairAddress: "",
                    tokenAddress: "",
                    poolType: "",
                    buyCount: "0",
                    sellCount: "0",
                    chainType: "",
                    tradeMode: "",
                    walletCount: "",
                    swapCount: "",
                  });
                  setSelectedWalletInfo(null);
                  setSearchQuery("");
                  setShowDropdown(false);
                }}
                className="px-6 py-3 bg-gradient-to-r from-green-500 to-green-600 text-white rounded-2xl hover:from-green-600 hover:to-green-700 transition-all duration-200 flex items-center justify-center gap-2 shadow-lg hover:shadow-xl font-semibold text-sm"
              >
                <FaPlus className="h-4 w-4" />
                <span>Add Bot</span>
              </button>
            )}
            {/* Search Input */}
            <div className="relative max-w-xs">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <FaSearch className="h-4 w-4 text-gray-400" />
              </div>
              <input
                type="text"
                placeholder="Search bots..."
                value={botSearchTerm}
                onChange={(e) => setBotSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2.5 w-full bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Bots Table */}
        <div className="bg-white rounded-3xl shadow-xl border border-white/60 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1500px]">
              <thead className="bg-gradient-to-r from-green-50 to-green-100/50 border-b border-green-100">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Wallet String
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Buy Amount
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Sell Amount
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Buy Count
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Sell Count
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Slippage
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Threshold Price
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Swap Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Pool Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200/60">
                {currentBots.map((bot) => (
                  <tr
                    key={bot._id}
                    className="hover:bg-gray-50/80 transition-colors duration-150"
                  >
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-gray-900">
                        {bot.swapString || "N/A"}
                      </div>
                      <div className="text-xs text-gray-500 truncate max-w-xs">
                        {bot.address}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.buyAmount || "0"}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.sellAmount || "0"}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.buyCount || "0"}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.sellCount || "0"}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.slippage}%
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.thresholdPrice || "N/A"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getSwapTypeColor(
                          bot.swapType
                        )}`}
                      >
                        {bot.swapType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {bot.pooltype}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                          bot.botStatus
                        )}`}
                      >
                        {bot.botStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => handleEditBot(bot)}
                          className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all duration-200"
                          title="Edit Bot"
                        >
                          <FaEdit className="h-3.5 w-3.5" />
                        </button>
                        <button
                          className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all duration-200"
                          title="Delete Bot"
                        >
                          <FaTrash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredBots.length === 0 && (
            <div className="text-center py-12">
              <div className="text-gray-400 text-4xl mb-4">🤖</div>
              <h3 className="text-lg font-semibold text-gray-600 mb-2">
                No bots found
              </h3>
              <p className="text-gray-500 text-sm">
                {botSearchTerm
                  ? "Try adjusting your search terms"
                  : "Create your first bot using the form above"}
              </p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {filteredBots.length > 0 && totalPages > 1 && (
          <div className="flex justify-center items-center gap-2 mt-6">
            {/* Previous Button */}
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 ${
                currentPage === 1
                  ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                  : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50 hover:border-gray-400"
              }`}
            >
              <FaChevronLeft className="w-3 h-3" />
            </button>

            {/* Page Numbers */}
            {getPageNumbers().map((pageNumber, index) => (
              <React.Fragment key={index}>
                {pageNumber === "..." ? (
                  <span className="w-10 h-10 flex items-center justify-center text-gray-500">
                    ...
                  </span>
                ) : (
                  <button
                    onClick={() => handlePageChange(pageNumber)}
                    className={`w-10 h-10 flex items-center justify-center rounded-xl border font-medium text-sm transition-all duration-200 ${
                      currentPage === pageNumber
                        ? "bg-green-500 text-white border-green-500 shadow-md"
                        : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50 hover:border-gray-400"
                    }`}
                  >
                    {pageNumber}
                  </button>
                )}
              </React.Fragment>
            ))}

            {/* Next Button */}
            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className={`w-10 h-10 flex items-center justify-center rounded-xl border transition-all duration-200 ${
                currentPage === totalPages
                  ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                  : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50 hover:border-gray-400"
              }`}
            >
              <FaChevronRight className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MultipleBundleBot;
