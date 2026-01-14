import { useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  FaSpinner,
  FaExclamationTriangle,
  FaChevronLeft,
  FaChevronRight,
  FaLink,
  FaCopy,
} from "react-icons/fa";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";

const formatNumber = (value) => {
  if (value === undefined || value === null || value === "" || value === 0) return "-"
  const str = String(value)
  const numStr = str.replace(/[$,]/g, "")
  const num = parseFloat(numStr)
  
  if (isNaN(num)) return value
  
  const prefix = str.includes("$") ? "$" : ""
  
  if (num >= 1e9) {
    return `${prefix}${(num / 1e9).toFixed(2)}B`
  } else if (num >= 1e6) {
    return `${prefix}${(num / 1e6).toFixed(2)}M`
  } else if (num >= 1e3) {
    return `${prefix}${(num / 1e3).toFixed(2)}K`
  }
  
  return `${prefix}${num.toFixed(2)}`
}

const DepositHistory = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const walletAddress = location.state?.walletAddress;
  const walletId = location.state?.walletId;

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [limit] = useState(10);

  const fetchDepositHistory = useCallback(async () => {
    setLoading(true);
    try {
      const response = await subAdminAPI.getDepositHistory({
        page: currentPage,
        limit,
        walletAddress,
      });
      if (response && response.status === 200) {
        setHistory(response.data.data || []);
        setTotalPages(Math.ceil((response.data.pagination?.totalItems || 0) / limit));
      }
    } catch (error) {
      console.error("Error fetching deposit history:", error);
      toast.error("Failed to fetch deposit history");
    } finally {
      setLoading(false);
    }
  }, [currentPage, limit, walletAddress]);

  useEffect(() => {
    fetchDepositHistory();
  }, [fetchDepositHistory]);

  const truncateAddress = (address) => {
    if (!address || address.length <= 12) return address;
    return `${address.substring(0, 6)}...${address.substring(
      address.length - 6
    )}`;
  };

  const formatDate = (dateString) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied!`);
  };

  return (
    <div className="py-2 sm:py-4 md:py-8 lg:py-10">
      <div className="max-w-full">
        {/* Header */}
        <div className="px-1 sm:px-2 md:px-6 lg:px-10 mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent mb-2">
              Deposit History
            </h1>
            <p className="text-slate-600 text-sm md:text-base">
              {walletAddress ? (
                <>
                  WalletAddress: <span className="font-mono text-indigo-600 font-bold">{walletAddress}</span>
                </>
              ) : (
                "View all your liquidity deposit transactions"
              )}
            </p>
          </div>
          <button
            onClick={() => navigate("/raydium", { state: { walletId } })}
            className="flex items-center gap-2 text-blue-600 hover:text-blue-700 font-semibold transition-colors whitespace-nowrap"
          >
            <FaChevronLeft className="h-5 w-5" />
            Back to Raydium
          </button>
        </div>

        {/* Table Card */}
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-blue-200/60 overflow-hidden mx-1 sm:mx-2 md:mx-6 lg:mx-10">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <FaSpinner className="h-8 w-8 text-blue-600 animate-spin mr-3" />
              <span className="text-slate-600 font-medium">
                Loading deposit history...
              </span>
            </div>
          ) : history.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="p-4 bg-slate-100 rounded-full mb-4">
                <FaExclamationTriangle className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-600 mb-2">
                No deposit history found
              </h3>
              <p className="text-slate-500 text-sm">
                Your deposit transactions will appear here
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto w-full">
                <table className="w-full min-w-[2500px]">
                  <thead>
                    <tr className="bg-gradient-to-r from-blue-50 to-purple-50/80 border-b border-blue-200/60">
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        S.No
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Pool ID
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Wallet Address
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Mint A
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Mint B
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Current Price
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Min Price
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Max Price
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Lower Tick
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Upper Tick
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Base Mint
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Base Amount
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Quote Amount
                      </th>
                      
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Slippage
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Price Range %
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Created Date
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Updated Date
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Transaction
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {history.map((item, index) => (
                      <tr
                        key={item._id}
                        className="hover:bg-blue-50/50 transition-all duration-200"
                      >
                        {/* S.No */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-medium text-slate-700">
                            {(currentPage - 1) * limit + index + 1}
                          </div>
                        </td>

                        {/* Pool ID */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-600">
                              {truncateAddress(item.poolId)}
                            </span>
                            <button
                              onClick={() => copyToClipboard(item.poolId, "Pool ID")}
                              className="text-blue-600 hover:text-blue-800 transition-colors"
                            >
                              <FaCopy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* Wallet Address */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-600">
                              {truncateAddress(item.walletAddress)}
                            </span>
                            <button
                              onClick={() => copyToClipboard(item.walletAddress, "Wallet Address")}
                              className="text-blue-600 hover:text-blue-800 transition-colors"
                            >
                              <FaCopy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* Mint A */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-600">
                              {truncateAddress(item.mintA)}
                            </span>
                            <button
                              onClick={() => copyToClipboard(item.mintA, "Mint A")}
                              className="text-blue-600 hover:text-blue-800 transition-colors"
                            >
                              <FaCopy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* Mint B */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-600">
                              {truncateAddress(item.mintB)}
                            </span>
                            <button
                              onClick={() => copyToClipboard(item.mintB, "Mint B")}
                              className="text-blue-600 hover:text-blue-800 transition-colors"
                            >
                              <FaCopy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* Current Price */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-slate-700">
                            {formatNumber(item.currentPrice)}
                          </div>
                        </td>

                        {/* Min Price */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-slate-700">
                            {formatNumber(item.minPrice)}
                          </div>
                        </td>

                        {/* Max Price */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-slate-700">
                            {formatNumber(item.maxPrice)}
                          </div>
                        </td>

                        {/* Lower Tick */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {item.lowerTick || "-"}
                          </div>
                        </td>

                        {/* Upper Tick */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {item.upperTick || "-"}
                          </div>
                        </td>

                        {/* Base Mint */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-slate-700">
                            {item.baseMint || "-"}
                          </div>
                        </td>

                        {/* Base Amount */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-slate-700">
                            {formatNumber(item.baseAmount)}
                          </div>
                        </td>

                        {/* Quote Amount */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-semibold text-slate-700">
                            {formatNumber(item.quoteAmount)}
                          </div>
                        </td>

                       

                        {/* Slippage */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {item.slippage ? `${item.slippage}%` : "-"}
                          </div>
                        </td>

                        {/* Price Range % */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {item.priceRangePercentage ? `${item.priceRangePercentage}%` : "-"}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-4">
                          <span
                            className={`px-3 py-1 text-xs font-bold rounded-full ${
                              item.status === "CONFIRMED"
                                ? "bg-green-100 text-green-700"
                                : item.status === "FAILED"
                                ? "bg-red-100 text-red-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>

                        {/* Created Date */}
                        <td className="px-4 py-4 text-sm text-slate-600">
                          {formatDate(item.createdAt)}
                        </td>

                        {/* Updated Date */}
                        <td className="px-4 py-4 text-sm text-slate-600">
                          {formatDate(item.updatedAt)}
                        </td>

                        {/* Transaction */}
                        <td className="px-4 py-4">
                          {item.txId ? (
                            <a
                              href={`https://solscan.io/tx/${item.txId}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium transition-colors"
                            >
                              View <FaLink className="h-3 w-3" />
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-6 py-4 bg-slate-50 border-t border-blue-200/60 flex items-center justify-between">
                  <div className="text-sm text-slate-500 font-medium">
                    Page {currentPage} of {totalPages}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handlePrevPage}
                      disabled={currentPage === 1}
                      className="p-2 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                      <FaChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      onClick={handleNextPage}
                      disabled={currentPage === totalPages}
                      className="p-2 rounded-lg border border-blue-200 text-blue-600 hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                      <FaChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DepositHistory;
