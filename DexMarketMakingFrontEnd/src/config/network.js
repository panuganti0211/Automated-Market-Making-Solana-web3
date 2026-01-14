// src/config/network.js

import.meta.env;

export const NETWORK_CONFIG = {
  mainnet: {
    name: "mainnet-beta",
    rpcUrl: import.meta.env.VITE_MAINNET_RPC_URL,
    isTestnet: false,
  },
  devnet: {
    name: "devnet",
    rpcUrl: import.meta.env.VITE_DEVNET_RPC_URL,
    isTestnet: true,
  },
};

// Get current network from environment variable
export const CURRENT_NETWORK =
  import.meta.env.VITE_SOLANA_NETWORK === "mainnet" ? "mainnet" : "devnet";

export const NETWORK = NETWORK_CONFIG[CURRENT_NETWORK];

// Helper functions
export const isMainnet = () => CURRENT_NETWORK === "mainnet";
export const isDevnet = () => CURRENT_NETWORK === "devnet";
