// src/pages/user/Network.jsx
import { useEffect, useState, useRef } from "react";
import { FaPlus, FaSearch, FaTimes, FaChevronDown } from "react-icons/fa";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";

const StatusDropdown = ({ value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const options = [
    { value: "all", label: "All" },
    { value: "active", label: "Active" },
    { value: "inactive", label: "Inactive" },
  ];

  const selectedLabel = options.find(opt => opt.value === value)?.label || "All";

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative w-full sm:w-32" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-3 border-2 border-blue-500 rounded-xl font-semibold bg-white text-gray-700 hover:bg-gray-50 focus:ring-2 focus:ring-blue-500 transition-all shadow-sm flex items-center justify-between gap-2"
      >
        <span className="truncate">{selectedLabel}</span>
        <FaChevronDown size={14} className={`transition-transform flex-shrink-0 ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-300 rounded-xl shadow-xl z-20 overflow-hidden">
          {options.map((option) => (
            <button
              key={option.value}
              onClick={() => {
                onChange(option.value);
                setIsOpen(false);
              }}
              className={`w-full text-left px-4 py-3 font-semibold transition-all whitespace-nowrap ${
                value === option.value
                  ? "bg-gradient-to-r from-blue-600 to-cyan-600 text-white"
                  : "text-gray-700 hover:bg-gray-100"
              } ${option.value === "all" ? "rounded-t-xl" : ""} ${option.value === "inactive" ? "rounded-b-xl" : ""}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// Modal Component for Adding Network
const AddNetworkModal = ({ isOpen, onClose, onAddNetwork }) => {
  const [formData, setFormData] = useState({
    chainId: "",
    address: "",
    status: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "status" ? value === "true" : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!formData.chainId.trim()) {
      return;
    }
    setIsSubmitting(true);
    try {
      await onAddNetwork(formData);
      setFormData({
        chainId: "",
        address: "",
        status: true,
      });
    } catch (error) {
      console.error("Error:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setFormData({
      chainId: "",
      address: "",
      status: true,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        {/* Modal Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Add New Network</h2>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <FaTimes size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Network Name
            </label>
            <input
              type="text"
              name="chainId"
              value={formData.chainId}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              placeholder="e.g., base, solana, ethereum"
              required
            />
          </div>

          {/* <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Status
            </label>
            <select
              name="status"
              value={formData.status}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              required
            >
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div> */}
{/* 
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Network Address
            </label>
            <input
              type="text"
              name="address"
              value={formData.address}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              placeholder="0x4200000000000000000000000000000000000006"
              required
            />
          </div> */}

          {/* Modal Footer */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-800 font-semibold py-3 rounded-xl transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !formData.chainId.trim()}
              className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 rounded-xl transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:from-blue-600 disabled:hover:to-cyan-600"
            >
              {isSubmitting ? "Adding..." : "Add Network"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Network = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [networks, setNetworks] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleAddNetwork = async (networkData) => {
    try {
      setLoading(true);
      const response = await subAdminAPI.addNetwork(networkData);
      console.log("addNetwork response:", response);

      if (response && response.status === 201) {
        toast.success(response.data.message || "Network added successfully!");
        setIsModalOpen(false); // Close modal on success
        fetchNetworks(); // Refresh the networks list
      } else {
        toast.error("Failed to add network");
      }
    } catch (error) {
      console.error("Error adding network:", error);
      toast.error(error.response?.data?.message || "Error adding network");
    } finally {
      setLoading(false);
    }
  };

  const fetchNetworks = async () => {
    try {
      setLoading(true);
      let params = {};
      if (filterStatus === "active") {
        params.status = true;
      } else if (filterStatus === "inactive") {
        params.status = false;
      }
      const response = await subAdminAPI.getNetworks(params);
      console.log("getNetworks response:", response.data.data);
      if (response && response.status === 200) {
        setNetworks(response.data.data || []);
      } else {
        setNetworks([]);
      }
    } catch (error) {
      console.error("Error fetching networks:", error);
      toast.error("Error fetching networks");
      setNetworks([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNetworks();
  }, [filterStatus]);

  // Filter networks based on search query (status filtering is handled by API)
  const filteredNetworks = networks.filter((network) =>
    network.chainId.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-cyan-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header with Search and Add Network Button */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Networks</h1>
            <p className="text-gray-600">Manage your blockchain networks</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search networks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors bg-white shadow-sm"
              />
            </div>

            {/* Status Filter Dropdown */}
            <StatusDropdown value={filterStatus} onChange={setFilterStatus} />

            {/* Add Network Button */}
            <button
              onClick={() => setIsModalOpen(true)}
              disabled={loading}
              className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 flex items-center gap-2 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FaPlus className="text-sm" />
              {loading ? "Adding..." : "Add Network"}
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && networks.length === 0 && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="text-gray-600 mt-4">Loading networks...</p>
          </div>
        )}

        {/* Networks Grid - Simple logo and name only */}
        {!loading && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-5 gap-6">
            {filteredNetworks.map((network) => (
              <div
                key={network.id || network._id}
                className="bg-white rounded-2xl shadow-lg p-5 flex flex-col items-center justify-center border border-gray-100 hover:shadow-2xl transition-all duration-300 cursor-pointer group"
              >
                {/* ✅ Attractive Symbol Display */}
                <div className="w-20 h-20 rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-all duration-300">
                  <span className="text-3xl font-bold text-transparent bg-gradient-to-br from-blue-600 via-cyan-600 to-blue-700 bg-clip-text">
                    {network.chainId?.substring(0, 3).toUpperCase()}
                  </span>
                </div>

                {/* ✅ Name Centered */}
                <h3 className="text-lg font-semibold text-gray-800 capitalize">
                  {network.chainId}
                </h3>

                {/* ✅ Status Field */}
                <div className="mt-3 flex items-center gap-2">
                  <span className={`flex h-2.5 w-2.5 rounded-full ${network.status ? "bg-green-500" : "bg-red-500"}`}></span>
                  <span className="text-sm text-gray-600 capitalize">
                    {network.status ? "Active" : "Inactive"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* No Results Message */}
        {!loading && filteredNetworks.length === 0 && (
          <div className="text-center py-12">
            <div className="text-gray-400 text-6xl mb-4">🔍</div>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">
              {networks.length === 0
                ? "No networks found"
                : "No matching networks"}
            </h3>
            <p className="text-gray-500">
              {searchQuery
                ? "Try adjusting your search terms"
                : "Add your first network to get started"}
            </p>
          </div>
        )}
      </div>

      {/* Add Network Modal */}
      <AddNetworkModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddNetwork={handleAddNetwork}
      />
    </div>
  );
};

export default Network;
