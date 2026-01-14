// src/pages/user/Pairs.jsx
import { useEffect, useState } from "react";
import {
  FaPlus,
  FaSearch,
  FaTimes,
  FaCopy,
  FaCheckCircle,
  FaSpinner,
  FaChevronLeft,
  FaChevronRight,
} from "react-icons/fa";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";
import TokenDropdown from "./TokenDropdown";

const AddPairModal = ({
  isOpen,
  onClose,
  onAddPair,
  tokens,
  isTokensLoading,
}) => {
  const [isLoading, setIsLoading] = useState(false);

  const [formData, setFormData] = useState({
    tokenAddress: "",
    pairAddress: "",
    tokenId: "",
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleTokenSelect = (e) => {
    const selected = JSON.parse(e.target.value);
    setFormData((prev) => ({
      ...prev,
      tokenAddress: selected.tokenAddress,
      tokenId: selected.tokenId,
    }));
  };

  const handleAddLiquidityPool = async (e) => {
    e.preventDefault();

    if (!formData.tokenId || !formData.pairAddress) {
      toast.error("Please fill all required fields");
      return;
    }

    try {
      setIsLoading(true);
      const poolData = {
        tokenAddress: formData.tokenAddress,
        tokenId: formData.tokenId,
        pairAddress: formData.pairAddress,
      };

      const response = await subAdminAPI.addLiquidityPool(poolData);

      // console.log("Response:", response);

      if (response?.status === 201) {
        toast.success(response.data.message);
        onAddPair();
        onClose();
        // Reset form
        setFormData({
          tokenAddress: "",
          pairAddress: "",
          tokenId: "",
        });
      }
    } catch (error) {
      console.error("Error adding liquidity pool:", error);
      toast.error(error.response?.data?.message || "Failed to add pair");
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      tokenAddress: "",
      pairAddress: "",
      tokenId: "",
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md transform animate-scaleIn">
        {/* Modal Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
            Add New Pair
          </h2>
          <button
            onClick={resetForm}
            className="p-2 hover:bg-gray-100 rounded-xl transition-all duration-200 hover:scale-110"
          >
            <FaTimes className="text-gray-500 hover:text-gray-700 text-lg" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleAddLiquidityPool} className="p-6 space-y-6">
          {/* Token Selection */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-700">
              Select Token *
            </label>
            <div className="relative">
              <select
                value={
                  formData.tokenAddress
                    ? JSON.stringify({
                        tokenAddress: formData.tokenAddress,
                        tokenId: formData.tokenId,
                      })
                    : ""
                }
                onChange={handleTokenSelect}
                className="w-full px-4 py-4 bg-white border-2 border-gray-200 rounded-2xl focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-base font-medium shadow-sm focus:shadow-lg"
                disabled={isTokensLoading}
                required
              >
                <option value="">Choose Token</option>
                {tokens.map((token) => (
                  <option
                    key={token._id}
                    value={JSON.stringify({
                      tokenAddress: token.tokenAddress,
                      tokenId: token._id,
                    })}
                  >
                    {token.tokenNumber} - {token.tokenSymbol}
                  </option>
                ))}
              </select>
              {isTokensLoading && (
                <FaSpinner className="absolute right-4 top-1/2 transform -translate-y-1/2 text-blue-500 animate-spin" />
              )}
            </div>
          </div>

          {/* Pair Address */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-700">
              Pair Address *
            </label>
            <input
              type="text"
              name="pairAddress"
              value={formData.pairAddress}
              onChange={handleInputChange}
              className="w-full px-4 py-4 bg-white border-2 border-gray-200 rounded-2xl focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-base font-medium shadow-sm focus:shadow-lg"
              placeholder="Enter pair address"
              required
            />
          </div>

          {/* Fee Rate input removed */}

          {/* Modal Footer */}
          <div className="flex gap-4 pt-4">
            <button
              type="button"
              onClick={resetForm}
              className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold py-4 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95"
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-4 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <FaSpinner className="animate-spin" />
                  Adding...
                </>
              ) : (
                "Add Pair"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Pairs = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedAddress, setCopiedAddress] = useState(null);
  const [pairsData, setPairsData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedTokenId, setSelectedTokenId] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [limit] = useState(10);

  const fetchGetsLiquidityPools = async (tokenId = "", page = 1) => {
    try {
      setIsLoading(true);
      const params = { page, limit };
      if (tokenId) params.tokenId = tokenId;
      const response = await subAdminAPI.getLiquidityPools(params);

      // console.log("Response:", response.data.data);

      if (response?.status === 200) {
        setPairsData(response.data.data || []);
        setCurrentPage(page);
        setTotalPages(response.data.totalPages || 1);
        setTotalRecords(response.data.totalRecords || 0);
      }
    } catch (error) {
      console.error("Error fetching liquidity pools:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddPair = () => {
    fetchGetsLiquidityPools(selectedTokenId, currentPage); // Refresh the list after adding
  };

  const truncateAddress = (address) => {
    if (!address) return "N/A";
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (address, pairId) => {
    navigator.clipboard.writeText(address);
    setCopiedAddress(pairId);
    setTimeout(() => setCopiedAddress(null), 2000);
    toast.success("Address copied");
  };

  useEffect(() => {
    fetchGetsLiquidityPools("", 1);
  }, []);

  // When selectedTokenId changes, fetch pools for that token
  useEffect(() => {
    setCurrentPage(1);
    if (selectedTokenId) {
      fetchGetsLiquidityPools(selectedTokenId, 1);
    } else {
      fetchGetsLiquidityPools("", 1);
    }
  }, [selectedTokenId]);

  // Handle page change
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      fetchGetsLiquidityPools(selectedTokenId, newPage);
      window.scrollTo({ top: 0, behavior: "smooth" });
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

  // Filter pairs based on search query
  const filteredPairs = pairsData.filter(
    (pair) =>
      pair.pairName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pair.tokenAddress?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pair.pairAddress?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const [tokens, setTokens] = useState([]);
  const [isTokensLoading, setIsTokensLoading] = useState(false);

  // Fetch tokens for dropdown and modal
  const fetchTokens = async () => {
    try {
      setIsTokensLoading(true);
      const response = await subAdminAPI.getTokens();
      if (response?.status === 200) {
        setTokens(response.data.data || []);
      }
    } catch (error) {
      console.error("Error fetching tokens:", error);
      toast.error("Failed to load tokens");
    } finally {
      setIsTokensLoading(false);
    }
  };

  useEffect(() => {
    fetchGetsLiquidityPools();
    fetchTokens();
  }, []);

  return (
    <div className="py-10 px-4">
      <div className="max-w-8xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-6">
          <div className="text-center lg:text-left">
            <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent mb-3">
              Trading Pairs
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full lg:w-auto">
            {/* Token Dropdown (replaces search) */}
            <TokenDropdown
              tokens={tokens}
              isTokensLoading={isTokensLoading}
              onSelect={(selectedId) => {
                setSelectedTokenId(selectedId);
              }}
              selectedTokenId={selectedTokenId}
            />

            {/* Add Pair Button */}
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-4 px-8 rounded-2xl transition-all duration-300 flex items-center justify-center gap-3 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <FaPlus className="text-sm" />
              Add Pair
            </button>
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="flex justify-center items-center py-20">
            <div className="text-center">
              <FaSpinner className="text-4xl text-blue-500 animate-spin mx-auto mb-4" />
              <p className="text-gray-600 text-lg">Loading pairs...</p>
            </div>
          </div>
        )}

        {/* Pairs Grid */}
        {!isLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6">
            {pairsData.map((pair) => (
              <div
                key={pair._id}
                className="bg-white rounded-3xl shadow-lg p-6 flex flex-col border border-gray-100 hover:shadow-2xl transition-all duration-300 hover:border-blue-200 group relative overflow-hidden animate-fadeIn"
              >
                {/* Gradient Background Effect */}
                <div className="absolute inset-0 bg-gradient-to-br from-blue-50/50 to-cyan-50/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                {/* Header with Pair Info */}
                <div className="flex items-center gap-4 mb-6 relative z-10">
                  <div className="flex items-center">
                    <div className="relative w-14 h-12 flex items-center">
                      <img
                        src={pair.mintAlogoURI}
                        alt={pair.mintASymbol}
                        className="w-10 h-10 rounded-full border-2 border-white shadow-lg absolute left-0 z-0 bg-white object-cover"
                        style={{ zIndex: 1 }}
                      />
                      <img
                        src={pair.mintBlogoURI}
                        alt={pair.mintBSymbol}
                        className="w-10 h-10 rounded-full border-2 border-white shadow-lg absolute left-5 z-10 bg-white object-cover"
                        style={{ zIndex: 2 }}
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-gray-900 truncate">
                      {pair.mintASymbol} - {pair.mintBSymbol}
                    </h3>
                  </div>
                </div>

                {/* Pool Details */}
                <div className="space-y-4 mb-6 relative z-10">
                  <div className="bg-gradient-to-r from-blue-500/10 to-cyan-500/10 rounded-2xl p-4 text-center">
                    <div className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
                      {pair.MWalletNumber}-{pair.tokenNumber}-{pair.poolNumber}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="text-center">
                      <div className="text-sm text-gray-500">Pool Type</div>
                      <div className="font-semibold text-gray-900">
                        {pair.pooltype[0]}
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-sm text-gray-500">Fee Tier</div>
                      <div className="font-semibold text-gray-900">
                        {pair.feeRate !== undefined && pair.feeRate !== null
                          ? `${pair.feeRate * 100}%`
                          : "N/A"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Address Information */}
                <div className="space-y-3 relative z-10">
                  {/* Mint A */}
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 font-medium">Mint A:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-gray-700 text-xs bg-gray-100 px-2 py-1 rounded-lg">
                        {truncateAddress(pair.mintAAddress)}
                      </span>
                      <button
                        onClick={() =>
                          copyToClipboard(
                            pair.mintAAddress,
                            `mintA-${pair._id}`
                          )
                        }
                        className="p-1 text-gray-400 hover:text-blue-600 transition-colors duration-200 hover:scale-110"
                      >
                        {copiedAddress === `mintA-${pair._id}` ? (
                          <FaCheckCircle className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <FaCopy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  {/* Mint B */}
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 font-medium">Mint B:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-gray-700 text-xs bg-gray-100 px-2 py-1 rounded-lg">
                        {truncateAddress(pair.mintBAddress)}
                      </span>
                      <button
                        onClick={() =>
                          copyToClipboard(
                            pair.mintBAddress,
                            `mintB-${pair._id}`
                          )
                        }
                        className="p-1 text-gray-400 hover:text-blue-600 transition-colors duration-200 hover:scale-110"
                      >
                        {copiedAddress === `mintB-${pair._id}` ? (
                          <FaCheckCircle className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <FaCopy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  {/* Pair */}
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-500 font-medium">Pair:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-gray-700 text-xs bg-gray-100 px-2 py-1 rounded-lg">
                        {truncateAddress(pair.pairAddress)}
                      </span>
                      <button
                        onClick={() =>
                          copyToClipboard(pair.pairAddress, `pair-${pair._id}`)
                        }
                        className="p-1 text-gray-400 hover:text-blue-600 transition-colors duration-200 hover:scale-110"
                      >
                        {copiedAddress === `pair-${pair._id}` ? (
                          <FaCheckCircle className="h-3.5 w-3.5 text-green-500" />
                        ) : (
                          <FaCopy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty State */}
        {!isLoading && filteredPairs.length === 0 && (
          <div className="text-center py-16 animate-fadeIn">
            <div className="w-24 h-24 bg-gradient-to-r from-blue-100 to-cyan-100 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <FaSearch className="text-3xl text-blue-500" />
            </div>
            <h3 className="text-xl font-semibold text-gray-700 mb-2">
              {pairsData.length === 0 ? "No pairs found" : "No matching pairs"}
            </h3>
            <p className="text-gray-500 mb-6">
              {pairsData.length === 0
                ? "Get started by adding your first trading pair"
                : "Try adjusting your search terms"}
            </p>
            {pairsData.length === 0 && (
              <button
                onClick={() => setIsModalOpen(true)}
                className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 inline-flex items-center gap-2"
              >
                <FaPlus />
                Add Your First Pair
              </button>
            )}
          </div>
        )}

        {/* Pagination */}
        {pairsData.length > 0 && renderPagination()}
      </div>

      {/* Add Pair Modal */}
      <AddPairModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddPair={handleAddPair}
        tokens={tokens}
        isTokensLoading={isTokensLoading}
      />

      {/* Add custom animations to your global CSS */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from { transform: scale(0.9); opacity: 0; }
          to { transform: scale(1); opacity: 1; }
        }
        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }
        .animate-scaleIn {
          animation: scaleIn 0.2s ease-out;
        }
      `}</style>
    </div>
  );
};

export default Pairs;
