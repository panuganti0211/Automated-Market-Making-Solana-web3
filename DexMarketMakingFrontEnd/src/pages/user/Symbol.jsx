import { useEffect, useState } from "react";
import { FaPlus, FaSearch, FaTimes } from "react-icons/fa";
import { subAdminAPI } from "../../services/api";
import toast from "react-hot-toast";

const AddSymbolModal = ({ isOpen, onClose, onAddSymbol }) => {
  const [formData, setFormData] = useState({
    symbol: "",
  });

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (formData.symbol.trim()) {
      onAddSymbol(formData);
      setFormData({
        symbol: "",
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
        {/* Modal Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-900">Add New Symbol</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <FaTimes size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Symbol
            </label>
            <input
              type="text"
              name="symbol"
              value={formData.symbol}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
              placeholder="e.g., BTCUSDT"
              required
            />
          </div>

          {/* Modal Footer */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-800 font-semibold py-3 rounded-xl transition-colors duration-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 rounded-xl transition-all duration-200"
            >
              Add Symbol
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Symbol = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [symbols, setSymbols] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleAddSymbol = async (symbolData) => {
    try {
      setLoading(true);
      const response = await subAdminAPI.addSymbol(symbolData);
      console.log("addSymbol response:", response);

      if (response && (response.status === 200 || response.status === 201)) {
        toast.success(response.data.message || "Symbol added successfully!");
        setIsModalOpen(false);
        fetchSymbols();
      } else {
        toast.error("Failed to add symbol");
      }
    } catch (error) {
      console.error("Error adding symbol:", error);
      toast.error(error.response?.data?.message || "Error adding symbol");
    } finally {
      setLoading(false);
    }
  };

  const fetchSymbols = async () => {
    try {
      setLoading(true);
      const response = await subAdminAPI.getSymbols();
      console.log("Full response:", response);
      console.log("getSymbols response data:", response.data);
      const symbolsData = response.data.data || response.data || [];
      console.log("Symbols to set:", symbolsData);
      if (response && response.status === 200) {
        setSymbols(Array.isArray(symbolsData) ? symbolsData : []);
      } else {
        setSymbols([]);
      }
    } catch (error) {
      console.error("Error fetching symbols:", error);
      toast.error("Error fetching symbols");
      setSymbols([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSymbols();
  }, []);

  const filteredSymbols = symbols.filter((symbol) =>
    (symbol.Symbol || symbol.symbol)?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-cyan-50 py-8 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header with Search and Add Symbol Button */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">Symbols</h1>
            <p className="text-gray-600">Manage your trading symbols</p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Search symbols..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors bg-white shadow-sm"
              />
            </div>

            {/* Add Symbol Button */}
            <button
              onClick={() => setIsModalOpen(true)}
              disabled={loading}
              className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 flex items-center gap-2 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FaPlus className="text-sm" />
              {loading ? "Adding..." : "Add Symbol"}
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && symbols.length === 0 && (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="text-gray-600 mt-4">Loading symbols...</p>
          </div>
        )}

        {/* Symbols Grid */}
        {!loading && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
            {filteredSymbols.map((symbol) => (
              <div
                key={symbol._id}
                className="bg-white rounded-2xl shadow-lg p-6 flex items-center justify-center border border-gray-100 hover:shadow-2xl hover:scale-105 transition-all duration-300 cursor-pointer group min-h-32"
              >
                <div className="flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-transparent bg-gradient-to-br from-blue-600 via-cyan-600 to-blue-700 bg-clip-text">
                    {symbol.Symbol || symbol.symbol || "N/A"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* No Results Message */}
        {!loading && filteredSymbols.length === 0 && (
          <div className="text-center py-12">
            <div className="text-gray-400 text-6xl mb-4">🔍</div>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">
              {symbols.length === 0 ? "No symbols found" : "No matching symbols"}
            </h3>
            <p className="text-gray-500">
              {searchQuery
                ? "Try adjusting your search terms"
                : "Add your first symbol to get started"}
            </p>
          </div>
        )}
      </div>

      {/* Add Symbol Modal */}
      <AddSymbolModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddSymbol={handleAddSymbol}
      />
    </div>
  );
};

export default Symbol;
