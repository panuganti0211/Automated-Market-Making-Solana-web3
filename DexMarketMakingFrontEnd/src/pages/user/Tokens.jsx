import { useEffect, useState } from "react";
import {
  FaPlus,
  FaSearch,
  FaSpinner,
  FaCopy,
  FaCheckCircle,
  FaChevronLeft,
  FaChevronRight,
} from "react-icons/fa";
import toast from "react-hot-toast";
import { subAdminAPI } from "../../services/api";

const Tokens = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(null);

  const [networks, setNetworks] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [mainWallets, setMainWallets] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [limit] = useState(10);

  // Form state
  const [formData, setFormData] = useState({
    chainId: "",
    tokenAddress: "",
    MWalletRef: "",
  });

  // Function to truncate address for display
  const truncateAddress = (address) => {
    if (!address) return "";
    if (address.length <= 10) return address;
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  // Function to copy address to clipboard
  const copyToClipboard = (address, tokenId) => {
    navigator.clipboard.writeText(address);
    setCopiedAddress(tokenId);
    setTimeout(() => setCopiedAddress(null), 2000);
    toast.success("Address copied to clipboard!");
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleClose = () => {
    setFormData({
      chainId: "",
      tokenAddress: "",
      MWalletRef: "",
    });
    setIsModalOpen(false);
  };

  const handleSubmit = async (e) => {
    console.log("formData:", formData);

    e.preventDefault();
    if (!formData.chainId || !formData.tokenAddress || !formData.MWalletRef) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);

    try {
      const response = await subAdminAPI.createToken(formData);
      console.log("Token created:", response);

      if (response && response.status === 201) {
        toast.success("Token added successfully!");
        handleClose();
        fetchTokens(); // Refresh the tokens list
      } else {
        toast.error("Failed to add token");
      }
    } catch (error) {
      console.log("Error in handleSubmit", error);
      if (error.response) {
        toast.error(error.response.data.message || "Error adding token");
      } else {
        toast.error("Error adding token");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fetchMainWallets = async () => {
    try {
      const response = await subAdminAPI.getMainWallets();
      console.log("Main Wallets fetched:", response.data.data);
      if (response && response.status === 200) {
        setMainWallets(response.data.data || []);
      }
    } catch (error) {
      console.log("Error in fetchMainWallets:", error);
      if (error.response) {
        toast.error(error.response.data.message);
      }
    }
  };

  const fetchNetworks = async () => {
    try {
      const response = await subAdminAPI.getNetworks({ status: true });
      console.log("Networks fetched:", response.data.data);
      if (response && response.status === 200) {
        setNetworks(response.data.data || []);
        // Set default network if available
        if (response.data.data.length > 0 && !formData.chainId) {
          setFormData((prev) => ({
            ...prev,
            chainId: response.data.data[0].chainId,
          }));
        }
      }
    } catch (error) {
      console.log("Error in fetchNetworks:", error);
      if (error.response) {
        toast.error(error.response.data.message);
      }
    }
  };

  const fetchTokens = async (page = 1) => {
    try {
      setIsLoading(true);
      const response = await subAdminAPI.getTokens({ page, limit });
      console.log("Tokens fetched:", response.data.data);
      if (response && response.status === 200) {
        setTokens(response.data.data || []);
        setCurrentPage(page);
        setTotalPages(response.data.totalPages || 1);
        setTotalRecords(response.data.totalRecords || 0);
      }
    } catch (error) {
      console.log("Error in fetchTokens:", error);
      if (error.response) {
        toast.error(error.response.data.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTokens();
    fetchNetworks();
    fetchMainWallets();
  }, []);

  // Handle page change
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      fetchTokens(newPage);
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

  // Filter tokens based on search (client-side for display only)
  const filteredTokens = tokens.filter(
    (token) =>
      token.tokenName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      token.tokenSymbol?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      token.tokenAddress?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Format date for display
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    try {
      return new Date(dateString).toLocaleDateString("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return dateString;
    }
  };

  return (
    <div className="py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header with Search and Add Token Button */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              Token Management
            </h1>
            <p className="text-gray-600">Manage your cryptocurrency tokens</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search tokens..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors bg-white shadow-sm"
              />
            </div>

            {/* Add Token Button */}
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 flex items-center gap-2 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
            >
              <FaPlus className="text-sm" />
              Add Token
            </button>
          </div>
        </div>

        {/* Table Container */}
        <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px]">
              {/* Table Header */}
              <thead className="bg-gradient-to-r from-blue-50 to-cyan-50 border-b border-blue-200">
                <tr>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-700 uppercase tracking-wider text-left">
                    Token
                  </th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-700 uppercase tracking-wider text-left">
                    Address
                  </th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-700 uppercase tracking-wider text-left">
                    Symbol
                  </th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-700 uppercase tracking-wider text-center">
                    Series
                  </th>
                  <th className="px-6 py-4 text-sm font-semibold text-gray-700 uppercase tracking-wider text-left">
                    Created
                  </th>
                </tr>
              </thead>

              {/* Table Body */}
              <tbody className="divide-y divide-gray-200 bg-white">
                {filteredTokens.map((token) => (
                  <tr
                    key={token._id}
                    className="hover:bg-blue-50 transition-colors duration-200 group"
                  >
                    {/* Token Logo and Name */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-4">
                        <div className="relative w-12 h-12 flex items-center justify-center">
                          {token.tokenLogo ? (
                            <img
                              src={token.tokenLogo}
                              alt={token.tokenName}
                              className="w-12 h-12 rounded-xl object-cover border border-gray-200"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.style.display = "none";
                                e.target.parentNode.querySelector(
                                  ".fallback-symbol"
                                ).style.display = "flex";
                              }}
                            />
                          ) : null}
                          <span
                            className="fallback-symbol absolute inset-0 w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg border border-gray-200"
                            style={{
                              display: token.tokenLogo ? "none" : "flex",
                            }}
                          >
                            {token.tokenSymbol?.slice(0, 2)}
                          </span>
                        </div>
                        <div>
                          <div className="text-base font-semibold text-gray-900">
                            {token.tokenName}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Address */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <span
                          className="text-sm text-gray-600 font-mono cursor-help"
                          title={token.tokenAddress}
                        >
                          {truncateAddress(token.tokenAddress)}
                        </span>
                        <button
                          onClick={() => copyToClipboard(token.tokenAddress)}
                          className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-all duration-200 opacity-0 group-hover:opacity-100"
                        >
                          {copiedAddress === token._id ? (
                            <FaCheckCircle className="h-3 w-3 text-green-500" />
                          ) : (
                            <FaCopy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </td>

                    {/* Symbol */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold bg-blue-100 text-blue-800">
                        {token.tokenSymbol}
                      </span>
                    </td>

                    {/* Series */}
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <div className="text-base font-bold text-gray-900">
                        {token.tokenNumber}
                      </div>
                    </td>

                    {/* Created */}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-500">
                        {formatDate(token.createdAt)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Empty State */}
          {filteredTokens.length === 0 && (
            <div className="text-center py-16">
              <h3 className="text-xl font-semibold text-gray-600 mb-2">
                {tokens.length === 0 ? "No tokens found" : "No matching tokens"}
              </h3>
              <p className="text-gray-500 mb-6">
                {searchTerm
                  ? "Try adjusting your search terms"
                  : "Add your first token to get started"}
              </p>
              <button
                onClick={() => setIsModalOpen(true)}
                className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 flex items-center gap-2 shadow-lg hover:shadow-xl mx-auto"
              >
                <FaPlus className="text-sm" />
                Add Token
              </button>
            </div>
          )}
        </div>

        {/* Pagination */}
        {tokens.length > 0 && renderPagination()}
      </div>

      {/* Add Token Modal with Animation */}
      {isModalOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-md z-50 transition-all duration-500"
            onClick={() => !isLoading && handleClose()}
          />

          {/* Modal */}
          <div className="fixed inset-0 flex items-center justify-center p-4 z-50">
            <div
              className="bg-white/95 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-md mx-auto transform transition-all duration-500 scale-100 hover:scale-105 relative overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Background decoration */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-blue-400/20 to-purple-400/20 rounded-full blur-2xl -translate-y-16 translate-x-16"></div>
              <div className="absolute bottom-0 left-0 w-24 h-24 bg-gradient-to-tr from-pink-400/20 to-blue-400/20 rounded-full blur-2xl translate-y-8 -translate-x-8"></div>

              <div className="relative z-10">
                {/* Modal Header */}
                <div className="px-8 py-6 border-b border-slate-200/60">
                  <h2 className="text-2xl font-bold bg-gradient-to-r from-slate-800 to-slate-600 bg-clip-text text-transparent">
                    Add New Token
                  </h2>
                </div>

                {/* Modal Form */}
                <form onSubmit={handleSubmit} className="p-8 space-y-6">
                  {/* Network Dropdown */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-3">
                      Blockchain Network *
                    </label>
                    <select
                      name="chainId"
                      value={formData.chainId}
                      onChange={handleInputChange}
                      className="w-full px-4 py-4 bg-white/95 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-slate-300 transition-all duration-300 text-base shadow-lg"
                      required
                      disabled={isLoading}
                    >
                      <option value="" disabled>
                        Choose a network
                      </option>
                      {networks.map((network) => (
                        <option key={network._id} value={network.chainId}>
                          {network.chainId}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-sm text-slate-500">
                      Select the blockchain network for the token
                    </p>
                  </div>

                  {/* Token Address */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-3">
                      Token Contract Address *
                    </label>
                    <input
                      type="text"
                      name="tokenAddress"
                      value={formData.tokenAddress}
                      onChange={handleInputChange}
                      placeholder="Enter token contract address"
                      className="w-full px-4 py-4 bg-white/95 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-slate-300 transition-all duration-300 text-base shadow-lg font-mono"
                      required
                      disabled={isLoading}
                    />
                    <p className="mt-2 text-sm text-slate-500">
                      Enter the token's contract address on the selected network
                    </p>
                  </div>

                  {/* Main Wallet Dropdown */}
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-3">
                      Main Wallet *
                    </label>
                    <select
                      name="MWalletRef"
                      value={formData.MWalletRef}
                      onChange={handleInputChange}
                      className="w-full px-4 py-4 bg-white/95 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-slate-300 transition-all duration-300 text-base shadow-lg"
                      required
                      disabled={isLoading}
                    >
                      <option value="" disabled>
                        Choose a wallet
                      </option>
                      {mainWallets.map((wallet) => (
                        <option key={wallet._id} value={wallet._id}>
                          {wallet.MWalletNumber || `Wallet ${wallet._id}`}
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-sm text-slate-500">
                      Select the main wallet for this token
                    </p>
                  </div>

                  {/* Form Info */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h3 className="text-sm font-semibold text-blue-800 mb-2">
                      Token Information
                    </h3>
                    <p className="text-xs text-blue-600">
                      The token will be added to your management dashboard. Make
                      sure the address and network are correct.
                    </p>
                  </div>

                  {/* Modal Actions */}
                  <div className="flex gap-4 pt-6">
                    <button
                      type="button"
                      onClick={handleClose}
                      disabled={isLoading}
                      className="flex-1 px-6 py-4 border border-slate-300 text-slate-700 rounded-2xl hover:bg-slate-50 hover:border-slate-400 transition-all duration-300 font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isLoading || !formData.chainId || !formData.tokenAddress || !formData.MWalletRef}
                      className="flex-1 px-6 py-4 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 hover:from-blue-600 hover:to-pink-600 text-white rounded-2xl transform hover:scale-105 transition-all duration-300 font-semibold text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-3 shadow-xl"
                    >
                      {isLoading ? (
                        <>
                          <FaSpinner className="h-4 w-4 animate-spin" />
                          <span>Adding Token...</span>
                        </>
                      ) : (
                        <>
                          <FaPlus className="h-4 w-4" />
                          <span>Add Token</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Tokens;
