// import React, { useState, useEffect } from "react";
// import {
//   FaWallet,
//   FaKey,
//   FaSpinner,
//   FaSave,
//   FaExclamationTriangle,
//   FaCopy,
//   FaEye,
//   FaEyeSlash,
// } from "react-icons/fa";
// import { subAdminAPI } from "../../services/api";
// import toast from "react-hot-toast";

// const MainWallet = () => {
//   const [formData, setFormData] = useState({
//     mainWalletAddress: "",
//     privateKey: "",
//   });
//   const [loading, setLoading] = useState(false);
//   const [wallets, setWallets] = useState([]);
//   const [loadingWallets, setLoadingWallets] = useState(false);
//   const [showPrivateKeys, setShowPrivateKeys] = useState({});

//   // Fetch wallets on component mount
//   useEffect(() => {
//     fetchMainWallets();
//   }, []);

//   const fetchMainWallets = async () => {
//     setLoadingWallets(true);
//     try {
//       const response = await subAdminAPI.getMainWallets();
//       if (response && response.status === 200) {
//         console.log("response.data.data", response.data.data);
//         setWallets(response.data.data || []);
//       }
//     } catch (error) {
//       console.log("Error fetching main wallets:", error);
//       toast.error("Failed to fetch wallets");
//     } finally {
//       setLoadingWallets(false);
//     }
//   };

//   const handleChange = (e) => {
//     const { name, value } = e.target;
//     setFormData((prev) => ({
//       ...prev,
//       [name]: value,
//     }));
//   };

//   const handleSubmit = async (e) => {
//     e.preventDefault();

//     if (!formData.mainWalletAddress || !formData.privateKey) {
//       toast.error("Please fill in all fields");
//       return;
//     }

//     setLoading(true);
//     try {
//       const response = await subAdminAPI.createMainWallet({
//         MWalletAddress: formData.mainWalletAddress,
//         privateKey: formData.privateKey,
//       });

//       if (response && response.status === 200) {
//         toast.success("Main wallet added successfully!");
//         setFormData({
//           mainWalletAddress: "",
//           privateKey: "",
//         });
//         fetchMainWallets(); // Refresh the wallets list
//       }
//     } catch (error) {
//       console.log("Error adding main wallet:", error);
//       toast.error(error.response?.data?.message || "Failed to add main wallet");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const truncateAddress = (address) => {
//     if (!address || address.length <= 10) return address;
//     return `${address.substring(0, 6)}...${address.substring(
//       address.length - 4
//     )}`;
//   };

//   const copyToClipboard = (text, label) => {
//     navigator.clipboard.writeText(text);
//     toast.success(`${label} copied to clipboard!`);
//   };

//   const togglePrivateKeyVisibility = (id) => {
//     setShowPrivateKeys((prev) => ({
//       ...prev,
//       [id]: !prev[id],
//     }));
//   };

//   const formatBalance = (balance) => {
//     return parseFloat(balance).toLocaleString(undefined, {
//       minimumFractionDigits: 2,
//       maximumFractionDigits: 8,
//     });
//   };

//   return (
//     <div className="px-1 py-2 sm:px-2 sm:py-4 md:px-6 md:py-8 lg:px-10 lg:py-10">
//       <div className="max-w-6xl mx-auto">
//         {/* Header */}
//         <div className="mb-8">
//           <div className="flex items-center gap-3 mb-2">
//             <div className="p-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl shadow-lg">
//               <FaWallet className="h-6 w-6 text-white" />
//             </div>
//             <h1 className="text-3xl md:text-4xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
//               Settings
//             </h1>
//           </div>
//           <p className="text-slate-600 text-sm md:text-base">
//             Configure your main wallet details
//           </p>
//         </div>

//         {/* Main Wallet Form Card */}
//         <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-blue-200/60 p-6 md:p-8">
//           <div className="mb-6">
//             <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
//               <FaWallet className="h-6 w-6 text-blue-600" />
//               Add Main Wallet
//             </h2>
//             <p className="text-slate-600 text-sm mt-1">
//               Enter your main wallet address and private key to manage your
//               wallet
//             </p>
//           </div>

//           <form onSubmit={handleSubmit} className="space-y-6">
//             {/* Main Wallet Address */}
//             <div>
//               <label className="block text-sm font-bold text-slate-700 mb-2">
//                 <FaWallet className="inline h-4 w-4 mr-2 text-blue-600" />
//                 Main Wallet Address
//               </label>
//               <input
//                 type="text"
//                 name="mainWalletAddress"
//                 value={formData.mainWalletAddress}
//                 onChange={handleChange}
//                 disabled={loading}
//                 placeholder="Enter your main wallet address (e.g., 0x...)"
//                 className="w-full px-4 py-3 bg-white/90 border-2 border-slate-200 rounded-xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-sm md:text-base font-medium disabled:opacity-50"
//               />
//             </div>

//             {/* Private Key */}
//             <div>
//               <label className="block text-sm font-bold text-slate-700 mb-2">
//                 <FaKey className="inline h-4 w-4 mr-2 text-purple-600" />
//                 Private Key
//               </label>
//               <input
//                 type="password"
//                 name="privateKey"
//                 value={formData.privateKey}
//                 onChange={handleChange}
//                 disabled={loading}
//                 placeholder="Enter your private key (kept secure)"
//                 className="w-full px-4 py-3 bg-white/90 border-2 border-slate-200 rounded-xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-sm md:text-base font-medium disabled:opacity-50"
//               />
//             </div>

//             {/* Submit Button */}
//             <button
//               type="submit"
//               disabled={loading}
//               className="w-full px-4 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:from-slate-400 disabled:to-slate-400 text-white rounded-xl font-bold text-base transition-all duration-200 flex items-center justify-center gap-2 shadow-lg"
//             >
//               {loading ? (
//                 <>
//                   <FaSpinner className="h-5 w-5 animate-spin" />
//                   Saving...
//                 </>
//               ) : (
//                 <>
//                   <FaSave className="h-5 w-5" />
//                   Save Main Wallet
//                 </>
//               )}
//             </button>
//           </form>
//         </div>

//         {/* Main Wallets Table */}
//         <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-blue-200/60 p-6 md:p-8 mt-8">
//           <div className="mb-6">
//             <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
//               <FaWallet className="h-6 w-6 text-blue-600" />
//               Your Main Wallets
//             </h2>
//             <p className="text-slate-600 text-sm mt-1">
//               List of all your configured main wallets with balances
//             </p>
//           </div>

//           {loadingWallets ? (
//             <div className="flex items-center justify-center py-12">
//               <FaSpinner className="h-8 w-8 text-blue-600 animate-spin mr-3" />
//               <span className="text-slate-600 font-medium">
//                 Loading wallets...
//               </span>
//             </div>
//           ) : wallets.length === 0 ? (
//             <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
//               <div className="p-4 bg-slate-100 rounded-full mb-4">
//                 <FaExclamationTriangle className="h-8 w-8 text-slate-400" />
//               </div>
//               <h3 className="text-lg font-semibold text-slate-600 mb-2">
//                 No wallets found
//               </h3>
//               <p className="text-slate-500 text-sm">
//                 Add your first main wallet using the form above
//               </p>
//             </div>
//           ) : (
//             <div className="overflow-x-auto">
//               <table className="w-full min-w-[800px]">
//                 <thead>
//                   <tr className="bg-gradient-to-r from-blue-50 to-purple-50/80 border-b border-blue-200/60">
//                     <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
//                       Wallet ID
//                     </th>
//                     <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
//                       Wallet Address
//                     </th>
//                     <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
//                       Balance
//                     </th>
//                     <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
//                       Created Date
//                     </th>
//                   </tr>
//                 </thead>
//                 <tbody className="divide-y divide-slate-200/60">
//                   {wallets.map((wallet) => (
//                     <tr
//                       key={wallet._id}
//                       className="hover:bg-blue-50/50 transition-all duration-200"
//                     >
//                       {/* Wallet ID */}
//                       <td className="px-4 py-4">
//                         <div className="flex items-center">
//                           <div className="h-8 w-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center mr-3">
//                             <span className="text-white font-bold text-xs">
//                               {wallet.MWalletNumber?.charAt(1) || "W"}
//                             </span>
//                           </div>
//                           <div>
//                             <div className="font-bold text-slate-800">
//                               {wallet.MWalletNumber || "N/A"}
//                             </div>
//                           </div>
//                         </div>
//                       </td>

//                       {/* Wallet Address */}
//                       <td className="px-4 py-4">
//                         <div className="flex flex-col">
//                           <div className="flex items-center gap-2">
//                             <span className="font-mono text-sm font-bold text-slate-800">
//                               {truncateAddress(wallet.MWalletAddress)}
//                             </span>
//                             <button
//                               onClick={() =>
//                                 copyToClipboard(
//                                   wallet.MWalletAddress,
//                                   "Address"
//                                 )
//                               }
//                               className="p-1 hover:bg-slate-100 rounded transition-colors"
//                               title="Copy address"
//                             >
//                               <FaCopy className="h-3.5 w-3.5 text-slate-500 hover:text-blue-600" />
//                             </button>
//                           </div>
//                         </div>
//                       </td>

//                       {/* Balance */}
//                       <td className="px-4 py-4">
//                         <div className="flex flex-col">
//                           <div
//                             className={`text-lg font-bold ${
//                               wallet.MWalletbalance > 0
//                                 ? "text-green-600"
//                                 : "text-slate-600"
//                             }`}
//                           >
//                             {formatBalance(wallet.MWalletbalance)}
//                           </div>
//                           <div className="text-xs text-slate-500">
//                             Available Balance
//                           </div>
//                         </div>
//                       </td>

//                       {/* Created Date */}
//                       <td className="px-4 py-4">
//                         <div className="flex flex-col">
//                           <div className="text-sm font-semibold text-slate-800">
//                             {wallet.createdAt
//                               ? new Date(wallet.createdAt).toLocaleDateString(
//                                   "en-US",
//                                   {
//                                     year: "numeric",
//                                     month: "short",
//                                     day: "numeric",
//                                   }
//                                 )
//                               : "-"}
//                           </div>
//                           <div className="text-xs text-slate-500">
//                             {wallet.createdAt
//                               ? new Date(wallet.createdAt).toLocaleTimeString(
//                                   "en-US",
//                                   {
//                                     hour: "2-digit",
//                                     minute: "2-digit",
//                                   }
//                                 )
//                               : ""}
//                           </div>
//                         </div>
//                       </td>
//                     </tr>
//                   ))}
//                 </tbody>
//               </table>
//             </div>
//           )}
//         </div>
//       </div>
//     </div>
//   );
// };

// export default MainWallet;

import React, { useState, useEffect } from "react";
import {
  FaWallet,
  FaKey,
  FaSpinner,
  FaSave,
  FaExclamationTriangle,
  FaCopy,
  FaEye,
  FaEyeSlash,
  FaPlus,
  FaChevronLeft,
  FaChevronRight,
} from "react-icons/fa";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";

const MainWallet = () => {
  const [formData, setFormData] = useState({
    mainWalletAddress: "",
    privateKey: "",
  });
  const [loading, setLoading] = useState(false);
  const [wallets, setWallets] = useState([]);
  const [loadingWallets, setLoadingWallets] = useState(false);
  const [showPrivateKeys, setShowPrivateKeys] = useState({});
  const [showAddWalletModal, setShowAddWalletModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [limit] = useState(10);

  // Fetch wallets on component mount
  useEffect(() => {
    fetchMainWallets();
  }, []);

  const fetchMainWallets = async () => {
    setLoadingWallets(true);
    try {
      const response = await subAdminAPI.getMainWallets();
      if (response && response.status === 200) {
        console.log("response.data.data", response.data.data);
        setWallets(response.data.data || []);
      }
    } catch (error) {
      console.log("Error fetching main wallets:", error);
      toast.error("Failed to fetch wallets");
    } finally {
      setLoadingWallets(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.mainWalletAddress || !formData.privateKey) {
      toast.error("Please fill in all fields");
      return;
    }

    setLoading(true);
    try {
      const response = await subAdminAPI.createMainWallet({
        MWalletAddress: formData.mainWalletAddress,
        privateKey: formData.privateKey,
      });

      if (response && response.status === 200) {
        toast.success("Main wallet added successfully!");
        setFormData({
          mainWalletAddress: "",
          privateKey: "",
        });
        setShowAddWalletModal(false); // Close modal after successful submission
        fetchMainWallets(); // Refresh the wallets list
      }
    } catch (error) {
      console.log("Error adding main wallet:", error);
      toast.error(error.response?.data?.message || "Failed to add main wallet");
    } finally {
      setLoading(false);
    }
  };

  const truncateAddress = (address) => {
    if (!address || address.length <= 10) return address;
    return `${address.substring(0, 6)}...${address.substring(
      address.length - 4
    )}`;
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard!`);
  };

  const togglePrivateKeyVisibility = (id) => {
    setShowPrivateKeys((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const formatBalance = (balance) => {
    return parseFloat(balance).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 8,
    });
  };

  // Pagination calculation
  const totalPages = Math.ceil(wallets.length / limit);
  const startIndex = (currentPage - 1) * limit;
  const endIndex = startIndex + limit;
  const paginatedWallets = wallets.slice(startIndex, endIndex);

  // Handle page change
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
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
                ? "bg-gradient-to-r from-blue-500 to-purple-600 text-white border-blue-600 shadow-lg"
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

  return (
    <div className="px-1 py-2 sm:px-2 sm:py-4 md:px-6 md:py-8 lg:px-10 lg:py-10">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex justify-between items-center">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl shadow-lg">
                <FaWallet className="h-6 w-6 text-white" />
              </div>
              <h1 className="text-3xl md:text-4xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                Main Wallet
              </h1>
            </div>
            <p className="text-slate-600 text-sm md:text-base">
              Configure and manage your main wallet details
            </p>
          </div>
          <button
            onClick={() => setShowAddWalletModal(true)}
            className="px-4 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl font-bold text-base transition-all duration-200 flex items-center justify-center gap-2 shadow-lg"
          >
            <FaPlus className="h-5 w-5" />
            Add Wallet
          </button>
        </div>

        {/* Main Wallets Table */}
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-lg border border-blue-200/60 p-6 md:p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
              <FaWallet className="h-6 w-6 text-blue-600" />
              Your Main Wallets
            </h2>
            <p className="text-slate-600 text-sm mt-1">
              List of all your configured main wallets with balances
            </p>
          </div>

          {loadingWallets ? (
            <div className="flex items-center justify-center py-12">
              <FaSpinner className="h-8 w-8 text-blue-600 animate-spin mr-3" />
              <span className="text-slate-600 font-medium">
                Loading wallets...
              </span>
            </div>
          ) : wallets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="p-4 bg-slate-100 rounded-full mb-4">
                <FaExclamationTriangle className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-600 mb-2">
                No wallets found
              </h3>
              <p className="text-slate-500 text-sm">
                Add your first main wallet using the "Add Wallet" button
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px]">
                  <thead>
                    <tr className="bg-gradient-to-r from-blue-50 to-purple-50/80 border-b border-blue-200/60">
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Wallet ID
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Wallet Address
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Balance
                      </th>
                      <th className="px-4 py-4 text-left text-sm font-bold text-blue-800 uppercase tracking-wider">
                        Created Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {paginatedWallets.map((wallet) => (
                    <tr
                      key={wallet._id}
                      className="hover:bg-blue-50/50 transition-all duration-200"
                    >
                      {/* Wallet ID */}
                      <td className="px-4 py-4">
                        <div className="flex items-center">
                          <div className="h-8 w-8 bg-gradient-to-r from-blue-500 to-purple-500 rounded-lg flex items-center justify-center mr-3">
                            <span className="text-white font-bold text-xs">
                              {wallet.MWalletNumber?.charAt(1) || "W"}
                            </span>
                          </div>
                          <div>
                            <div className="font-bold text-slate-800">
                              {wallet.MWalletNumber || "N/A"}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Wallet Address */}
                      <td className="px-4 py-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-800">
                              {truncateAddress(wallet.MWalletAddress)}
                            </span>
                            <button
                              onClick={() =>
                                copyToClipboard(
                                  wallet.MWalletAddress,
                                  "Address"
                                )
                              }
                              className="p-1 hover:bg-slate-100 rounded transition-colors"
                              title="Copy address"
                            >
                              <FaCopy className="h-3.5 w-3.5 text-slate-500 hover:text-blue-600" />
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* Balance */}
                      <td className="px-4 py-4">
                        <div className="flex flex-col">
                          <div
                            className={`text-lg font-bold ${
                              wallet.MWalletbalance > 0
                                ? "text-green-600"
                                : "text-slate-600"
                            }`}
                          >
                            {formatBalance(wallet.MWalletbalance)}
                          </div>
                          <div className="text-xs text-slate-500">
                            Available Balance
                          </div>
                        </div>
                      </td>

                      {/* Created Date */}
                      <td className="px-4 py-4">
                        <div className="flex flex-col">
                          <div className="text-sm font-semibold text-slate-800">
                            {wallet.createdAt
                              ? new Date(wallet.createdAt).toLocaleDateString(
                                  "en-US",
                                  {
                                    year: "numeric",
                                    month: "short",
                                    day: "numeric",
                                  }
                                )
                              : "-"}
                          </div>
                          <div className="text-xs text-slate-500">
                            {wallet.createdAt
                              ? new Date(wallet.createdAt).toLocaleTimeString(
                                  "en-US",
                                  {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }
                                )
                              : ""}
                          </div>
                        </div>
                      </td>
                    </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {wallets.length > 0 && renderPagination()}
            </>
          )}
        </div>
      </div>

      {/* Add Wallet Modal */}
      {showAddWalletModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                    <FaWallet className="h-6 w-6 text-blue-600" />
                    Add Main Wallet
                  </h2>
                  <p className="text-slate-600 text-sm mt-1">
                    Enter your main wallet address and private key
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Main Wallet Address */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    <FaWallet className="inline h-4 w-4 mr-2 text-blue-600" />
                    Main Wallet Address
                  </label>
                  <input
                    type="text"
                    name="mainWalletAddress"
                    value={formData.mainWalletAddress}
                    onChange={handleChange}
                    disabled={loading}
                    placeholder="Enter your main wallet address (e.g., 0x...)"
                    className="w-full px-4 py-3 bg-white/90 border-2 border-slate-200 rounded-xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-sm md:text-base font-medium disabled:opacity-50"
                  />
                </div>

                {/* Private Key */}
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-2">
                    <FaKey className="inline h-4 w-4 mr-2 text-purple-600" />
                    Private Key
                  </label>
                  <input
                    type="password"
                    name="privateKey"
                    value={formData.privateKey}
                    onChange={handleChange}
                    disabled={loading}
                    placeholder="Enter your private key (kept secure)"
                    className="w-full px-4 py-3 bg-white/90 border-2 border-slate-200 rounded-xl focus:ring-4 focus:ring-blue-500/30 focus:border-blue-500 hover:border-blue-300 transition-all duration-300 text-sm md:text-base font-medium disabled:opacity-50"
                  />
                </div>

                {/* Submit Button */}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddWalletModal(false)}
                    disabled={loading}
                    className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-100 text-slate-700 rounded-xl font-bold text-base transition-all duration-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:from-slate-400 disabled:to-slate-400 text-white rounded-xl font-bold text-base transition-all duration-200 flex items-center justify-center gap-2 shadow-lg"
                  >
                    {loading ? (
                      <>
                        <FaSpinner className="h-5 w-5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <FaSave className="h-5 w-5" />
                        Save Wallet
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MainWallet;
