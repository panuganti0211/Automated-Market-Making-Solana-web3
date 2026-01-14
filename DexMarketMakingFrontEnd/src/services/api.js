import axios from "axios";
import { API_CONFIG } from "./ApiConfig";

// Create axios instance
const api = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "x-api-key": import.meta.env.VITE_API_KEY,
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("authToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("authToken");
      localStorage.removeItem("userData");
      // Use window.location only if not already on login page
      if (!window.location.pathname.includes("/login")) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

// Auth API functions
export const authAPI = {
  login: (email, password) => {
    return api.post(API_CONFIG.LOGIN, { email, password });
  },

  verifyLogin: (otp, tempToken) => {
    return api.post(API_CONFIG.VERIFY_LOGIN, { otp, tempToken });
  },

  signup: (userData) => {
    return api.post(API_CONFIG.SIGNUP, userData);
  },

  logout: () => {
    return api.post(API_CONFIG.LOGOUT);
  },

  getUserActivity: ({ userId, type, page = 1, limit = 10 } = {}) => {
    const params = {};
    if (userId) params.userId = userId;
    if (type) params.type = type;
    params.page = page;
    params.limit = limit;
    return api.get(API_CONFIG.GET_USER_ACTIVITY, { params });
  },

  getUsers: ({ page, limit, name, type } = {}) => {
    const params = {};
    if (page) params.page = page;
    if (limit) params.limit = limit;
    if (name) params.name = name;
    if (type) params.type = type;
    return api.get(API_CONFIG.GET_USERS, { params });
  },

  assignPermissions: (userId, permissions) => {
    return api.post(API_CONFIG.ASSIGN_PERMISSIONS, { userId, permissions });
  },
};

// Admin API functions
export const adminAPI = {
  createSingleBot: (data) => {
    return api.post(API_CONFIG.CREATE_BOT, data);
  },

  getSwapBots: () => {
    return api.get(API_CONFIG.GET_SWAP_BOTS);
  },

  createAndUpdateBotSettings: (data) => {
    return api.post(API_CONFIG.CREATE_UPDATEBOT_SETTINGS, data);
  },

  getBotSettings: () => {
    return api.get(API_CONFIG.GET_BOT_SETTINGS);
  },
};

// User API functions
export const subAdminAPI = {
  createMainWallet: (walletData) => {
    return api.post(API_CONFIG.CREATE_MAIN_WALLET, walletData);
  },
  getMainWallets: ({ MWalletNumber } = {}) => {
    const params = {};
    if (MWalletNumber) params.MWalletNumber = MWalletNumber;
    return api.get(API_CONFIG.GET_MAIN_WALLETS, { params });
  },

  addNetwork: (networkData) => {
    return api.post(API_CONFIG.ADD_NETWORK, networkData);
  },
  getNetworks: ({ networkId, status } = {}) => {
    const params = {};
    if (networkId) params.networkId = networkId;
    if (status !== undefined) params.status = status;
    return api.get(API_CONFIG.GET_NETWORKS, { params });
  },

  addSymbol: (symbolData) => {
    return api.post(API_CONFIG.ADD_SYMBOL, symbolData);
  },
  getSymbols: ({ symbol } = {}) => {
    const params = {};
    if (symbol) params.symbol = symbol;
    return api.get(API_CONFIG.GET_SYMBOLS, { params });
  },

  createToken: (tokenData) => {
    return api.post(API_CONFIG.CREATE_TOKEN, tokenData);
  },
  getTokens: ({
    tokenAddress,
    tokenNumber,
    MWalletNumber,
    page = 1,
    limit = 10,
  } = {}) => {
    const params = {};
    if (tokenAddress) params.tokenAddress = tokenAddress;
    if (tokenNumber) params.tokenNumber = tokenNumber;
    if (MWalletNumber) params.MWalletNumber = MWalletNumber;
    params.page = page;
    params.limit = limit;
    return api.get(API_CONFIG.GET_TOKENS, { params });
  },
  addLiquidityPool: (poolData) => {
    return api.post(API_CONFIG.ADD_LIQUIDITY_POOL, poolData);
  },
  getLiquidityPools: ({
    poolId,
    tokenId,
    poolType,
    tokenNumber,
    poolNumber,
    status,
    page = 1,
    limit = 10,
  } = {}) => {
    const params = {};
    if (poolId) params.poolId = poolId;
    if (tokenId) params.tokenId = tokenId;
    if (poolType) params.poolType = poolType;
    if (tokenNumber) params.tokenNumber = tokenNumber;
    if (poolNumber) params.poolNumber = poolNumber;
    if (status !== undefined) params.status = status;
    params.page = page;
    params.limit = limit;
    return api.get(API_CONFIG.GET_LIQUIDITY_POOLS, { params });
  },

  createWalletString: (data) => {
    return api.post(API_CONFIG.CREATE_WALLET_STRING, data);
  },

  generatePoolWallets: (data) => {
    return api.post(API_CONFIG.GENERATE_POOL_WALLETS, data);
  },
  updateWalletBalance: (data) => {
    return api.put(API_CONFIG.UPDATE_WALLET_BALANCE, data);
  },
  reconciliation: ({ page = 1, limit = 10 } = {}) => {
    const params = {};
    if (page) params.page = page;
    if (limit) params.limit = limit;
    return api.get(API_CONFIG.RECONCILIATION, { params });
  },
  getWalletInfo: ({
    walletId,
    walletString,
    page = 1,
    limit = 10,
    status,
  } = {}) => {
    const params = {};
    if (walletString) params.walletString = walletString;
    else if (walletId) params.walletId = walletId;
    if (status !== undefined) params.status = status;
    params.page = page;
    params.limit = limit;
    return api.get(API_CONFIG.GET_WALLET_INFO, { params });
  },

  rebalanceWalletsScript: (rebalanceData) => {
    return api.post(API_CONFIG.REBALANCE_WALLETS_SCRIPT, { rebalanceData });
  },

  getWalletBalance: (data) => {
    console.log("➡️ Sending Wallet Balance Request To Backend:", data);
    return api.post(API_CONFIG.GET_WALLET_BALANCE, data);
  },

  getWalleteInfo: (params = {}) => {
    return api.get(API_CONFIG.GET_WALLET_INFO, { params });
  },

  getBalances: (walletIds = []) => {
    const params = {};
    if (walletIds.length > 0) {
      params.walletId = walletIds.join(",");
    }
    return api.get(API_CONFIG.GET_BALANCES, { params });
  },

  // updateWalletStatus: (walletIds) => {
  //   return api.post(API_CONFIG.UPDATE_WALLET_STATUS, { walletIds });
  // },

  updateWalletStatus: (walletIds) => {
    return api.post(API_CONFIG.UPDATE_WALLET_STATUS, {
      walletIds: walletIds, // 👈 explicit object
    });
  },

  getTokensWithPools: ({
    tokenAddress,
    tokenNumber,
    page = 1,
    limit = 10,
  } = {}) => {
    const params = {};
    if (tokenAddress) params.tokenAddress = tokenAddress;
    if (tokenNumber) params.tokenNumber = tokenNumber;
    params.page = page;
    params.limit = limit;
    return api.get(API_CONFIG.GET_TOKENS_WITH_POOLS, { params });
  },
  botDeactivate: (walletIds = []) => {
    return api.post(API_CONFIG.BOT_DEACTIVATE, {
      walletIds,
    });
  },

  addWallet: (walletData) => {
    return api.post(API_CONFIG.ADD_WALLET, walletData);
  },

  updateWalletStatus: (walletId, status) => {
    return api.post(API_CONFIG.ADD_WALLET, { _id: walletId, status });
  },

  getWallets: ({ walletAddress, page = 1, limit = 10 } = {}) => {
    const params = {};
    if (walletAddress) params.walletAddress = walletAddress;
    params.page = page;
    params.limit = limit;
    return api.get(API_CONFIG.GET_WALLETS, { params });
  },

  getHarvestedPools: ({ walletAddress, page = 1, limit = 10 } = {}) => {
    const params = {};
    if (walletAddress) params.walletAddress = walletAddress;
    if (page) params.page = page;
    if (limit) params.limit = limit;
    return api.get(API_CONFIG.GET_HARVESTED_POOLS, { params });
  },

  getRebacks: ({ walletAddress, page = 1, limit = 10 } = {}) => {
    const params = {};
    if (walletAddress) params.walletAddress = walletAddress;
    if (page) params.page = page;
    if (limit) params.limit = limit;
    return api.get(API_CONFIG.GET_REBACKS, { params });
  },

  getDepositHistory: ({ walletAddress, page = 1, limit = 10 } = {}) => {
    const params = {};
    if (walletAddress) params.walletAddress = walletAddress;
    if (page) params.page = page;
    if (limit) params.limit = limit;
    return api.get(API_CONFIG.GET_DEPOSIT_HISTORY, { params });
  },

  getWalletPoolDetails: (walletAddress) => {
    return api.get(API_CONFIG.GET_WALLET_POOL_DETAILS, {
      params: { walletAddress },
    });
  },
};

export default api;
