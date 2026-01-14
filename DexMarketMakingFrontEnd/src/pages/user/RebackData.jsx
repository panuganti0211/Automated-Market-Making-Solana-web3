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

const RebackData = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const walletAddress = location.state?.walletAddress;
  const walletId = location.state?.walletId;

  const [rebacks, setRebacks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [limit] = useState(10);

  const fetchRebacks = useCallback(async () => {
    setLoading(true);
    try {
      const response = await subAdminAPI.getRebacks({
        page: currentPage,
        limit,
        walletAddress,
      });
      if (response && response.status === 200) {
        setRebacks(response.data.data || []);
        setTotalPages(response.data.pagination?.totalPages || 0);
      }
    } catch (error) {
      console.error("Error fetching rebacks:", error);
      toast.error("Failed to fetch rebacks data");
    } finally {
      setLoading(false);
    }
  }, [currentPage, limit, walletAddress]);

  useEffect(() => {
    fetchRebacks();
  }, [fetchRebacks]);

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
    });
  };

  const formatNumberWithSuffix = (value) => {
    if (value === undefined || value === null || value === "" || value === 0) return "-";
    const num = parseFloat(value);
    
    if (isNaN(num)) return "-";
    
    if (num >= 1e9) {
      return (num / 1e9).toFixed(2) + "B";
    } else if (num >= 1e6) {
      return (num / 1e6).toFixed(2) + "M";
    } else if (num >= 1e3) {
      return (num / 1e3).toFixed(2) + "K";
    }
    return num.toFixed(2);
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
              Reback Data
            </h1>
            <p className="text-slate-600 text-sm md:text-base">
              {walletAddress ? (
                <>
                  WalletAddress: <span className="font-mono text-indigo-600 font-bold">{walletAddress}</span>
                </>
              ) : (
                "View all your liquidity position decreases and closures"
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
                Loading reback data...
              </span>
            </div>
          ) : rebacks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="p-4 bg-slate-100 rounded-full mb-4">
                <FaExclamationTriangle className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-600 mb-2">
                No reback data found
              </h3>
              <p className="text-slate-500 text-sm">
                Your reback positions will appear here
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto w-full">
                <table className="w-full min-w-[2000px]">
                  <thead>
                    <tr className="bg-gradient-to-r from-blue-50 to-purple-50/80 border-b border-blue-200/60">
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        S.No
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Pool Name
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Pool ID
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Wallet Address
                      </th>
                      
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token A
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token A Amount
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token A Amount (Human)
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token A USD
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token B
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token B Amount
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token B Amount (Human)
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Token B USD
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Liquidity
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Total USD Value
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Position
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
                        Decrease Tx
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Close Tx
                      </th>
                     
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {rebacks.map((reback, index) => (
                      <tr
                        key={reback._id}
                        className="hover:bg-blue-50/50 transition-all duration-200"
                      >
                        {/* S.No */}
                        <td className="px-4 py-4">
                          <div className="text-sm font-medium text-slate-700">
                            {(currentPage - 1) * limit + index + 1}
                          </div>
                        </td>
                        {/* Pool Name */}
                        <td className="px-4 py-4">
                          <div className="font-bold text-slate-800">
                            {reback.poolName || "-"}
                          </div>
                        </td>

                        {/* Pool ID */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-600">
                              {truncateAddress(reback.poolId)}
                            </span>
                            <button
                              onClick={() => copyToClipboard(reback.poolId, "Pool ID")}
                              className="text-blue-600 hover:text-blue-800 transition-colors"
                              title="Copy Pool ID"
                            >
                              <FaCopy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                        {/* Wallet Address */}
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-slate-600">
                              {truncateAddress(reback.walletAddress)}
                            </span>
                            <button
                              onClick={() => copyToClipboard(reback.walletAddress, "Wallet Address")}
                              className="text-blue-600 hover:text-blue-800 transition-colors"
                              title="Copy Wallet Address"
                            >
                              <FaCopy className="h-3 w-3" />
                            </button>
                          </div>
                        </td>

                       

                        {/* Token A Symbol */}
                        <td className="px-4 py-4">
                          <div className="font-semibold text-slate-800">
                            {reback.tokenASymbol || "-"}
                          </div>
                        </td>

                        {/* Token A Amount */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {formatNumberWithSuffix(reback.tokenAAmount)}
                          </div>
                        </td>

                        {/* Token A Amount (Human) */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {formatNumberWithSuffix(reback.tokenAAmountHuman)}
                          </div>
                        </td>

                        {/* Token A USD Value */}
                        <td className="px-4 py-4">
                          <div
                            className={`font-semibold ${
                              reback.tokenAValueUSD && reback.tokenAValueUSD > 0
                                ? "text-green-600"
                                : "text-slate-600"
                            }`}
                          >
                            ${formatNumberWithSuffix(reback.tokenAValueUSD)}
                          </div>
                        </td>

                        {/* Token B Symbol */}
                        <td className="px-4 py-4">
                          <div className="font-semibold text-slate-800">
                            {reback.tokenBSymbol || "-"}
                          </div>
                        </td>

                        {/* Token B Amount */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {formatNumberWithSuffix(reback.tokenBAmount)}
                          </div>
                        </td>

                        {/* Token B Amount (Human) */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {formatNumberWithSuffix(reback.tokenBAmountHuman)}
                          </div>
                        </td>

                        {/* Token B USD Value */}
                        <td className="px-4 py-4">
                          <div
                            className={`font-semibold ${
                              reback.tokenBValueUSD && reback.tokenBValueUSD > 0
                                ? "text-green-600"
                                : "text-slate-600"
                            }`}
                          >
                            ${formatNumberWithSuffix(reback.tokenBValueUSD)}
                          </div>
                        </td>

                        {/* Liquidity */}
                        <td className="px-4 py-4">
                          <div className="font-semibold text-slate-800">
                            {formatNumberWithSuffix(reback.liquidity)}
                          </div>
                        </td>

                        {/* Total USD Value */}
                        <td className="px-4 py-4">
                          <div
                            className={`font-bold ${
                              reback.totalValueUSD && reback.totalValueUSD > 0
                                ? "text-green-600"
                                : "text-slate-600"
                            }`}
                          >
                            ${formatNumberWithSuffix(reback.totalValueUSD)}
                          </div>
                        </td>

                        {/* Position Number */}
                        <td className="px-4 py-4">
                          <div className="font-semibold text-slate-800">
                            {reback.positionNumber || "-"}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-4">
                          <span
                            className={`px-3 py-1 text-xs font-bold rounded-full ${
                              reback.status === "SUCCESS"
                                ? "bg-green-100 text-green-700"
                                : reback.status === "FAILED"
                                ? "bg-red-100 text-red-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            {reback.status || "-"}
                          </span>
                        </td>

                        {/* Created Date */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {formatDate(reback.createdAt)}
                          </div>
                        </td>

                        {/* Updated Date */}
                        <td className="px-4 py-4">
                          <div className="text-sm text-slate-700">
                            {formatDate(reback.updatedAt)}
                          </div>
                        </td>

                        {/* Decrease Liquidity Tx */}
                        <td className="px-4 py-4">
                          {reback.decreaseLiquiditySolscanUrl ? (
                            <a
                              href={reback.decreaseLiquiditySolscanUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 font-semibold transition-colors"
                            >
                              <FaLink className="h-4 w-4" />
                              <span className="hidden sm:inline">View</span>
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>

                        {/* Close Position Tx */}
                        <td className="px-4 py-4">
                          {reback.closePositionSolscanUrl ? (
                            <a
                              href={reback.closePositionSolscanUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 font-semibold transition-colors"
                            >
                              <FaLink className="h-4 w-4" />
                              <span className="hidden sm:inline">View</span>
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
              <div className="flex items-center justify-between px-6 py-4 bg-slate-50/50 border-t border-slate-200/60">
                <div className="text-sm text-slate-600">
                  Page <span className="font-bold">{currentPage}</span> of{" "}
                  <span className="font-bold">{totalPages}</span> (
                  {rebacks.length} items)
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handlePrevPage}
                    disabled={currentPage === 1}
                    className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 rounded-lg text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    <FaChevronLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    onClick={handleNextPage}
                    disabled={currentPage === totalPages}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 border border-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    Next
                    <FaChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default RebackData;
