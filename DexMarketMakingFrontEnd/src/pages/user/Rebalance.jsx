// src/pages/user/Rebalance.jsx
import { useState, useEffect, useMemo } from "react";
import {
  FaSync,
  FaShieldAlt,
  FaFilter,
  FaInfoCircle,
  FaRocket,
} from "react-icons/fa";
import toast from "react-hot-toast";
import axios from "axios";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import {
  buildTransferTransaction,
  getSOLBalance,
  getTokenBalanceByMint,
  requestAirdrop,
  getNetworkInfo,
  buildSOLTransferTransaction,
} from "../../utils/solana";
import { isDevnet, isMainnet } from "../../config/network";
import { subAdminAPI, adminAPI } from "../../services/api";

const formatNumber = (value) => {
  if (!value) return value;
  const str = String(value);
  const numStr = str.replace(/[$,]/g, "");
  const num = parseFloat(numStr);

  if (isNaN(num)) return value;

  const prefix = str.includes("$") ? "$" : "";

  if (num >= 1e9) {
    return `${prefix}${(num / 1e9).toFixed(2)}B`;
  } else if (num >= 1e6) {
    return `${prefix}${(num / 1e6).toFixed(2)}M`;
  } else if (num >= 1e3) {
    return `${prefix}${(num / 1e3).toFixed(2)}K`;
  }

  return value;
};

const calculateTokenPairData = (position, walletMeta) => {
  console.log(
    "Calculating token pair data for position:",
    position,
    walletMeta
  );
  const tokens = position.tokens || [];
  const native = position.native || null;

  if (!tokens || tokens.length === 0) return null;

  let tokenA = null;
  let tokenB = null;

  // CASE 1: TWO TOKENS
  if (tokens.length > 1) {
    let tA = null;
    let tB = null;

    if (walletMeta?.tokenAddress) {
      const matched = tokens.find(
        (t) => t.token_address === walletMeta.tokenAddress
      );

      const other = tokens.find(
        (t) => t.token_address !== walletMeta.tokenAddress
      );

      if (matched && other) {
        tB = matched;
        tA = other;
      }
    }

    // fallback if matching doesn't work
    if (!tA || !tB) {
      tA = tokens[1];
      tB = tokens[0];
    }

    tokenA = { ...mapToken(tA) };
    tokenB = { ...mapToken(tB) };
  }

  // CASE 2: ONE TOKEN + NATIVE SOL
  else if (tokens.length === 1 && native) {
    const t0 = tokens[0];

    tokenA = {
      symbol: "WSOL",
      price: 0,
      value: 0,
      amount: 0,
      token_decimals: native.token_decimals || 9,
      token_icon: native.token_icon || "",
      token_address: "So11111111111111111111111111111111111111112",
    };

    tokenB = { ...mapToken(t0) };
  }

  if (!tokenA || !tokenB) return null;

  // Rebalance calculation
  const valueDifference = Math.abs(tokenA.value - tokenB.value);
  const smallerToken = tokenA.value < tokenB.value ? tokenA : tokenB;
  const requiredTokens =
    smallerToken.price > 0 ? valueDifference / smallerToken.price : 0;

  return {
    pairSymbol: `${tokenA.symbol}-${tokenB.symbol}`,
    token1Value: tokenA.value,
    token2Value: tokenB.value,
    rebalanceToken: smallerToken.symbol,
    tokenPrice: smallerToken.price,
    valueDifference,
    requiredTokens: `${requiredTokens.toFixed(4)} ${smallerToken.symbol}`,
    rawRequiredTokens: requiredTokens,
    tokenIcon: smallerToken.token_icon,
    tokenDecimals: smallerToken.token_decimals,
    tokenAddress: smallerToken.token_address,
  };
};

// Helper
const mapToken = (t) => ({
  symbol: t.token_symbol,
  price: t.token_price || 0,
  value: t.value || 0,
  amount: t.balance || 0,
  token_decimals: t.token_decimals,
  token_icon: t.token_icon,
  token_address: t.token_address,
});

const calculatePositionDifferences = (
  position,
  walletMeta,
  finalBlanceData,
  solPriceUSD,
  swapBots
) => {
  console.log("Calculating differences for position:", position);
  console.log("Wallet Meta:", walletMeta);
  console.log(
    "finalBlanceData inside calculatePositionDifferences:",
    finalBlanceData
  );
  const matchedBalance = finalBlanceData.find(
    (item) => item.swapString === walletMeta?.walletId
  );

  console.log("matchedBalance:", matchedBalance);

  const prevBalanceData = matchedBalance ? [matchedBalance] : [];

  const solDiff =
    (position.native?.value || 0) - (prevBalanceData[0]?.solValueUSD ?? 0);

  const tokenADiff =
    walletMeta?.poolMintAAddress === prevBalanceData[0]?.mintA
      ? (position.calculations.token1Value || 0) -
        (prevBalanceData[0]?.mintAValueUSD ?? 0)
      : 0;

  const tokenBDiff =
    walletMeta?.tokenAddress === prevBalanceData[0]?.mintB
      ? (position.calculations.token2Value || 0) -
        (prevBalanceData[0]?.mintBValueUSD ?? 0)
      : 0;

  const swapType = matchedBalance?.swapType;
  // ||
  // swapBots.find((b) => b.swapString === walletMeta?.walletId)?.swapType ||
  // "single";

  const totalDiff =
    swapType === "bundle"
      ? (tokenADiff < 0 ? tokenADiff : 0) + (tokenBDiff < 0 ? tokenBDiff : 0)
      : (solDiff < 0 ? solDiff : 0) +
        (tokenADiff < 0 ? tokenADiff : 0) +
        (tokenBDiff < 0 ? tokenBDiff : 0);

  const totalDiffInSol =
    solPriceUSD && isFinite(solPriceUSD) && solPriceUSD !== 0
      ? totalDiff / solPriceUSD
      : null;

  return {
    solDiff,
    tokenADiff,
    tokenBDiff,
    swapType,
    totalDiff,
    totalDiffInSol,
    matchedBalance,
  };
};

const Rebalance = () => {
  const { connection } = useConnection();
  const { publicKey, sendTransaction, connected } = useWallet();

  const [loading, setLoading] = useState(false);
  const [selectedPositions, setSelectedPositions] = useState([]);

  const [calculatedPositions, setCalculatedPositions] = useState([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [amountInputs, setAmountInputs] = useState({});
  const [processing, setProcessing] = useState(false);
  const [balance, setBalance] = useState(0);
  const [tokenBalance, setTokenBalance] = useState(0); // Single token balance instead of object
  const [airdropping, setAirdropping] = useState(false);
  const [solPriceUSD, setSolPriceUSD] = useState(null);
  const [solLoading, setSolLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalWallets, setTotalWallets] = useState(0);
  const [pageLimit, setPageLimit] = useState(10);

  const [walletAddressList, setWalletAddressList] = useState([]);
  const [finalBlanceData, setFinalBalanceData] = useState([]);
  const [swapBots, setSwapBots] = useState([]);

  console.log("finalBlanceData ::", finalBlanceData);

  const networkInfo = getNetworkInfo();

  const VALUE_DIFFERENCE_THRESHOLD = 0.0001; // $1 threshold

  // Only include tokens in filter if at least one position for that token has valueDifference >= threshold
  let tokensFilterRef = Array.from(
    new Set(
      calculatedPositions
        .filter(
          (pos) =>
            pos.calculations.valueDifference >= VALUE_DIFFERENCE_THRESHOLD
        )
        .map((pos) => pos.calculations.rebalanceToken)
    )
  ).filter(Boolean);

  if (tokensFilterRef.includes("ALL")) {
    tokensFilterRef = ["ALL", ...tokensFilterRef.filter((t) => t !== "ALL")];
  } else if (tokensFilterRef.length > 0) {
    tokensFilterRef = ["ALL", ...tokensFilterRef];
  }
  const [tokenFilter, setTokenFilter] = useState("ALL");

  useEffect(() => {
    if (tokensFilterRef.includes("ALL")) {
      setTokenFilter("ALL");
    } else if (tokensFilterRef.length > 0) {
      setTokenFilter(tokensFilterRef[0]);
    }
  }, [calculatedPositions.length]);

  const fetchSwapBots = async () => {
    try {
      const response = await adminAPI.getSwapBots();
      console.log(" Swap Bots Response:", response);
      if (response && response.data && response.data.bots) {
        setSwapBots(response.data.bots);
      }
    } catch (error) {
      console.error("Error fetching swap bots:", error);
    }
  };

  // Fetch SOL price from Dexscreener
  const fetchSolPrice = async () => {
    setSolLoading(true);
    try {
      const { data } = await axios.get(
        "https://api.dexscreener.com/tokens/v1/solana/So11111111111111111111111111111111111111112"
      );

      if (!Array.isArray(data) || data.length === 0) {
        throw new Error("No SOL data found on Dexscreener");
      }

      const price = parseFloat(data[0].priceUsd);
      if (!isFinite(price)) {
        throw new Error("Invalid SOL price from Dexscreener");
      }

      setSolPriceUSD(price);
    } catch (error) {
      console.error("Error fetching SOL price:", error);
    } finally {
      setSolLoading(false);
    }
  };

  useEffect(() => {
    fetchSolPrice();
    fetchSwapBots();
    const intervalId = setInterval(fetchSolPrice, 30000); // refresh every 30s
    return () => clearInterval(intervalId);
  }, []);

  // Update wallet balances - now using dynamic token data
  const updateBalances = async () => {
    if (!publicKey) return;

    try {
      const solBalance = await getSOLBalance(connection, publicKey);
      setBalance(solBalance);

      // Get the current token balance for the filtered token
      if (tokenFilter !== "SOL") {
        // Find the mint address for the current token filter
        const positionWithToken = calculatedPositions.find(
          (pos) => pos.calculations.rebalanceToken === tokenFilter
        );

        if (positionWithToken && positionWithToken.calculations.tokenAddress) {
          const tokenBalanceValue = await getTokenBalanceByMint(
            connection,
            publicKey,
            positionWithToken.calculations.tokenAddress
          );
          setTokenBalance(tokenBalanceValue);
        } else {
          setTokenBalance(0);
        }
      } else {
        // For SOL, we already have the balance in the solBalance state
        setTokenBalance(solBalance);
      }
    } catch (error) {
      console.error("Error updating balances:", error);
    }
  };

  useEffect(() => {
    updateBalances();
  }, [publicKey, connection, tokenFilter, calculatedPositions]);

  const fetchGetWalletInfo = async (page = 1) => {
    try {
      const response = await subAdminAPI.getWalleteInfo({
        page,
        limit: pageLimit,
        status: 2,
      });
      console.log(" Backend Wallet List Response:", response);
      if (response && response.status === 200) {
        // const walletList = response.data.data || [];
        // console.log(` Total wallets fetched: ${walletList.length}`);
        // const filteredWalletList = walletList.filter(wallet => wallet.status === 2);
        // console.log(`Filtered wallets (status=2): ${filteredWalletList.length}`);
        setWalletAddressList(response.data.data);

        if (response.data.pagination) {
          // console.log(`Pagination - Page: ${response.data.pagination.currentPage}/${response.data.pagination.totalPages}, Total: ${response.data.pagination.totalWallets}`);
          setTotalWallets(response.data.pagination.totalWallets);
          setTotalPages(response.data.pagination.totalPages);
          setCurrentPage(response.data.pagination.currentPage);
          setPageLimit(response.data.pagination.pageLimit);
        }
      }
    } catch (error) {
      console.error("Error fetching getWalleteInfo:", error);
      return null;
    }
  };

  useEffect(() => {
    fetchGetWalletInfo(currentPage);
  }, []);

  const fetchGetbalances = async () => {
    try {
      console.log(
        "Fetching Balances for Wallet Address List:",
        walletAddressList
      );
      const walletIds = walletAddressList.map((wallet) => wallet.walletId);
      console.log(" Wallet IDs to fetch balances for:", walletIds);
      const response = await subAdminAPI.getBalances(walletIds);
      console.log(" Fetching Balances for Wallet IDs:", response);

      if (response?.data?.data) {
        console.log("Balance Reports Response:", response.data.data);
        setFinalBalanceData(response.data.data);
      }
    } catch (error) {
      console.error("Error fetching getBalances:", error);
    }
  };

  useEffect(() => {
    if (walletAddressList.length > 0) {
      fetchGetbalances();
    }
    // console.log(walletAddressList.length, "walletAddressList.length");
  }, [walletAddressList]);

  useEffect(() => {
    fetchGetbalances();
  }, []);

  // Build address array from API wallet list
  const dynamicWalletAddressArray = walletAddressList.map(
    (item) => item.address
  );

  useEffect(() => {
    // console.log("Dynamic Wallet Address Array:", dynamicWalletAddressArray);
  }, [walletAddressList]);

  const fetchLiveWalletInfo = async () => {
    try {
      const results = await Promise.all(
        dynamicWalletAddressArray.map(async (walletAddress) => {
          try {
            const response = await axios.get(
              "https://pro-api.solscan.io/v2.0/account/portfolio",
              {
                params: { address: walletAddress },
                headers: {
                  token: import.meta.env.VITE_SOLANA_API_KEY,
                },
              }
            );

            const data = response.data.data;

            const native = {
              token_name: data?.native_balance?.token_name,
              token_symbol: data?.native_balance?.token_symbol || "",
              token_icon: data?.native_balance?.token_icon || "",
              token_price: data?.native_balance?.token_price || 0,
              token_decimals: data?.native_balance?.token_decimals || 9,
              balance: data?.native_balance?.balance || 0,
              amount: data?.native_balance?.amount || 0,
              value: data?.native_balance?.value || 0,
            };

            const tokens = (data.tokens || []).map((t) => ({
              token_name: t.token_name,
              token_symbol: t.token_symbol,
              token_icon: t.token_icon,
              token_address: t.token_address,
              token_price: t.token_price,
              token_decimals: t.token_decimals,
              balance: t.balance,
              amount: t.amount,
              value: t.value,
            }));

            console.log(`[${walletAddress}] Solscan Response:`, {
              native,
              tokensCount: tokens.length,
              tokens,
            });

            return {
              wallet: walletAddress,
              total_value: data.total_value,
              native,
              tokens,
            };
          } catch (err) {
            console.error(
              `Error fetching wallet ${walletAddress}:`,
              err.message
            );
            return {
              wallet: walletAddress,
              native: null,
              tokens: [],
              total_value: 0,
            };
          }
        })
      );

      console.log("All Solscan Results:", results);

      const calculated = results
        .filter(
          (position) =>
            Array.isArray(position.tokens) && position.tokens.length > 0
        )
        .map((position) => {
          const walletMeta = walletAddressList.find(
            (w) => w.address === position.wallet
          );

          const calc = calculateTokenPairData(position, walletMeta);

          console.log(`Calculated for ${position.wallet}:`, calc);

          return {
            ...position,
            calculations: calc,
          };
        })
        .filter((pos) => {
          const isValid = pos.calculations !== null;
          console.log(
            `Filter result for ${pos.wallet}: ${isValid}`,
            pos.calculations
          );
          return isValid;
        });

      console.log(
        `Final calculated positions: ${calculated.length}`,
        calculated
      );
      setCalculatedPositions(calculated);
    } catch (err) {
      console.error("Failed to fetch wallet data:", err);
      toast.error("Failed to fetch wallet data");
    }
  };

  useEffect(() => {
    if (walletAddressList.length === 0 || !solPriceUSD) return;

    const doRefresh = async () => {
      setIsRefreshing(true);
      await fetchLiveWalletInfo();
      setIsRefreshing(false);
    };

    doRefresh();

    const interval = setInterval(doRefresh, 10000);
    return () => clearInterval(interval);
  }, [walletAddressList, solPriceUSD]);

  const handleAirdrop = async () => {
    if (!publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    if (isMainnet()) {
      toast.error("Airdrop is not available on mainnet");
      return;
    }

    setAirdropping(true);
    try {
      const result = await requestAirdrop(connection, publicKey, 2);
      if (result.success) {
        toast.success("Airdrop successful! 2 SOL received");
        await updateBalances();
      } else {
        throw result.error;
      }
    } catch (error) {
      console.error("Airdrop failed:", error);
      toast.error("Airdrop failed. Please try again.");
    } finally {
      setAirdropping(false);
    }
  };

  const buildRebalancePayload = () => {
    console.log("Building rebalance payload for positions:", selectedPositions);

    if (!solPriceUSD || solPriceUSD <= 0) {
      throw new Error("SOL price not available");
    }

    return selectedPositions.map((position) => {
      const walletMeta = walletAddressList.find(
        (w) => w.address === position.wallet
      );
      if (!walletMeta) {
        throw new Error(`Wallet meta not found for ${position.wallet}`);
      }

      const matchedBalance = finalBlanceData.find(
        (b) => b.swapString === walletMeta.walletId
      );
      const prevBalanceData = matchedBalance ? [matchedBalance] : [];

      const tokenADiffUsd =
        (position.calculations.token1Value || 0) -
        (prevBalanceData[0]?.mintAValueUSD ?? 0);

      const tokenBDiffUsd =
        (position.calculations.token2Value || 0) -
        (prevBalanceData[0]?.mintBValueUSD ?? 0);

      const solA = Number((tokenADiffUsd / solPriceUSD).toFixed(6));
      const solB = Number((tokenBDiffUsd / solPriceUSD).toFixed(6));

      const payload = {
        walletId: walletMeta.walletId,
        walletAddress: position.wallet,
        mintA: walletMeta.poolMintAAddress,
        solA: solA,
        mintB: walletMeta.tokenAddress,
        solB: solB,
      };

      console.log(`Payload for ${position.wallet}:`, payload);
      return payload;
    });
  };

  const rebalanceWalletsScript = async (payload) => {
    try {
      const res = await subAdminAPI.rebalanceWalletsScript(payload);
      console.log("Backend rebalance response:", res);
      if (res.data?.success) {
        toast.success("Backend rebalance synced");
      } else {
        toast.error("Backend rebalance failed");
      }
    } catch (err) {
      console.error("Backend rebalance error:", err);
      toast.error(err.response?.data?.message || "Backend API error");
    }
  };

  const handleRebalance = async () => {
    console.log("Rebalance button clicked");
    console.log("Selected Positions:", selectedPositions);
    console.log("Amount Inputs:", amountInputs);

    if (selectedPositions.length === 0) {
      console.warn("No positions selected");
      toast.error("Please select at least one wallet");
      return;
    }

    if (!publicKey) {
      console.warn("Wallet not connected");
      toast.error("Please connect your wallet");
      return;
    }

    if (!solPriceUSD || !isFinite(solPriceUSD)) {
      console.warn("SOL price not available");
      toast.error("SOL price not ready");
      return;
    }

    setProcessing(true);

    try {
      console.log("Building rebalance payload...");
      const payload = buildRebalancePayload();
      console.log("Payload built:", payload);

      // return;

      console.log("Building SOL transfers...");
      const transfers = selectedPositions
        .map((position) => {
          const uiAmount =
            amountInputs[position.wallet] ??
            position.calculations.rawRequiredTokens;

          const amount = Number(uiAmount);

          if (!Number.isFinite(amount)) {
            console.warn(`Invalid amount for ${position.wallet}: ${uiAmount}`);
            return null;
          }

          if (amount <= 0) {
            console.warn(
              `Non-positive amount for ${position.wallet}: ${amount}`
            );
            return null;
          }

          return {
            walletAddress: position.wallet,
            amount,
          };
        })
        .filter(Boolean);

      console.log(`Transfers prepared: ${transfers.length}`, transfers);

      if (transfers.length === 0) {
        console.warn("No valid transfers");
        toast.error("No wallets with positive amounts to rebalance");
        setProcessing(false);
        return;
      }

      const totalSOL = transfers.reduce((sum, t) => sum + t.amount, 0);
      const feeReserve = isMainnet() ? 0.001 : 0.0005;
      console.log(
        `Total SOL needed: ${totalSOL.toFixed(4)}, Available: ${balance.toFixed(
          4
        )}, Fee reserve: ${feeReserve}`
      );

      if (totalSOL + feeReserve > balance) {
        console.error("Insufficient SOL balance");
        toast.error(
          `Insufficient SOL. Required ${totalSOL.toFixed(
            4
          )}, Available ${balance.toFixed(4)}`
        );
        setProcessing(false);
        return;
      }

      console.log("Building transaction...");
      const transaction = await buildSOLTransferTransaction(
        publicKey,
        connection,
        transfers
      );

      console.log("Sending transaction...");
      const signature = await sendTransaction(transaction, connection);
      console.log(`Transaction sent: ${signature}`);

      console.log("Waiting for confirmation...");
      await connection.confirmTransaction(signature, "confirmed");
      console.log("Transaction confirmed");

      toast.success(`Rebalance successful: ${signature.slice(0, 8)}...`);

      console.log("Sending backend rebalance sync...");
      const response = await rebalanceWalletsScript(payload);
      console.log("Backend sync completed", response);

      setSelectedPositions([]);
      setAmountInputs({});
      console.log("Refreshing data...");
      await fetchLiveWalletInfo();
      await fetchGetbalances();
      console.log("Data refreshed");
    } catch (err) {
      console.error("Rebalance failed:", err);
      toast.error(err.message || "Rebalance failed");
    } finally {
      setProcessing(false);
    }
  };

  const togglePositionSelection = (
    position,
    walletMeta,
    solDiff,
    tokenADiff,
    tokenBDiff,
    swapType
  ) => {
    console.log(`Toggling selection for wallet: ${position.wallet}`);

    setSelectedPositions((prev) => {
      const isSelected = prev.find((p) => p.wallet === position.wallet);
      const newSelected = isSelected
        ? prev.filter((p) => p.wallet !== position.wallet)
        : [...prev, position];
      console.log(
        `${isSelected ? "Deselected" : "Selected"} - Total selected: ${
          newSelected.length
        }`
      );
      return newSelected;
    });

    setAmountInputs((prev) => {
      if (prev[position.wallet] !== undefined && prev[position.wallet] !== "") {
        console.log(`Amount already set: ${prev[position.wallet]}`);
        return prev;
      }

      const totalDiff =
        swapType === "bundle"
          ? (tokenADiff < 0 ? tokenADiff : 0) + (tokenBDiff < 0 ? tokenBDiff : 0)
          : (solDiff < 0 ? solDiff : 0) +
            (tokenADiff < 0 ? tokenADiff : 0) +
            (tokenBDiff < 0 ? tokenBDiff : 0);
      const totalDiffInSol =
        solPriceUSD && solPriceUSD > 0 ? totalDiff / solPriceUSD : null;

      const defaultValue =
        totalDiffInSol !== null
          ? totalDiffInSol < 0
            ? Math.abs(totalDiffInSol).toFixed(6)
            : "0"
          : "0";

      console.log(
        `[toggleSelection ${position.wallet}] solDiff: ${solDiff}, tokenADiff: ${tokenADiff}, tokenBDiff: ${tokenBDiff}, totalDiff: ${totalDiff}, solPrice: ${solPriceUSD}, defaultValue: ${defaultValue}`
      );

      return {
        ...prev,
        [position.wallet]: defaultValue,
      };
    });
  };

  const getTotalSelectedAmount = () => {
    return selectedPositions.reduce((total, position) => {
      const amount =
        amountInputs[position.wallet] ??
        position.calculations.rawRequiredTokens;
      return total + parseFloat(amount);
    }, 0);
  };

  const getFilteredPositions = () => {
    return calculatedPositions.filter(
      (position) =>
        (tokenFilter === "ALL" ||
          position.calculations.rebalanceToken === tokenFilter) &&
        position.calculations.valueDifference >= VALUE_DIFFERENCE_THRESHOLD
    );
  };

  const selectAllPositions = () => {
    const filteredPositions = getFilteredPositions();

    if (selectedPositions.length === filteredPositions.length) {
      setSelectedPositions([]);
      setAmountInputs({});
    } else {
      setSelectedPositions(filteredPositions);

      const newAmountInputs = {};
      filteredPositions.forEach((position) => {
        const walletMeta = walletAddressList.find(
          (w) => w.address === position.wallet
        );

        const { totalDiffInSol } = calculatePositionDifferences(
          position,
          walletMeta,
          finalBlanceData,
          solPriceUSD,
          swapBots
        );

        const defaultValue =
          totalDiffInSol !== null
            ? totalDiffInSol < 0
              ? Math.abs(totalDiffInSol).toFixed(6)
              : "0"
            : "0";

        newAmountInputs[position.wallet] = defaultValue;
      });

      setAmountInputs(newAmountInputs);
    }
  };

  const getSelectedWalletIds = () => {
    return selectedPositions
      .map(
        (pos) =>
          walletAddressList.find((w) => w.address === pos.wallet)?.walletId
      )
      .filter(Boolean);
  };

  const getActiveSelectedWalletIds = () => {
    return selectedPositions
      .map((pos) => {
        const walletMeta = walletAddressList.find(
          (w) => w.address === pos.wallet
        );
        const balanceData = finalBlanceData.find(
          (b) => b.walletId === walletMeta?.walletId
        );

        if (walletMeta && balanceData?.botStatus !== "inactive") {
          return walletMeta.walletId;
        }
        return null;
      })
      .filter(Boolean);
  };

  const getSwapTypeForWallet = (walletId) => {
    console.log(`getSwapTypeForWallet`, walletId);
    console.log(`getSwapTypeForWallet swapBots`, swapBots);
    const bot = swapBots.find((b) => b.swapString === walletId);
    // console.log(`getSwapTypeForWallet(${walletId}):`, bot);
    return bot?.swapType || "single";
  };

  const handleAmountChange = (walletAddress, amount) => {
    setAmountInputs((prev) => ({
      ...prev,
      [walletAddress]: amount,
    }));
  };

  const handleBotDeactivate = async () => {
    const activeWalletIds = getActiveSelectedWalletIds();
    console.log("Bot Deactivate - Active wallet IDs:", activeWalletIds);

    if (activeWalletIds.length === 0) {
      console.warn("No active wallets selected");
      toast.error("No active wallets selected to deactivate");
      return;
    }

    try {
      console.log(
        `Sending deactivation request for ${activeWalletIds.length} wallets...`
      );
      const response = await subAdminAPI.botDeactivate(activeWalletIds);
      console.log("Bot Deactivate Response:", response.data);

      setFinalBalanceData((prev) =>
        prev.map((item) =>
          activeWalletIds.includes(item.walletId)
            ? { ...item, botStatus: "inactive" }
            : item
        )
      );

      setSelectedPositions([]);
      toast.success(`Deactivated ${activeWalletIds.length} bot(s)`);
      console.log(`Successfully deactivated ${activeWalletIds.length} bots`);
    } catch (error) {
      console.error("Bot deactivation failed:", error);
      toast.error(error.response?.data?.message || "Bot deactivation failed");
    }
  };

  const filteredPositionsForDisplay = useMemo(
    () => getFilteredPositions(),
    [calculatedPositions, tokenFilter]
  );

  return (
    <div className="py-8 px-4">
      <div className="max-w-8xl mx-auto">
        {/* Header Section */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-8 gap-6">
          <div className="text-center lg:text-left">
            <h1
              className={`text-4xl font-bold text-gray-900 mb-3 bg-gradient-to-r ${
                isMainnet()
                  ? "from-red-600 to-orange-600"
                  : "from-purple-600 to-pink-600"
              } bg-clip-text text-transparent`}
            >
              Portfolio Rebalance
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <div className="flex gap-2">
              <div className="relative flex items-center gap-1">
                <select
                  className="appearance-none bg-white border border-gray-300 rounded-xl pl-10 pr-6 py-3 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all duration-200 shadow-sm hover:shadow-md"
                  value={tokenFilter}
                  onChange={(e) => setTokenFilter(e.target.value)}
                >
                  {tokensFilterRef.map((token) => (
                    <option key={token} value={token}>
                      {token}
                    </option>
                  ))}
                </select>
                <FaFilter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 text-sm" />
                <FaSync
                  className={`ml-2 text-blue-500 text-lg ${
                    isRefreshing ? "animate-spin" : ""
                  }`}
                  title="Refreshing"
                />
              </div>
            </div>

            {/* Wallet Connection Section */}
            <div className="flex items-center gap-3">
              {connected && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-gray-600">
                    SOL: {balance.toFixed(4)}
                  </span>
                  {tokenFilter !== "SOL" && (
                    <span className="text-gray-600">
                      {tokenFilter}: {tokenBalance.toFixed(4)}
                    </span>
                  )}
                </div>
              )}

              {/* Airdrop button - only show on devnet */}
              {connected && isDevnet() && (
                <button
                  onClick={handleAirdrop}
                  disabled={airdropping}
                  className="px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg font-semibold hover:from-green-600 hover:to-emerald-700 transition-all duration-200 flex items-center gap-2 disabled:opacity-50"
                >
                  <FaRocket className="text-sm" />
                  {airdropping ? "Airdropping..." : "Get Test SOL"}
                </button>
              )}

              <WalletMultiButton />
            </div>
          </div>
        </div>

        {/* Rebalance Table */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden mb-8">
          <div className="px-6 py-5 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-blue-50">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-6 w-full justify-between">
                <div className="flex items-center gap-4 w-full sm:w-auto">
                  <h2 className="text-2xl font-bold text-gray-900">
                    Rebalance Positions
                  </h2>

                  <div className="ml-2 inline-flex items-center gap-3 bg-gradient-to-r from-yellow-50 to-white border border-yellow-200 rounded-full px-3 py-1 shadow-lg">
                    <div className="flex items-center justify-center w-9 h-9 rounded-full overflow-hidden bg-white">
                      <img
                        src="https://cryptologos.cc/logos/thumbs/solana.png?v=040"
                        alt="SOL"
                        className="w-7 h-7 object-cover"
                        onError={(e) => {
                          // fallback to neutral background if image fails
                          e.currentTarget.onerror = null;
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    </div>

                    <div className="flex flex-col">
                      <span className="text-sm text-gray-800 font-semibold">
                        {solPriceUSD !== null ? (
                          <>
                            $
                            {typeof solPriceUSD === "number"
                              ? solPriceUSD.toFixed(2)
                              : String(solPriceUSD)}
                          </>
                        ) : (
                          <span className="text-gray-500">Loading…</span>
                        )}
                      </span>
                    </div>

                    <div className="pl-2">
                      <button
                        onClick={fetchSolPrice}
                        className={`text-sm text-gray-600 hover:text-gray-800 focus:outline-none ${
                          solLoading ? "animate-spin" : ""
                        }`}
                        title="Refresh SOL price"
                      >
                        <FaSync />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                {getActiveSelectedWalletIds().length > 0 && (
                  <button
                    onClick={handleBotDeactivate}
                    disabled={getActiveSelectedWalletIds().length === 0}
                    className="bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 text-sm flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <span>Deactivate</span>
                    <span className="font-bold">
                      ({getActiveSelectedWalletIds().length})
                    </span>
                  </button>
                )}
                <button
                  onClick={handleRebalance}
                  disabled={processing}
                  className={`${
                    processing
                      ? "bg-gray-400 cursor-not-allowed"
                      : "bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700"
                  } text-white font-semibold py-3 px-6 rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 text-sm flex flex-col items-center justify-center gap-1 whitespace-nowrap`}
                >
                  {processing && (
                    <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  )}
                  <span>Rebalance({selectedPositions.length})</span>
                  <div className="flex gap-1 items-center">
                    <span className="text-xs">
                      ({getTotalSelectedAmount().toFixed(6)})
                    </span>
                  </div>
                </button>

                {selectedPositions.length > 0 && (
                  <button
                    className="bg-gray-200 hover:bg-gray-300 text-gray-700 font-semibold py-3 px-4 rounded-xl transition-all duration-200 text-sm"
                    onClick={() => setSelectedPositions([])}
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    S.NO
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    WalletId
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Wallet Address
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token Pair
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    SOL Start
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    SOL End
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    SOL Difference
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token A Start
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token A End
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token A Difference
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token B Start
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token B End
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Token B Difference
                  </th>
                  {/* <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Total Diff
                  </th> */}
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Status
                  </th>

                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    Add Amount
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider border-b border-gray-200">
                    <div className="flex items-center justify-center gap-2">
                      <span>Select</span>
                      <input
                        type="checkbox"
                        checked={
                          selectedPositions.length ===
                            filteredPositionsForDisplay.length &&
                          filteredPositionsForDisplay.length > 0
                        }
                        onChange={selectAllPositions}
                        className="h-4 w-4 text-blue-600 focus:ring-2 focus:ring-blue-500 border-gray-300 rounded transition-all duration-200 cursor-pointer"
                        title="Select All"
                      />
                    </div>
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-200">
                {filteredPositionsForDisplay.map((position, index) => {
                  const isSelected = selectedPositions.some(
                    (p) => p.wallet === position.wallet
                  );
                  console.log("Rendering position:", position);
                  console.log(
                    "Rendering walletAddressList:",
                    walletAddressList
                  );

                  const walletMeta = walletAddressList.find(
                    (w) => w.address === position.wallet
                  );
                  console.log("walletMeta inside JSX:", walletMeta);
                  console.log("walletMeta.walletId:", walletMeta.walletId);
                  console.log("finalBlanceData:", finalBlanceData);

                  const serialNumber =
                    (currentPage - 1) * pageLimit + index + 1;

                  const {
                    solDiff,
                    tokenADiff,
                    tokenBDiff,
                    swapType,
                    totalDiff,
                    totalDiffInSol,
                    matchedBalance,
                  } = calculatePositionDifferences(
                    position,
                    walletMeta,
                    finalBlanceData,
                    solPriceUSD,
                    swapBots
                  );

                  return (
                    <tr
                      key={position.wallet}
                      className={`hover:bg-gray-50 transition-colors duration-150 ${
                        isSelected ? "bg-blue-50" : ""
                      }`}
                    >
                      {/* S.NO */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {serialNumber}
                        </div>
                      </td>
                      {/* Wallet Id */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {walletMeta?.walletId || "—"}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className="inline-block border border-sky-300 rounded-md px-2 py-1 text-sm font-mono text-gray-900 cursor-pointer hover:text-blue-600 transition-colors duration-200"
                          onClick={() => {
                            navigator.clipboard.writeText(position.wallet);
                            toast.success("Wallet address copied", {
                              position: "top-center",
                              style: {
                                fontSize: "1.1rem",
                                fontWeight: "bold",
                              },
                            });
                          }}
                        >
                          {position.wallet.slice(0, 4)}...
                          {position.wallet.slice(-4)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900 whitespace-nowrap">
                          {/* {(() => {
                            const swapType = getSwapTypeForWallet(
                              walletMeta?.walletId
                            );
                            const pairSymbol = position.calculations.pairSymbol;
                            console.log("pairSymbol", pairSymbol);
                            if (
                              swapType === "bundle" &&
                              pairSymbol.includes("SOL")
                            ) {
                              return pairSymbol.replace(/SOL/g, "SOL");
                            }
                            console.log("pairSymbol pairSymbol", pairSymbol);

                            return pairSymbol;
                          })()} */}
                          {walletMeta.poolMintASymbol}-{walletMeta.tokenSymbol}
                        </div>
                      </td>
                      {/* SOL Start */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {/* ${walletMeta?.solBalance?.toFixed(6) ?? "0.000000"} */}
                          $
                          {matchedBalance?.solValueUSD?.toFixed(5) ?? "0.00000"}
                        </div>
                      </td>
                      {/* SOL End */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          ${position.native.value.toFixed(6)}
                        </div>
                      </td>
                      {/* SOL Difference */}
                      <td className="px-6 py-4">
                        {(() => {
                          // const solDiff =
                          //   position.native.value -
                          //   (matchedBalance?.solValueUSD?.toFixed(5) ?? 0);
                          const textColor =
                            solDiff >= 0 ? "text-green-600" : "text-red-600";
                          const subColor =
                            solDiff >= 0 ? "text-green-500" : "text-red-500";
                          return (
                            <div className={`text-sm font-bold ${textColor}`}>
                              ${solDiff.toFixed(6)}
                              {solPriceUSD && (
                                <span className={`text-xs ${subColor}`}>
                                  {" ("}
                                  {(solDiff / solPriceUSD).toFixed(6)} {")"}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      {/* Token A Start */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {/* ${walletMeta?.pairBalance?.toFixed(6) ?? "0.000000"} */}
                          ${matchedBalance?.mintAValueUSD?.toFixed(5) ?? 0}
                        </div>
                      </td>
                      {/* Token A End */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {formatNumber(
                            `$${position.calculations.token1Value.toFixed(2)}`
                          )}
                          {/* {solPriceUSD && (
                              <span className="text-xs text-blue-600">
                                {" ("}
                                {(position.calculations.token1Value / solPriceUSD).toFixed(6)} SOL
                                {")"}
                              </span>
                            )} */}
                        </div>
                      </td>
                      {/* Token A Difference */}
                      <td className="px-6 py-4">
                        {(() => {
                          const swapType = getSwapTypeForWallet(
                            walletMeta?.walletId
                          );
                          const tokenLabel =
                            swapType === "bundle" ? "WSOL" : "SOL";
                          const tokenADiff =
                            position.calculations.token1Value -
                            (matchedBalance?.mintAValueUSD?.toFixed(5) ?? 0);
                          const textColor =
                            tokenADiff >= 0 ? "text-green-600" : "text-red-600";
                          const subColor =
                            tokenADiff >= 0 ? "text-green-500" : "text-red-500";
                          return (
                            <div className={`text-sm font-bold ${textColor}`}>
                              ${tokenADiff.toFixed(6)}
                              {solPriceUSD && (
                                <span className={`text-xs ${subColor}`}>
                                  {" ("}
                                  {(tokenADiff / solPriceUSD).toFixed(6)}{" "}
                                  {tokenLabel}
                                  {")"}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      {/* Token B Start */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {/* ${walletMeta?.tokenBalance?.toFixed(6) ?? "0.000000"} */}
                          {matchedBalance?.mintBValueUSD?.toFixed(5) ?? 0}
                        </div>
                      </td>
                      {/* Token B End */}
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-gray-900">
                          {formatNumber(
                            `$${position.calculations.token2Value.toFixed(2)}`
                          )}
                          {/* {solPriceUSD && (
                              <span className="text-xs text-blue-600">
                                {" ("}
                                {(position.calculations.token2Value / solPriceUSD).toFixed(6)} SOL
                                {")"}
                              </span>
                            )} */}
                        </div>
                      </td>
                      {/* Token B Difference */}
                      <td className="px-6 py-4">
                        {(() => {
                          const tokenBDiff =
                            position.calculations.token2Value -
                            (matchedBalance?.mintBValueUSD ?? 0);
                          const textColor =
                            tokenBDiff >= 0 ? "text-green-600" : "text-red-600";
                          const subColor =
                            tokenBDiff >= 0 ? "text-green-500" : "text-red-500";
                          return (
                            <div className={`text-sm font-bold ${textColor}`}>
                              ${tokenBDiff.toFixed(6)}
                              {solPriceUSD && (
                                <span className={`text-xs ${subColor}`}>
                                  {" ("}
                                  {(tokenBDiff / solPriceUSD).toFixed(6)} {")"}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {matchedBalance && (
                            <div
                              className={`h-3 w-3 rounded-full ${
                                matchedBalance.botStatus === "active"
                                  ? "bg-green-500"
                                  : "bg-red-500"
                              }`}
                            ></div>
                          )}
                        </div>
                      </td>

                      {/* Add Amount */}

                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-2">
                          {(() => {
                            const displayValue =
                              totalDiff < 0 ? Math.abs(totalDiff) : 0;

                            console.log("displayValue", totalDiff);

                            const textColor =
                              displayValue === 0
                                ? "text-green-600"
                                : "text-red-600";
                            
                            const solDiffDisplay =
                              solDiff < 0 ? Math.abs(solDiff) : 0;
                            const solDiffInSol =
                              solPriceUSD && isFinite(solPriceUSD) && solPriceUSD !== 0
                                ? solDiffDisplay / solPriceUSD
                                : 0;

                            return (
                              <div>
                                <div>
                                  <span
                                    className={`text-sm font-semibold ${textColor}`}
                                  >
                                    {totalDiff !== null ? (
                                      <>$&nbsp;{displayValue.toFixed(6)}</>
                                    ) : (
                                      <span className="text-xs text-gray-400">
                                        —
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-xs text-gray-500">
                                    SOL&nbsp;{solDiffInSol.toFixed(6)}
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                          <input
                            type="number"
                            value={
                              amountInputs[position.wallet] ??
                              (totalDiffInSol !== null
                                ? totalDiffInSol < 0
                                  ? Math.abs(totalDiffInSol).toFixed(6)
                                  : "0"
                                : "0")
                            }
                            readOnly
                            className="w-28 border border-gray-300 rounded-md px-3 py-2 text-sm bg-gray-100 text-gray-700 cursor-not-allowed"
                          />
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              togglePositionSelection(
                                position,
                                walletMeta,
                                solDiff,
                                tokenADiff,
                                tokenBDiff,
                                swapType
                              )
                            }
                            className="h-5 w-5 text-blue-600 focus:ring-2 focus:ring-blue-500 border-gray-300 rounded transition-all duration-200 cursor-pointer"
                            disabled={processing}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {calculatedPositions.length === 0 && !loading && (
            <div className="text-center py-12">
              <div className="text-gray-400 text-6xl mb-4">📊</div>
              <p className="text-gray-600">No wallet data available</p>
              <button
                onClick={fetchLiveWalletInfo}
                className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Refresh Data
              </button>
            </div>
          )}

          {loading && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-white bg-opacity-70">
              <div className="flex flex-col items-center">
                <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-600 mb-4"></div>
                <p className="text-xl font-semibold text-blue-700">
                  Loading positions...
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Info Section */}
        <div className="bg-blue-50 rounded-2xl p-6 border border-blue-200">
          <div className="flex items-start gap-3">
            <FaInfoCircle className="text-blue-600 text-xl mt-1 flex-shrink-0" />
            <div>
              <h3 className="font-semibold text-blue-900 mb-2">
                How Rebalancing Works
              </h3>
              <p className="text-blue-800 text-sm">
                The system automatically detects imbalanced token pairs in your
                wallets. Select positions to rebalance, and the platform will
                calculate the optimal amount of tokens needed to achieve perfect
                50/50 balance in each pair.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Rebalance;
