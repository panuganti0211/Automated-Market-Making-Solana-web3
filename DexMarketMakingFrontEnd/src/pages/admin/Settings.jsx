import React, { useState, useEffect } from "react";
import { adminAPI, subAdminAPI } from "../../services/api";
import toast from 'react-hot-toast';
import { FaEdit } from 'react-icons/fa';

const AdminSettings = () => {
  const [botSettings, setBotSettings] = useState({
    slippage: '',
    thresholdPrice: '',
    botExpiryTime: '',
    walletResetThreshold: '',
  });
  const [settingsId, setSettingsId] = useState(null);
  
  const [symbolFormData, setSymbolFormData] = useState({
    symbol: "",
  });
  const [symbolLoading, setSymbolLoading] = useState(false);

  const handleBotSettingsChange = (e) => {
    setBotSettings({
      ...botSettings,
      [e.target.name]: e.target.value
    });
  };

  const handleSaveBotSettings = async () => {
    try {
        const requestData = {
          slippage: botSettings.slippage,
          thresholdPrice: botSettings.thresholdPrice,
          botExpiryTime: botSettings.botExpiryTime,
          walletResetThreshold: botSettings.walletResetThreshold,
        };
        
        // If settingsId exists, send it as updateId
        if (settingsId) {
          requestData.updateId = settingsId;
        }
        
        const response = await adminAPI.createAndUpdateBotSettings(requestData);
      if (response && response.status === 200) {
        toast.success(response.data.message || 'Bot settings saved successfully');
        // Refresh the settings after save
        fetchBotSettings();
      }
    } catch (error) {
      console.error('Error saving bot settings:', error);
      toast.error(error.response?.data?.message || 'Failed to save bot settings');
    }
  };

  const fetchBotSettings = async () => {
    try {
      const response = await adminAPI.getBotSettings();
      console.log('getBotSettings response:', response);
      
      if (response && response.status === 200) {
        const settingsArray = response.data.data;
        console.log('Settings array:', settingsArray);
        
        if (Array.isArray(settingsArray) && settingsArray.length > 0) {
          const activeSetting = settingsArray[0];
          console.log('Fetched bot settings:', activeSetting);
          console.log('botExpiryTime from API:', activeSetting.botExpiryTime);
          
          setBotSettings({
            slippage: activeSetting.slippage || '',
            thresholdPrice: activeSetting.thresholdPrice || '',
            botExpiryTime: activeSetting.botExpiryTime || '',
            walletResetThreshold: activeSetting.walletResetThreshold || '',
          });
          setSettingsId(activeSetting._id);
        }
      }
    } catch (error) {
      console.error('Error fetching bot settings:', error);
    }
  };

  const handleUpdateField = async (fieldName) => {
    if (!settingsId) {
      toast.error('Settings ID not found');
      return;
    }
    try {
      const updateData = {
        updateId: settingsId,
        slippage: botSettings.slippage,
        thresholdPrice: botSettings.thresholdPrice,
        botExpiryTime: botSettings.botExpiryTime,
        walletResetThreshold: botSettings.walletResetThreshold,
      };
    
      console.log('Sending update data:', updateData);
      const response = await adminAPI.createAndUpdateBotSettings(updateData);
      console.log('Update response:', response);
      
      if (response && response.status === 200) {
        toast.success(response.data.message || 'Updated successfully');
        
        // Update local state with the response data if available
        if (response.data.data) {
          const updatedData = response.data.data;
          setBotSettings({
            slippage: updatedData.slippage || botSettings.slippage,
            thresholdPrice: updatedData.thresholdPrice || botSettings.thresholdPrice,
            botExpiryTime: updatedData.botExpiryTime || botSettings.botExpiryTime,
            walletResetThreshold: updatedData.walletResetThreshold || botSettings.walletResetThreshold,
          });
          console.log('Updated bot settings with response data:', updatedData);
        } else {
          // Fallback: refetch from server after a small delay
          setTimeout(() => fetchBotSettings(), 500);
        }
      }
    } catch (error) {
      console.error('Error updating:', error);
      toast.error(error.response?.data?.message || 'Failed to update');
    }
  };

  const handleSymbolInputChange = (e) => {
    const { name, value } = e.target;
    setSymbolFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddSymbol = async (e) => {
    e.preventDefault();
    if (!symbolFormData.symbol.trim()) {
      toast.error("Please enter a symbol");
      return;
    }

    try {
      setSymbolLoading(true);
      const response = await subAdminAPI.addSymbol(symbolFormData);
      console.log("addSymbol response:", response);

      if (response && (response.status === 200 || response.status === 201)) {
        toast.success(response.data.message || "Symbol added successfully!");
        setSymbolFormData({
          symbol: "",
        });
      } else {
        toast.error("Failed to add symbol");
      }
    } catch (error) {
      console.error("Error adding symbol:", error);
      toast.error(error.response?.data?.message || "Error adding symbol");
    } finally {
      setSymbolLoading(false);
    }
  };

  useEffect(() => {
    fetchBotSettings();
  }, []);

  return (
    <div className="fade-in">
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold text-gray-800 mb-2">
          Settings (Admin)
        </h1>
        <p className="text-sm lg:text-base text-gray-600">
          Configure platform settings and preferences.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* Platform Settings */}
        {/* <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-6">
            Platform Settings
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Platform Name
              </label>
              <input
                type="text"
                className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200"
                placeholder="Enter platform name"
                defaultValue="My Admin Platform"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Admin Email
              </label>
              <input
                type="email"
                className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200"
                placeholder="Enter admin email"
                defaultValue="admin@example.com"
              />
            </div>
            <button className="w-full bg-green-500 text-white py-3 px-6 rounded-2xl hover:bg-green-600 transition-all duration-200 font-semibold">
              Save Settings
            </button>
          </div>
        </div> */}

        {/* <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-6">
            System Preferences
          </h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 border border-gray-100 rounded-xl">
              <span className="text-gray-700">User Registration</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  defaultChecked
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
              </label>
            </div>
            <div className="flex items-center justify-between p-3 border border-gray-100 rounded-xl">
              <span className="text-gray-700">Email Notifications</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  defaultChecked
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
              </label>
            </div>
            <div className="flex items-center justify-between p-3 border border-gray-100 rounded-xl">
              <span className="text-gray-700">Maintenance Mode</span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" className="sr-only peer" />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500"></div>
              </label>
            </div>
          </div>
        </div> */}

        {/* Bot Settings */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-6">
            Bot Settings
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Slippage (%) *
              </label>
              <div className="relative">
                <input
                  type="number"
                  name="slippage"
                  value={botSettings.slippage}
                  onChange={handleBotSettingsChange}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200"
                  placeholder="Enter slippage percentage"
                  step="0.01"
                  min="0"
                  max="100"
                />
                <button
                  onClick={() => handleUpdateField('slippage')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-blue-600 hover:text-blue-700"
                  title="Update"
                >
                  <FaEdit className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Threshold Price *
              </label>
              <div className="relative">
                <input
                  type="number"
                  name="thresholdPrice"
                  value={botSettings.thresholdPrice}
                  onChange={handleBotSettingsChange}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200"
                  placeholder="Enter threshold price"
                  step="0.00000001"
                  min="0"
                />
                <button
                  onClick={() => handleUpdateField('thresholdPrice')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-blue-600 hover:text-blue-700"
                  title="Update"
                >
                  <FaEdit className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Bot Expiry Time *
              </label>
              <div className="relative">
                <input
                  type="text"
                  name="botExpiryTime"
                  value={botSettings.botExpiryTime}
                  onChange={handleBotSettingsChange}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200"
                  placeholder="Enter bot expiry time"
                />
                <button
                  onClick={() => handleUpdateField('botExpiryTime')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-blue-600 hover:text-blue-700"
                  title="Update"
                >
                  <FaEdit className="h-4 w-4" />
                </button>
              </div>
            </div>
                        <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Wallet Reset Threshold *
              </label>
              <div className="relative">
                <input
                  type="text"
                  name="walletResetThreshold"
                  value={botSettings.walletResetThreshold}
                  onChange={handleBotSettingsChange}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-green-500/20 focus:border-green-500 transition-all duration-200"
                  placeholder="Enter wallet reset threshold"
                />
                <button
                  onClick={() => handleUpdateField('walletResetThreshold')}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-blue-600 hover:text-blue-700"
                  title="Update"
                >
                  <FaEdit className="h-4 w-4" />
                </button>
              </div>
            </div>
            <button 
              onClick={handleSaveBotSettings}
              className="w-full bg-green-500 text-white py-3 px-6 rounded-2xl hover:bg-green-600 transition-all duration-200 font-semibold"
            >
              Save Bot Settings
            </button>
          </div>
        </div>

        {/* Add Symbol */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 p-6">
          <h3 className="text-xl font-semibold text-gray-800 mb-6">
            Add Symbol
          </h3>
          <form onSubmit={handleAddSymbol} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Symbol
              </label>
              <input
                type="text"
                name="symbol"
                value={symbolFormData.symbol}
                onChange={handleSymbolInputChange}
                className="w-full px-4 py-3 border border-gray-300 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all duration-200"
                placeholder="e.g., BTCUSDT"
                required
                disabled={symbolLoading}
              />
            </div>
            <button
              type="submit"
              disabled={symbolLoading}
              className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white py-3 px-6 rounded-2xl transition-all duration-200 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {symbolLoading ? "Adding Symbol..." : "Add Symbol"}
            </button>
                      <p className="text-sm font-semibold text-gray-800 mb-6">
           Note: Whatever symbols you add here will be available in the binance.
          </p>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;
