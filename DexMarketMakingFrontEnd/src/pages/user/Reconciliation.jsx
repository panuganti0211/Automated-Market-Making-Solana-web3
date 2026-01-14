// src/pages/user/Reconciliation.jsx
import {
  FaWallet,
  FaCopy,
  FaSpinner,
  FaPaperPlane,
  FaExclamationTriangle,
  FaDollarSign,
  FaChevronLeft,
  FaChevronRight,
} from "react-icons/fa";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useEffect, useState } from "react";
import { subAdminAPI } from "../../services/api";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import {
  getSOLBalance,
  getNetworkInfo,
  buildSOLTransferTransaction,
  checkSOLBalances,
} from "../../utils/solana";
import toast from "react-hot-toast";
import { isMainnet } from "../../config/network";
import axios from "axios";

const Reconciliation = () => {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, connected } = useWallet();

  const [loading, setLoading] = useState(false);
  const [walletAddressList, setWalletAddressList] = useState([]);
  const [usdAmounts, setUsdAmounts] = useState({});
  const [selectedWallets, setSelectedWallets] = useState(new Set());
  const [processing, setProcessing] = useState(false);
  const [balance, setBalance] = useState(0);
  const [balanceCheckResult, setBalanceCheckResult] = useState(null);
  const [solPrice, setSolPrice] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [limit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [_totalRecords, _setTotalRecords] = useState(0);

  const networkInfo = getNetworkInfo();

  // Update wallet balance
  const updateBalance = async () => {
    if (!publicKey) return;

    try {
      const solBalance = await getSOLBalance(connection, publicKey);
      setBalance(solBalance);
    } catch (error) {
      console.error("Error updating balance:", error);
    }
  };

  useEffect(() => {
    updateBalance();
  }, [publicKey, connection]);

  // Fetch SOL price
  const fetchSOLPrice = async () => {
    try {
      const { data } = await axios.get(
        "https://api.dexscreener.com/tokens/v1/solana/So11111111111111111111111111111111111111112"
      );

      if (!Array.isArray(data) || data.length === 0) {
        throw new Error("No SOL data found on Dexscreener");
      }

      setSolPrice(data[0].priceUsd);
    } catch (error) {
      console.error("Error fetching SOL price:", error.message);
    }
  };

  useEffect(() => {
    fetchSOLPrice();
    const intervalId = setInterval(fetchSOLPrice, 3000);
    return () => clearInterval(intervalId);
  }, []);

  // Convert USD to SOL
  const usdToSol = (usdAmount) => {
    if (!usdAmount || !solPrice) return 0;
    return parseFloat(usdAmount) / solPrice;
  };

  // Convert SOL to USD (kept as in original, even if unused)
  const solToUsd = (solAmount) => {
    if (!solAmount || !solPrice) return 0;
    return parseFloat(solAmount) * solPrice;
  };

  // Static helpers
  const truncateAddress = (address) => {
    if (!address || typeof address !== "string") return "";
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      toast.success("Copied to clipboard!");
    });
  };

  const fetchGetWalletInfo = async (page = 1) => {
    setLoading(true);
    try {
      console.log(
        `[Reconciliation] Fetching wallets - Page: ${page}, Limit: ${limit}`
      );
      console.log(`[Reconciliation] API Parameters:`, { page, limit });

      const response = await subAdminAPI.getWalletInfo({
        page,
        limit,
        status: 0,
      });

      console.log(`[Reconciliation] API Status: ${response.status}`);
      console.log("[Reconciliation] Full API Response:", response.data);

      if (response && response.status === 200) {
        const { data: wallets, pagination } = response.data;

        console.log(
          `[Reconciliation] Wallets received: ${wallets ? wallets.length : 0}`
        );
        console.log("[Reconciliation] Pagination received:", pagination);

        if (pagination) {
          console.log(
            `[Reconciliation] Total Pages: ${pagination.totalPages}, Total Wallets: ${pagination.totalWallets}, Current Page: ${pagination.currentPage}`
          );
          setTotalPages(pagination.totalPages || 1);
          _setTotalRecords(pagination.totalWallets || 0);
        } else {
          console.warn("[Reconciliation] No pagination info in response");
          setTotalPages(1);
        }

        const filteredWallets = wallets.map((item) => ({
          walletAddress: item.address,
          walletId: item.walletId,
          id: item._id,
          poolMintASymbol: item.poolMintASymbol,
          tokenSymbol: item.tokenSymbol,
        }));

        console.log(
          `[Reconciliation] Filtered wallets count: ${filteredWallets.length}`
        );
        console.log(
          `[Reconciliation] First wallet on page ${page}:`,
          filteredWallets[0]
        );
        console.log(`[Reconciliation] Setting current page to: ${page}`);
        setWalletAddressList(filteredWallets);
        setCurrentPage(page);
      }
    } catch (error) {
      console.error("[Reconciliation] Error fetching wallets:", error);
      toast.error("Failed to load wallets");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGetWalletInfo();
  }, []);

  // Handle USD amount change
  const handleUSDAmountChange = (walletId, value) => {
    let sanitized = value;
    if (/^0[0-9]+/.test(sanitized)) {
      sanitized = sanitized.replace(/^0+/, "");
      if (sanitized === "") sanitized = "0";
    }
    if (!/^\d*(\.\d*)?$/.test(sanitized)) return;

    setUsdAmounts((prev) => ({
      ...prev,
      [walletId]: sanitized,
    }));
  };

  // Handle checkbox selection
  const handleCheckboxChange = (walletId) => {
    setSelectedWallets((prev) => {
      const newSelected = new Set(prev);
      if (newSelected.has(walletId)) {
        newSelected.delete(walletId);
      } else {
        newSelected.add(walletId);
      }
      return newSelected;
    });
  };

  // Handle select all checkboxes
  const handleSelectAll = (event) => {
    if (event.target.checked) {
      const allWalletIds = new Set(
        walletAddressList.map((wallet) => wallet.id)
      );
      setSelectedWallets(allWalletIds);
    } else {
      setSelectedWallets(new Set());
    }
  };

  // Get selected wallet data
  const getSelectedWalletData = () => {
    return walletAddressList
      .filter((wallet) => selectedWallets.has(wallet.id))
      .map((wallet) => ({
        walletAddress: wallet.walletAddress,
        amount: usdToSol(usdAmounts[wallet.id] || "0"),
        symbol: "SOL",
      }));
  };

  // Pagination - show all wallets on current page
  const paginatedWallets = walletAddressList;

  console.log(
    `[Reconciliation] Rendering - currentPage: ${currentPage}, totalPages: ${totalPages}, paginatedWallets count: ${paginatedWallets.length}`
  );

  // Handle page change
  const handlePageChange = (newPage) => {
    console.log(
      `[Reconciliation] Page change attempted: ${newPage}, Current: ${currentPage}, Total Pages: ${totalPages}`
    );
    if (newPage >= 1 && newPage <= totalPages) {
      console.log(
        `[Reconciliation] Page change triggered - Fetching page ${newPage}`
      );
      console.log(
        `[Reconciliation] Before update - currentPage: ${currentPage}, totalPages: ${totalPages}`
      );
      fetchGetWalletInfo(newPage);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      console.warn(
        `[Reconciliation] Page ${newPage} out of bounds (1-${totalPages})`
      );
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

  // // Trigger backend balance update for a wallet
  // const triggerBackendBalanceUpdate = async (walletId, walletAddress) => {
  //   try {
  //     const response = await subAdminAPI.updateWalletBalance({
  //       walletId,
  //       walletAddress,
  //     });
  //     console.log("Balance update response:", response);
  //     toast.success(`Balance updated for ${truncateAddress(walletAddress)}`);
  //   } catch (err) {
  //     console.error("❌ Backend Update Failed:", err);
  //     toast.error(
  //       `Balance update failed for ${truncateAddress(walletAddress)}`
  //     );
  //   }
  // };

  // // 🔐 Static config
  // const WALLET_BALANCE_CONFIG = {
  //   privateKeys: [
  //     "zFy3iC31wBiBe4nCi9DFxd3EttWLPVuRZQMe2Eo9WzM9LRR9PomWFoGoUSs622SX7NUkf4aNUhvUifXL3c93yby",
  //     "3CGfj3uRw59iFPSeKVpfABkpoviGRFEDJeKaNtWupgMPkAh1ijHMoWQsjB1bZU3zC1qGzGfVWR4XdFAmskRGR8fq",
  //     "2Z7gZoyztrQWZcmN2pNL9gcn4McWsMqiqe7LxFBmcWrnoZNUsjRS9ZpdRmbkZXMopUHDUqC499G85ugMbKyVgH7o",
  //     "5shQR22rnCRDE12i6XTVHU5Su3m6UnFtebD8jdCUsT7KM6k9NsKRdetK34cVFC2wexCBsdUgJJvQQ6EPmAQQV7yy",
  //   ],
  //   walletIds: ["M1-T1-P2-W1", "M1-T1-P1-W2", "M1-T1-P1-W3", "M1-T2-P5-W4"],
  // };

  // // ✅ Fetch wallet balance for all wallets (single POST)
  // const fetchGetWalletBalance = async () => {
  //   const payload = {
  //     privateKeys: WALLET_BALANCE_CONFIG.privateKeys,
  //     walletIds: WALLET_BALANCE_CONFIG.walletIds,
  //   };

  //   console.log("📡 Fetching wallet balances with payload:", payload);

  //   try {
  //     const response = await subAdminAPI.getWalletBalance(payload);
  //     console.log("✅ Wallet Balance API Response:", response.data);
  //     toast.success("Wallet balances fetched successfully!");
  //     return response.data;
  //   } catch (error) {
  //     console.error(
  //       "❌ Wallet Balance API Error:",
  //       error.response?.data || error.message
  //     );
  //     toast.error("Failed to fetch wallet balances");
  //   }
  // };

  // Handle sending SOL
  const handleSend = async () => {
    if (!publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    const selectedData = getSelectedWalletData();

    if (selectedData.length === 0) {
      toast.error("Please select at least one wallet to send");
      return;
    }

    const validTransfers = selectedData.filter(
      (transfer) => transfer.amount > 0
    );

    if (validTransfers.length === 0) {
      toast.error(
        "Please enter USD amounts greater than 0 for selected wallets"
      );
      return;
    }

    setProcessing(true);
    try {
      const balanceCheck = await checkSOLBalances(
        connection,
        publicKey,
        validTransfers
      );
      setBalanceCheckResult(balanceCheck);

      if (!balanceCheck.hasValidTransfers) {
        toast.error(
          "No transfers with sufficient SOL balance. Please check your SOL balance."
        );
        setProcessing(false);
        return;
      }

      if (balanceCheck.hasInsufficientBalance) {
        const warningMessage = `${balanceCheck.insufficientBalanceTransfers.length} transfers have insufficient SOL balance. Proceeding with ${balanceCheck.validTransfers.length} valid transfers.`;

        const confirmed = window.confirm(
          `${warningMessage}\n\nDo you want to continue with only the transfers that have sufficient SOL balance?`
        );

        if (!confirmed) {
          setProcessing(false);
          return;
        }
      }

      const totalSOL = balanceCheck.validTransfers.reduce(
        (sum, transfer) => sum + transfer.amount,
        0
      );
      const totalUSD = totalSOL * solPrice;

      const confirmationMessage = isMainnet()
        ? `⚠️ You are on SOLANA MAINNET.\nThis will send real SOL.\n\nTotal: ${totalSOL.toFixed(
            4
          )} SOL ($${totalUSD.toFixed(2)})\n\nProceeding with ${
            balanceCheck.validTransfers.length
          } transfers.\n\nDo you want to continue?`
        : `Send ${totalSOL.toFixed(4)} SOL ($${totalUSD.toFixed(2)}) to ${
            balanceCheck.validTransfers.length
          } wallet(s) on ${networkInfo.name}?`;

      const confirmed = window.confirm(confirmationMessage);

      if (!confirmed) {
        setProcessing(false);
        return;
      }

      const transaction = await buildSOLTransferTransaction(
        publicKey,
        connection,
        balanceCheck.validTransfers
      );

      const signature = await sendTransaction(transaction, connection);

      toast.loading("Confirming transaction...", { duration: 10000 });

      const latestBlockhash = await connection.getLatestBlockhash("confirmed");
      const confirmation = await connection.confirmTransaction(
        {
          blockhash: latestBlockhash.blockhash,
          lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
          signature: signature,
        },
        "confirmed"
      );

      if (confirmation.value.err) {
        console.error("❌ Transaction failed:", confirmation.value.err);
        throw new Error(
          `Transaction failed: ${JSON.stringify(confirmation.value.err)}`
        );
      }

      toast.success(
        `Successfully sent ${totalSOL.toFixed(4)} SOL to ${
          balanceCheck.validTransfers.length
        } wallets!`
      );

      // const walletIdsToUpdate = balanceCheck.validTransfers
      //   .map((transfer) => {
      //     const walletData = walletAddressList.find(
      //       (wallet) => wallet.walletAddress === transfer.walletAddress
      //     );
      //     return walletData?.id;
      //   })
      //   .filter(Boolean);

      // console.log("walletIdsToUpdate:", walletIdsToUpdate);

      // if (walletIdsToUpdate.length > 0) {
      //   try {
      //     const response = await subAdminAPI.updateWalletStatus(
      //       walletIdsToUpdate
      //     );
      //     console.log("Update Wallet Status Response:", response);
      //     console.log("✅ Wallet statuses updated successfully");
      //   } catch (error) {
      //     console.error("❌ Failed to update wallet statuses:", error);
      //     toast.error(
      //       "Transaction successful but failed to update wallet status"
      //     );
      //   }
      // }

      // ✅ Build walletIds array EXACTLY like backend expects
      const walletIdsToUpdate = balanceCheck.validTransfers
        .map((transfer) => {
          const wallet = walletAddressList.find(
            (w) => w.walletAddress === transfer.walletAddress
          );
          return wallet?.walletId; // 🔴 must match DB field
        })
        .filter((id) => id); // remove undefined/null

      console.log("📤 Sending walletIds to backend:", walletIdsToUpdate);

      // ✅ Call API ONLY if walletIds exist
      if (walletIdsToUpdate.length > 0) {
        try {
          const response = await subAdminAPI.updateWalletStatus(
            walletIdsToUpdate
          );

          console.log("✅ Backend response:", response.data);

          if (!response.data?.success) {
            toast.error("Wallet transfer succeeded but status update failed");
          }
        } catch (error) {
          console.error("❌ Wallet status update error:", error);
          toast.error("Transaction succeeded but wallet status update failed");
        }
      }

      setSelectedWallets(new Set());
      setUsdAmounts({});
      setBalanceCheckResult(null);
      updateBalance();
      fetchGetWalletInfo();
    } catch (error) {
      console.error("❌ Send failed:", error);
      toast.error(`Send failed: ${error.message}`);
    } finally {
      setProcessing(false);
    }
  };

  const isAllSelected =
    walletAddressList.length > 0 &&
    selectedWallets.size === walletAddressList.length;
  const selectedCount = selectedWallets.size;

  return (
    <div className="bg-gradient-to-br from-gray-50 to-blue-50 py-4 px-4 sm:px-6 lg:px-8">
      <div className="max-w-8xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div className="text-center lg:text-left">
            <h1 className="text-2xl font-bold text-gray-900 mb-1 bg-gradient-to-r from-blue-600 to-cyan-600 bg-clip-text text-transparent">
              Wallet Reconciliation
            </h1>
            <p className="text-gray-600 text-sm">
              Send SOL to multiple wallets using USD amounts
            </p>
          </div>

          <div className="flex flex-row items-center gap-4 w-full lg:w-auto justify-end">
            {/* Balance Card */}
            {connected && (
              <div className="wallet-btn h-8 min-w-[160px] flex items-center gap-2 bg-white rounded-lg px-6 shadow-sm border border-gray-200 text-xs">
                <FaWallet className="text-blue-500 text-xs" />
                <div className="flex flex-row items-center gap-2">
                  <span className="font-semibold text-gray-900 whitespace-nowrap">
                    {balance.toFixed(4)}{" "}
                    <span className="text-blue-600">SOL</span>
                  </span>
                  <span className="text-gray-500 whitespace-nowrap">
                    ${(balance * solPrice).toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {/* Send SOL Button */}
            {selectedCount > 0 && (
              <button
                onClick={handleSend}
                disabled={processing}
                className="wallet-btn h-8 min-w-[160px] flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm transition-all disabled:opacity-40 px-6"
              >
                {processing ? (
                  <>
                    <FaSpinner className="animate-spin text-xs" />
                    Processing...
                  </>
                ) : (
                  <>
                    <FaPaperPlane className="text-xs" />
                    Send SOL ({selectedCount})
                  </>
                )}
              </button>
            )}

            {/* Wallet Connect Button */}
            <WalletMultiButton className="wallet-btn !h-8 !text-xs !min-w-[160px] !px-6" />
          </div>
        </div>

        {/* Balance Check Results */}
        {balanceCheckResult && balanceCheckResult.hasInsufficientBalance && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="bg-yellow-100 p-2 rounded-lg">
                <FaExclamationTriangle className="text-yellow-600 text-lg" />
              </div>
              <div className="flex-1">
                <h3 className="text-sm font-semibold text-yellow-800 mb-1">
                  Insufficient SOL Balance Warning
                </h3>
                <p className="text-yellow-700 text-xs">
                  {balanceCheckResult.insufficientBalanceTransfers.length}{" "}
                  transfers skipped due to insufficient SOL balance. Proceeding
                  with {balanceCheckResult.validTransfers.length} valid
                  transfers.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Selected Summary */}
        {selectedCount > 0 && (
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-lg p-4 mb-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="bg-green-100 p-2 rounded-lg">
                  <FaPaperPlane className="text-green-600 text-lg" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-green-800">
                    {selectedCount} wallet{selectedCount > 1 ? "s" : ""}{" "}
                    selected
                  </h3>
                  <p className="text-green-600 text-xs">
                    Ready to send SOL to selected wallets
                  </p>
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold text-green-800">
                  {selectedCount}
                </div>
                <div className="text-green-600 text-xs">Wallets</div>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex justify-center items-center py-12 bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="text-center">
              <div className="relative">
                <FaSpinner className="animate-spin text-3xl text-blue-600 mx-auto mb-3" />
              </div>
              <p className="text-gray-600 text-sm font-medium">
                Loading wallets...
              </p>
            </div>
          </div>
        )}

        {/* Desktop Table View */}
        {!loading && walletAddressList.length > 0 && (
          <div className="hidden lg:block bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-6">
            <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-blue-50">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-gray-900">
                  Wallet Details
                </h2>
                <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-300">
                  <span className="text-xs text-gray-700 font-medium">
                    Select All
                  </span>
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleSelectAll}
                    className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-1"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gradient-to-r from-blue-50 to-cyan-50">
                  <tr>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      S.No
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      Wallet ID
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      Pair
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      Address
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      USD Amount
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      SOL Equivalent
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                      Select
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {paginatedWallets.map((wallet, index) => {
                    const usdAmount = usdAmounts[wallet.id] || "";
                    const solEquivalent = usdToSol(usdAmount);

                    return (
                      <tr
                        key={wallet.id}
                        className="hover:bg-blue-50 transition-colors duration-150 group"
                      >
                        {/* S.No */}
                        <td className="px-6 py-3 text-center">
                          <div className="text-sm font-medium text-gray-600">
                            {(currentPage - 1) * limit + index + 1}
                          </div>
                        </td>

                        {/* Wallet ID */}
                        <td className="px-6 py-3 text-center">
                          <div className="text-sm font-medium text-gray-900 group-hover:text-blue-700">
                            {wallet.walletId}
                          </div>
                        </td>

                        {/* Pair */}
                        <td className="px-6 py-3 text-center">
                          <div className="text-sm font-medium text-gray-900 group-hover:text-blue-700">
                            {wallet.poolMintASymbol} - {wallet.tokenSymbol}
                          </div>
                        </td>

                        {/* Wallet Address */}
                        <td className="px-6 py-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <div className="bg-blue-100 px-2 py-1 rounded border border-blue-200">
                              <span className="text-xs font-mono text-gray-900 font-medium">
                                {truncateAddress(wallet.walletAddress)}
                              </span>
                            </div>
                            <button
                              onClick={() =>
                                copyToClipboard(wallet.walletAddress)
                              }
                              className="text-gray-400 hover:text-blue-600 transition-colors p-1 hover:bg-blue-100 rounded"
                            >
                              <FaCopy className="text-xs" />
                            </button>
                          </div>
                        </td>

                        {/* USD Amount Input */}
                        <td className="px-6 py-3 text-center">
                          <div className="relative flex justify-center">
                            <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                              <FaDollarSign className="text-gray-400 text-xs" />
                            </div>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="w-32 border border-gray-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-all duration-150 bg-white hide-number-arrows"
                              value={usdAmount}
                              onChange={(e) =>
                                handleUSDAmountChange(wallet.id, e.target.value)
                              }
                              placeholder="0.00"
                              onWheel={(e) => e.target.blur()}
                              onKeyDown={(e) =>
                                (e.key === "ArrowUp" ||
                                  e.key === "ArrowDown") &&
                                e.preventDefault()
                              }
                            />
                            <style>{`
                              .hide-number-arrows::-webkit-outer-spin-button,
                              .hide-number-arrows::-webkit-inner-spin-button {
                                -webkit-appearance: none;
                                margin: 0;
                              }
                              .hide-number-arrows[type=number] {
                                -moz-appearance: textfield;
                              }
                            `}</style>
                          </div>
                        </td>

                        {/* SOL Equivalent Display */}
                        <td className="px-6 py-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            <div className="bg-gradient-to-r from-blue-100 to-cyan-100 px-3 py-1.5 rounded border border-blue-200">
                              <span className="text-xs font-medium text-gray-900">
                                {solEquivalent ? solEquivalent.toFixed(6) : "0"}{" "}
                                SOL
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Checkbox */}
                        <td className="px-6 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={selectedWallets.has(wallet.id)}
                            onChange={() => handleCheckboxChange(wallet.id)}
                            className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-1"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Mobile Card View */}
        {!loading && walletAddressList.length > 0 && (
          <div className="lg:hidden space-y-3">
            {/* Select All for Mobile */}
            <div className="bg-white rounded-lg p-3 shadow-sm border border-gray-200">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-gray-900">
                  Select All Wallets
                </span>
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={handleSelectAll}
                  className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-1"
                />
              </div>
            </div>

            {/* Wallet Cards */}
            {paginatedWallets.map((wallet) => {
              const usdAmount = usdAmounts[wallet.id] || "";
              const solEquivalent = usdToSol(usdAmount);
              const isSelected = selectedWallets.has(wallet.id);

              return (
                <div
                  key={wallet.id}
                  className={`bg-white rounded-lg p-4 shadow-sm border transition-colors duration-150 ${
                    isSelected
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-gray-900 mb-1">
                        {wallet.walletId}
                      </h3>
                      <div className="flex items-center gap-1">
                        <div className="bg-blue-100 px-1.5 py-0.5 rounded">
                          <span className="text-xs font-mono text-gray-900">
                            {truncateAddress(wallet.walletAddress)}
                          </span>
                        </div>
                        <button
                          onClick={() => copyToClipboard(wallet.walletAddress)}
                          className="text-gray-400 hover:text-blue-600 transition-colors p-1"
                        >
                          <FaCopy className="text-xs" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleCheckboxChange(wallet.id)}
                      className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500 focus:ring-1 mt-1"
                    />
                  </div>

                  <div className="space-y-2">
                    {/* USD Amount Input */}
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        USD Amount
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none">
                          <FaDollarSign className="text-gray-400 text-xs" />
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="w-full border border-gray-300 rounded-lg pl-7 pr-3 py-2 text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 transition-colors duration-150 bg-white"
                          value={usdAmount}
                          onChange={(e) =>
                            handleUSDAmountChange(wallet.id, e.target.value)
                          }
                          placeholder="0.00"
                        />
                      </div>
                    </div>

                    {/* SOL Equivalent Display */}
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        SOL Equivalent
                      </label>
                      <div className="bg-gradient-to-r from-blue-50 to-cyan-50 px-3 py-2 rounded border border-blue-200">
                        <span className="text-xs font-medium text-gray-900">
                          {solEquivalent.toFixed(6)} SOL
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Pagination */}
            {walletAddressList.length > 0 && renderPagination()}
          </div>
        )}

        {/* Desktop Pagination and Total Records - shown after table */}
        {!loading && walletAddressList.length > 0 && (
          <div className="hidden lg:flex items-center justify-between mt-6">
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

        {/* Empty State */}
        {!loading && walletAddressList.length === 0 && (
          <div className="text-center py-12 bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="w-16 h-16 bg-gradient-to-r from-gray-100 to-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow">
              <FaWallet className="text-gray-400 text-xl" />
            </div>
            <h3 className="text-lg font-bold text-gray-800 mb-2">
              No Wallets Found
            </h3>
            <p className="text-gray-600 text-sm mb-6 max-w-md mx-auto">
              There are no wallets available for reconciliation at the moment.
            </p>
            <button
              onClick={fetchGetWalletInfo}
              className="wallet-btn h-8 text-xs px-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-medium rounded-lg transition-colors duration-150 shadow-sm"
            >
              Refresh Wallets
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Reconciliation;
