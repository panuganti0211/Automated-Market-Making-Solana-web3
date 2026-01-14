import React, { useState, useMemo, useEffect } from "react";
import axios from "axios";
import { Buffer } from "buffer";

// ✅ Correct imports
import {
  Connection,
  PublicKey,
  VersionedTransaction,
  Transaction,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";

import { WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import {
  WalletModalProvider,
  WalletMultiButton,
} from "@solana/wallet-adapter-react-ui";

import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from "@solana/wallet-adapter-wallets";

import {
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import "@solana/wallet-adapter-react-ui/styles.css";

const RPC_URL = import.meta.env.VITE_MAINNET_RPC_URL;
const JUPITER_API_BASE = import.meta.env.VITE_JUPITER_API_BASE;

// ✅ Token2022 Program ID
const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);

const SwapComponent = () => {
  const wallet = useWallet();

  // Token 1 inputs (Swap SOL → Token1)
  const [token1Mint, setToken1Mint] = useState("");
  const [token1Amount, setToken1Amount] = useState("");

  // Token 2 inputs (Swap SOL → Token2)
  const [token2Mint, setToken2Mint] = useState("");
  const [token2Amount, setToken2Amount] = useState("");

  // Native SOL Send (Direct SOL transfer)
  const [nativeSolAmount, setNativeSolAmount] = useState("");

  // Recipient
  const [recipientWallet, setRecipientWallet] = useState("");

  const [loading, setLoading] = useState(false);
  const [signatures, setSignatures] = useState([]);
  const [error, setError] = useState("");
  const [token1Info, setToken1Info] = useState(null);
  const [token2Info, setToken2Info] = useState(null);
  const [walletBalance, setWalletBalance] = useState(0);

  // Fetch wallet balance
  useEffect(() => {
    const fetchBalance = async () => {
      if (wallet.connected && wallet.publicKey) {
        try {
          const connection = new Connection(RPC_URL, "confirmed");
          const balance = await connection.getBalance(wallet.publicKey);
          setWalletBalance(balance / LAMPORTS_PER_SOL);
        } catch (err) {
          console.error("Error fetching balance:", err);
        }
      }
    };

    fetchBalance();
    const interval = setInterval(fetchBalance, 5000); // Update every 5 seconds
    return () => clearInterval(interval);
  }, [wallet.connected, wallet.publicKey]);

  // Function to fetch token info and determine if it's Token2022
  const fetchTokenInfo = async (mintAddress) => {
    if (!mintAddress) return null;

    try {
      const connection = new Connection(RPC_URL, "confirmed");
      const mintPubKey = new PublicKey(mintAddress);
      const mintAccountInfo = await connection.getAccountInfo(mintPubKey);

      if (!mintAccountInfo) {
        return null;
      }

      const isToken2022 = mintAccountInfo.owner.equals(TOKEN_2022_PROGRAM_ID);

      return {
        isToken2022,
        programId: mintAccountInfo.owner.toString(),
      };
    } catch (error) {
      console.error("Error fetching token info:", error);
      return null;
    }
  };

  // When token mints change, fetch their info
  useEffect(() => {
    if (token1Mint && token1Mint.length > 30) {
      fetchTokenInfo(token1Mint).then((info) => {
        setToken1Info(info);
      });
    } else {
      setToken1Info(null);
    }
  }, [token1Mint]);

  useEffect(() => {
    if (token2Mint && token2Mint.length > 30) {
      fetchTokenInfo(token2Mint).then((info) => {
        setToken2Info(info);
      });
    } else {
      setToken2Info(null);
    }
  }, [token2Mint]);

  const handleSwapSend = async () => {
    if (!wallet.connected || !wallet.publicKey) {
      alert("Please connect wallet first!");
      return;
    }

    // Validate inputs
    const errors = [];
    if (!token1Mint && !token2Mint && !nativeSolAmount) {
      errors.push(
        "Enter at least one token mint address or native SOL amount!"
      );
    }
    if (!recipientWallet) {
      errors.push("Enter recipient wallet address!");
    }
    if (token1Mint && !token1Amount) {
      errors.push("Enter Token 1 SOL amount!");
    }
    if (token2Mint && !token2Amount) {
      errors.push("Enter Token 2 SOL amount!");
    }

    if (errors.length > 0) {
      alert(errors.join("\n"));
      return;
    }

    try {
      setLoading(true);
      setSignatures([]);
      setError("");

      const connection = new Connection(RPC_URL, "confirmed");

      // Validate recipient address
      let recipientPubKey;
      try {
        recipientPubKey = new PublicKey(recipientWallet);
      } catch (err) {
        throw new Error("Invalid recipient wallet address");
      }

      const newSignatures = [];

      // Process Token 1 if provided
      if (token1Mint && token1Amount) {
        console.log("🚀 Processing Token 1...");
        const sig1 = await processTokenSwap(
          connection,
          wallet,
          token1Mint,
          parseFloat(token1Amount),
          recipientPubKey,
          token1Info,
          "Token 1"
        );
        if (sig1)
          newSignatures.push({
            token: "Token 1",
            signature: sig1,
            type: "swap",
          });
      }

      // Process Token 2 if provided
      if (token2Mint && token2Amount) {
        console.log("🚀 Processing Token 2...");
        const sig2 = await processTokenSwap(
          connection,
          wallet,
          token2Mint,
          parseFloat(token2Amount),
          recipientPubKey,
          token2Info,
          "Token 2"
        );
        if (sig2)
          newSignatures.push({
            token: "Token 2",
            signature: sig2,
            type: "swap",
          });
      }

      // Process Native SOL transfer if provided
      if (nativeSolAmount) {
        console.log("🚀 Processing Native SOL transfer...");
        const solSig = await sendNativeSol(
          connection,
          wallet,
          parseFloat(nativeSolAmount),
          recipientPubKey
        );
        if (solSig)
          newSignatures.push({
            token: "Native SOL",
            signature: solSig,
            type: "transfer",
            amount: nativeSolAmount,
          });
      }

      setSignatures(newSignatures);

      // Clear form on success
      if (newSignatures.length > 0) {
        setToken1Mint("");
        setToken1Amount("");
        setToken2Mint("");
        setToken2Amount("");
        setNativeSolAmount("");
        setToken1Info(null);
        setToken2Info(null);
      }
    } catch (err) {
      console.error("❌ Transaction failed:", err);
      const errorMsg =
        err.response?.data?.message || err.message || "Transaction failed!";
      setError(errorMsg);
      alert(`Error: ${errorMsg}`);
    } finally {
      setLoading(false);
    }
  };

  // Helper function to process a token swap
  const processTokenSwap = async (
    connection,
    wallet,
    mintAddress,
    solAmount,
    recipientPubKey,
    tokenInfo,
    tokenName
  ) => {
    try {
      const lamports = Math.floor(solAmount * LAMPORTS_PER_SOL);
      if (isNaN(lamports) || lamports <= 0) {
        throw new Error(`Invalid SOL amount for ${tokenName}`);
      }

      // Validate mint
      let mintPubKey;
      try {
        mintPubKey = new PublicKey(mintAddress);
      } catch (err) {
        throw new Error(`Invalid token mint address for ${tokenName}`);
      }

      // Determine token type based on fetched info
      const isToken2022 = tokenInfo?.isToken2022 || false;
      const tokenProgramId = isToken2022
        ? TOKEN_2022_PROGRAM_ID
        : TOKEN_PROGRAM_ID;

      console.log(
        `🔍 ${tokenName} Type: ${isToken2022 ? "Token2022" : "Standard SPL"}`
      );

      // Get recipient token account (ATA)
      const recipientATA = getAssociatedTokenAddressSync(
        mintPubKey,
        recipientPubKey,
        false,
        tokenProgramId
      );

      // If recipientATA does NOT exist, create it
      const ataInfo = await connection.getAccountInfo(recipientATA);
      if (!ataInfo) {
        console.log(
          `🟧 Creating recipient ${
            isToken2022 ? "Token2022" : "SPL"
          } token ATA for ${tokenName}...`
        );

        const ataTx = new Transaction().add(
          createAssociatedTokenAccountInstruction(
            wallet.publicKey,
            recipientATA,
            recipientPubKey,
            mintPubKey,
            tokenProgramId
          )
        );

        const { blockhash } = await connection.getLatestBlockhash();
        ataTx.recentBlockhash = blockhash;
        ataTx.feePayer = wallet.publicKey;

        const signedAtaTx = await wallet.signTransaction(ataTx);
        const ataSig = await connection.sendRawTransaction(
          signedAtaTx.serialize()
        );
        await connection.confirmTransaction(ataSig, "confirmed");
        console.log("✅ ATA created:", ataSig);
      }

      // Get quote
      console.log(`🚀 Fetching swap quote for ${tokenName}...`);

      const quoteParams = {
        inputMint: "So11111111111111111111111111111111111111112", // SOL
        outputMint: mintAddress,
        amount: lamports.toString(),
        slippageBps: "100",
      };

      // Add tokenProgram2022 parameter for Token2022 tokens
      if (isToken2022) {
        quoteParams.tokenProgram2022 = true;
      }

      const quoteRes = await axios.get(`${JUPITER_API_BASE}/quote`, {
        params: quoteParams,
      });

      const quoteResponse = quoteRes.data;
      console.log("✅ Quote received:", quoteResponse);

      // Swap + send to recipient in ONE TX
      console.log(
        `🚀 Swapping ${solAmount} SOL → ${tokenName} and sending to recipient...`
      );

      const swapRequestBody = {
        quoteResponse,
        userPublicKey: wallet.publicKey.toString(),
        wrapAndUnwrapSol: true,
        destinationTokenAccount: recipientATA.toString(),
      };

      // Add tokenProgram2022 parameter for Token2022 tokens
      if (isToken2022) {
        swapRequestBody.tokenProgram2022 = true;
      }

      const swapTxRes = await axios.post(
        `${JUPITER_API_BASE}/swap`,
        swapRequestBody
      );

      // Deserialize transaction
      const swapTxBuffer = Buffer.from(
        swapTxRes.data.swapTransaction,
        "base64"
      );
      const swapTransaction = VersionedTransaction.deserialize(swapTxBuffer);

      // Sign with wallet & send
      const signedTx = await wallet.signTransaction(swapTransaction);

      console.log("📤 Sending signed transaction to Solana...");
      const finalSig = await connection.sendRawTransaction(
        signedTx.serialize(),
        {
          skipPreflight: false,
          maxRetries: 5,
        }
      );

      await connection.confirmTransaction(finalSig, "confirmed");
      console.log(`✅ ${tokenName} swap & send successful!`, finalSig);

      return finalSig;
    } catch (err) {
      console.error(`❌ Failed to process ${tokenName}:`, err);
      throw err;
    }
  };

  // Helper function to send native SOL
  const sendNativeSol = async (
    connection,
    wallet,
    solAmount,
    recipientPubKey
  ) => {
    try {
      const lamports = Math.floor(solAmount * LAMPORTS_PER_SOL);
      if (isNaN(lamports) || lamports <= 0) {
        throw new Error("Invalid SOL amount for transfer");
      }

      console.log(`🚀 Sending ${solAmount} SOL to recipient...`);

      // Create transfer transaction
      const transferTx = new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: wallet.publicKey,
          toPubkey: recipientPubKey,
          lamports: lamports,
        })
      );

      const { blockhash } = await connection.getLatestBlockhash();
      transferTx.recentBlockhash = blockhash;
      transferTx.feePayer = wallet.publicKey;

      // Sign and send transaction
      const signedTx = await wallet.signTransaction(transferTx);
      const signature = await connection.sendRawTransaction(
        signedTx.serialize(),
        {
          skipPreflight: false,
          maxRetries: 5,
        }
      );

      await connection.confirmTransaction(signature, "confirmed");
      console.log("✅ Native SOL transfer successful!", signature);

      return signature;
    } catch (err) {
      console.error("❌ Native SOL transfer failed:", err);
      throw err;
    }
  };

  // Helper function to validate Solana address
  const isValidSolanaAddress = (address) => {
    try {
      new PublicKey(address);
      return true;
    } catch (error) {
      return false;
    }
  };

  // Function to get token display name
  const getTokenDisplayName = (mintAddress) => {
    if (!mintAddress) return "";

    const commonTokens = {
      So11111111111111111111111111111111111111112: "SOL",
      EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
      Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "USDT",
      BjcRmwm8e25RgjkyaFE56fc7bxRgGPw96JUkXRJFEroT: "IDLE",
      XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB: "TSLAx",
      DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: "BONK",
      EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: "WIF",
    };

    return commonTokens[mintAddress] || "Custom Token";
  };

  // Calculate total SOL required
  const totalSolRequired = () => {
    const token1Sol = parseFloat(token1Amount) || 0;
    const token2Sol = parseFloat(token2Amount) || 0;
    const nativeSol = parseFloat(nativeSolAmount) || 0;
    return token1Sol + token2Sol + nativeSol;
  };

  return (
    <div className="max-w-2xl  mx-auto mt-10 p-6 bg-white rounded-2xl shadow-lg space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-semibold">Multi-Token Swap & Send</h2>
        <div className="flex items-center space-x-3">
          {wallet.connected && (
            <div className="text-sm bg-gray-100 px-3 py-1 rounded-lg">
              Balance: {walletBalance.toFixed(4)} SOL
            </div>
          )}
          <WalletMultiButton />
        </div>
      </div>

      <div className="space-y-4">
        {/* Token 1 Section */}
        <div className="border p-4 rounded-xl">
          <h3 className="text-lg font-semibold mb-3">Token 1 (Swap)</h3>

          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Token 1 Mint Address
              </label>
              <input
                type="text"
                placeholder="e.g., XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"
                value={token1Mint}
                onChange={(e) => setToken1Mint(e.target.value)}
                className="w-full border px-3 py-2 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
              />

              {token1Info && (
                <div className="mt-2 p-2 bg-blue-50 rounded-lg">
                  <p className="text-xs">
                    <span className="font-semibold">Token Type:</span>{" "}
                    <span
                      className={
                        token1Info.isToken2022
                          ? "text-blue-600"
                          : "text-green-600"
                      }
                    >
                      {token1Info.isToken2022 ? "Token2022" : "Standard SPL"}
                    </span>
                  </p>
                  <p className="text-xs mt-1">
                    <span className="font-semibold">Token:</span>{" "}
                    {getTokenDisplayName(token1Mint)}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                SOL Amount for Token 1
              </label>
              <input
                type="number"
                placeholder="e.g., 0.1"
                value={token1Amount}
                onChange={(e) => setToken1Amount(e.target.value)}
                className="w-full border px-3 py-2 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                step="0.000001"
                min="0.000001"
              />
              <p className="text-xs text-gray-500 mt-1">
                SOL to swap for Token 1
              </p>
            </div>
          </div>
        </div>

        {/* Token 2 Section */}
        <div className="border p-4 rounded-xl">
          <h3 className="text-lg font-semibold mb-3">Token 2 (Swap)</h3>

          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Token 2 Mint Address
              </label>
              <input
                type="text"
                placeholder="e.g., BjcRmwm8e25RgjkyaFE56fc7bxRgGPw96JUkXRJFEroT"
                value={token2Mint}
                onChange={(e) => setToken2Mint(e.target.value)}
                className="w-full border px-3 py-2 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
              />

              {token2Info && (
                <div className="mt-2 p-2 bg-blue-50 rounded-lg">
                  <p className="text-xs">
                    <span className="font-semibold">Token Type:</span>{" "}
                    <span
                      className={
                        token2Info.isToken2022
                          ? "text-blue-600"
                          : "text-green-600"
                      }
                    >
                      {token2Info.isToken2022 ? "Token2022" : "Standard SPL"}
                    </span>
                  </p>
                  <p className="text-xs mt-1">
                    <span className="font-semibold">Token:</span>{" "}
                    {getTokenDisplayName(token2Mint)}
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                SOL Amount for Token 2
              </label>
              <input
                type="number"
                placeholder="e.g., 0.1"
                value={token2Amount}
                onChange={(e) => setToken2Amount(e.target.value)}
                className="w-full border px-3 py-2 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                step="0.000001"
                min="0.000001"
              />
              <p className="text-xs text-gray-500 mt-1">
                SOL to swap for Token 2
              </p>
            </div>
          </div>
        </div>

        {/* Native SOL Section */}
        <div className="border p-4 rounded-xl border-green-200 bg-green-50">
          <h3 className="text-lg font-semibold mb-3 flex items-center">
            <span className="text-green-600">Native SOL Transfer</span>
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                SOL Amount to Send
              </label>
              <input
                type="number"
                placeholder="e.g., 0.5"
                value={nativeSolAmount}
                onChange={(e) => setNativeSolAmount(e.target.value)}
                className="w-full border border-green-300 px-3 py-2 rounded-xl outline-none focus:ring-2 focus:ring-green-500"
                step="0.000001"
                min="0.000001"
              />
              <p className="text-xs text-gray-500 mt-1">
                Direct SOL transfer (not swapping)
              </p>
            </div>
          </div>
        </div>

        {/* Recipient Wallet */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Recipient Wallet Address
          </label>
          <input
            type="text"
            placeholder="e.g., 8x2u... or .sol domain"
            value={recipientWallet}
            onChange={(e) => setRecipientWallet(e.target.value)}
            className="w-full border px-3 py-2 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
          />
          <p className="text-xs text-gray-500 mt-1">
            Enter the wallet address that will receive all tokens and SOL
          </p>
          {recipientWallet && !isValidSolanaAddress(recipientWallet) && (
            <p className="text-xs text-red-600 mt-1">
              ⚠️ This doesn't look like a valid Solana address
            </p>
          )}
        </div>

        {/* Total SOL Info */}
        {(token1Amount || token2Amount || nativeSolAmount) && (
          <div className="p-3 bg-yellow-50 rounded-xl">
            <p className="text-sm font-semibold">Total SOL Required:</p>
            <p className="text-lg font-bold">
              {totalSolRequired().toFixed(6)} SOL
            </p>
            <div className="text-xs text-gray-600 mt-2 space-y-1">
              {token1Amount && (
                <p>• Token 1 Swap: {parseFloat(token1Amount).toFixed(6)} SOL</p>
              )}
              {token2Amount && (
                <p>• Token 2 Swap: {parseFloat(token2Amount).toFixed(6)} SOL</p>
              )}
              {nativeSolAmount && (
                <p>
                  • Native SOL Transfer:{" "}
                  {parseFloat(nativeSolAmount).toFixed(6)} SOL
                </p>
              )}
            </div>
            {walletBalance < totalSolRequired() && (
              <p className="text-xs text-red-600 mt-2">
                ⚠️ Insufficient balance! You need{" "}
                {(totalSolRequired() - walletBalance).toFixed(6)} more SOL
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-100 text-red-800 text-sm rounded-xl">
            ❌ Error: {error}
          </div>
        )}

        <button
          onClick={handleSwapSend}
          disabled={
            loading ||
            (!token1Mint && !token2Mint && !nativeSolAmount) ||
            !recipientWallet ||
            (token1Mint && !token1Amount) ||
            (token2Mint && !token2Amount) ||
            walletBalance < totalSolRequired()
          }
          className="w-full bg-black text-white py-3 rounded-xl hover:opacity-80 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <div className="flex items-center justify-center">
              <svg
                className="animate-spin h-5 w-5 mr-3 text-white"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                />
              </svg>
              Processing...
            </div>
          ) : (
            `Execute ${
              (token1Mint ? 1 : 0) +
              (token2Mint ? 1 : 0) +
              (nativeSolAmount ? 1 : 0)
            } Transaction(s)`
          )}
        </button>

        {signatures.length > 0 && (
          <div className="space-y-3">
            {signatures.map((sigObj, index) => (
              <div
                key={index}
                className={`p-3 text-sm rounded-xl ${
                  sigObj.type === "transfer"
                    ? "bg-green-100 text-green-800"
                    : "bg-blue-100 text-blue-800"
                }`}
              >
                {sigObj.type === "transfer" ? "🔄" : "🔄"} {sigObj.token}{" "}
                {sigObj.type === "transfer" ? "Transfer" : "Swap"} Successful!{" "}
                <a
                  href={`https://solscan.io/tx/${sigObj.signature}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold"
                >
                  View on Solscan
                </a>
                {sigObj.amount && (
                  <p className="text-xs mt-1">Amount: {sigObj.amount} SOL</p>
                )}
                <div className="mt-1 font-mono text-xs break-all">
                  TX: {sigObj.signature}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-xs text-gray-500 pt-4 border-t">
          <p className="font-semibold">How it works:</p>
          <ol className="list-decimal pl-4 mt-1 space-y-1">
            <li>Connect your wallet (Phantom, Solflare, etc.)</li>
            <li>
              <strong>Token 1</strong>: Enter mint address and SOL amount to
              swap
            </li>
            <li>
              <strong>Token 2</strong>: Enter mint address and SOL amount to
              swap
            </li>
            <li>
              <strong>Native SOL</strong>: Enter SOL amount to transfer directly
            </li>
            <li>Enter recipient wallet address</li>
            <li>
              Click "Execute X Transaction(s)" to process all selected actions
            </li>
            <li>Approve each transaction in your wallet</li>
          </ol>
          <p className="mt-2">
            <strong>Note:</strong> Each swap/transfer is processed in a separate
            transaction. Token2022 tokens are automatically detected and
            handled.
          </p>
        </div>
      </div>
    </div>
  );
};

export default function SwapPage() {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  return (
    <WalletProvider wallets={wallets} autoConnect>
      <WalletModalProvider>
        <SwapComponent />
      </WalletModalProvider>
    </WalletProvider>
  );
}
