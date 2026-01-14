const BASE_URL = import.meta.env.VITE_DEXMM_API_URL;
console.log("BASE_URL from APICONFIG:", BASE_URL);
const POOLS_BASE_URL = import.meta.env.VITE_DEXPOOL_API_URL;


const auth = `${BASE_URL}/api/auth`;
const main = `${BASE_URL}/api/main`;
const bot = `${BASE_URL}/api/bot`;
const swap = `${BASE_URL}/api/swap`;
const pools = `${POOLS_BASE_URL}/api/swap`;

export const API_CONFIG = {
  BASE_URL,

  // AUTHENTICATION
  SIGNUP: `${auth}/signup`,
  LOGIN: `${auth}/login`,
  VERIFY_LOGIN: `${auth}/verifyLogin`,
  LOGOUT: `${auth}/logout`,

  GET_USER_ACTIVITY: `${auth}/getUserActivity`,
  GET_USERS: `${auth}/getAdminsAndSubAdmins`,
  ASSIGN_PERMISSIONS: `${auth}/assignPermissions`,

  // ADMIN APIS
  CREATE_BOT_SETTINGS: `${main}/createBotSettings`,

  // SUB ADMIN APIS
  CREATE_MAIN_WALLET: `${main}/createAndUpdateMainWallet`,
  GET_MAIN_WALLETS: `${main}/getMainWallets`,
  ADD_NETWORK: `${main}/addNetwork`,
  GET_NETWORKS: `${main}/getNetworks`,
  ADD_SYMBOL: `${main}/addSymbol`,
  GET_SYMBOLS: `${main}/getSymbols`, //////////////////
  CREATE_TOKEN: `${main}/createToken`,
  GET_TOKENS: `${main}/getTokens`,
  ADD_LIQUIDITY_POOL: `${main}/addLiquidityPool`,
  GET_LIQUIDITY_POOLS: `${main}/getPools`,
  CREATE_WALLET_STRING: `${main}/createWalletString`,
  GENERATE_POOL_WALLETS: `${main}/generatePoolWallets`,
  UPDATE_WALLET_BALANCE: `${main}/updateWalletBalance`,
  RECONCILIATION: `${main}/reconcilation`,
  UPDATE_WALLET_STATUS: `${main}/updateWalletStatus`,
  GET_WALLET_INFO: `${main}/getWalletInfo`, ////////////////////////////
  GET_WALLET_BALANCE: `${bot}/getWalletBalance`,
  GET_TOKENS_WITH_POOLS: `${main}/getTokensWithPools`,

  // SWAP APIS
  GET_BALANCES: `${swap}/getBalances`,
  REBALANCE_WALLETS_SCRIPT: `${swap}/rebalanceWalletsScript`,
  BOT_DEACTIVATE: `${bot}/botDeactivate`,
  ADD_WALLET: `${pools}/addOrUpdateWallet`,
  GET_WALLETS: `${pools}/getWallets`,
  GET_HARVESTED_POOLS: `${pools}/getharvestedPools`,
  GET_REBACKS: `${pools}/getRebacks`,
  GET_DEPOSIT_HISTORY: `${pools}/getdeposithistory`,
  GET_WALLET_POOL_DETAILS: `${pools}/getWalletPoolDetails`,

  // BOT APIS
  CREATE_BOT: `${bot}/createSwapBot`, //////////////////////
  GET_SWAP_BOTS: `${bot}/getSwapBots`, ////////////////////
  CREATE_UPDATEBOT_SETTINGS: `${bot}/createAndUpdateSettings`,
  GET_BOT_SETTINGS: `${bot}/getBotSettings`,
};
