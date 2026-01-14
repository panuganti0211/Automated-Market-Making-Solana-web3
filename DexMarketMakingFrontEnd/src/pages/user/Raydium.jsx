import { useState, useEffect } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import { FaChevronDown, FaInfoCircle, FaTint, FaChevronUp, FaSpinner, FaPlus, FaTimes, FaHistory, FaEye, FaEyeSlash, FaCopy } from "react-icons/fa"
import { subAdminAPI } from "../../services/api"
import toast from "react-hot-toast"

const formatNumber = (value) => {
  if (!value) return value
  const str = String(value)
  const numStr = str.replace(/[$,]/g, "")
  const num = parseFloat(numStr)
  
  if (isNaN(num)) return value
  
  const prefix = str.includes("$") ? "$" : ""
  
  if (num >= 1e9) {
    return `${prefix}${(num / 1e9).toFixed(2)}B`
  } else if (num >= 1e6) {
    return `${prefix}${(num / 1e6).toFixed(2)}M`
  } else if (num >= 1e3) {
    return `${prefix}${(num / 1e3).toFixed(2)}K`
  }
  
  return value
}



export default function Raydium() {
    const navigate = useNavigate()
  const location = useLocation()
  const [wallets, setWallets] = useState([])
  const [selectedWallet, setSelectedWallet] = useState(location.state?.walletId || null)
  const [showAddWalletModal, setShowAddWalletModal] = useState(false)
  const [formData, setFormData] = useState({ name: "", privateKey: "", address: "", status: true })
  const [editingWallet, setEditingWallet] = useState(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [poolDetails, setPoolDetails] = useState(null)
  const [loadingPoolDetails, setLoadingPoolDetails] = useState(false)
  const [expandedPosition, setExpandedPosition] = useState(null)
  const [harvestingId, setHarvestingId] = useState(null)
  const [tokenFilter, setTokenFilter] = useState("all")
  const [loadingWallets, setLoadingWallets] = useState(false)
  const [addingWallet, setAddingWallet] = useState(false)
  const [visiblePrivateKeys, setVisiblePrivateKeys] = useState({})

  useEffect(() => {
    fetchWallets()
  }, [])

  useEffect(() => {
    if (selectedWallet && wallets.length > 0) {
      const selectedWalletData = wallets.find((w) => w._id === selectedWallet)
      if (selectedWalletData) {
        fetchPoolDetails(selectedWalletData.address)
      }
    } else {
      setPoolDetails(null)
    }
  }, [selectedWallet, wallets])

  const fetchWallets = async () => {
    setLoadingWallets(true)
    try {
      const response = await subAdminAPI.getWallets()
      if (response && response.status === 200) {
        const walletsData = response.data.data || []
        setWallets(walletsData)
      }
    } catch (error) {
      console.error("Error fetching wallets:", error)
      toast.error("Failed to fetch wallets")
    } finally {
      setLoadingWallets(false)
    }
  }

  const fetchPoolDetails = async (walletAddress) => {
    setLoadingPoolDetails(true)
    try {
      const response = await subAdminAPI.getWalletPoolDetails(walletAddress)
      if (response && response.status === 200) {
        setPoolDetails(response.data.data || {})
      }
    } catch (error) {
      console.error("Error fetching pool details:", error)
      toast.error("Failed to fetch pool details")
      setPoolDetails(null)
    } finally {
      setLoadingPoolDetails(false)
    }
  }

  const handleAddWallet = async () => {
    if (!formData.name || !formData.address) {
      toast.error("Please fill in all required fields")
      return
    }

    if (!isEditMode && !formData.privateKey) {
      toast.error("Private key is required for new wallets")
      return
    }

    setAddingWallet(true)
    try {
      const payload = {
        name: formData.name,
        address: formData.address,
        status: formData.status,
      }

      if (isEditMode && editingWallet) {
        payload._id = editingWallet._id
        if (formData.privateKey) {
          payload.privateKey = formData.privateKey
        } else {
          payload.privateKey = editingWallet.privateKey || ""
        }
      } else {
        payload.privateKey = formData.privateKey
      }

      const response = await subAdminAPI.addWallet(payload)

      if (response && (response.status === 200 || response.status === 201)) {
        toast.success(isEditMode ? "Wallet updated successfully!" : "Wallet added successfully!")
        
        if (isEditMode && editingWallet) {
          setWallets(prevWallets => 
            prevWallets.map(w => 
              w._id === editingWallet._id 
                ? { ...w, ...formData }
                : w
            )
          )
        } else {
          const newWallet = {
            _id: response.data.data?._id || new Date().getTime().toString(),
            ...formData
          }
          setWallets(prevWallets => [...prevWallets, newWallet])
        }
        
        setFormData({ name: "", privateKey: "", address: "", status: true })
        setShowAddWalletModal(false)
        setIsEditMode(false)
        setEditingWallet(null)
      }
    } catch (error) {
      console.error("Error adding wallet:", error)
      toast.error(error.response?.data?.message || "Failed to add wallet")
    } finally {
      setAddingWallet(false)
    }
  }

  const connected = wallets.length > 0 && selectedWallet !== null

  const handleHarvest = async (positionId) => {
    setHarvestingId(positionId)
    // TODO: Call harvest API endpoint
    setTimeout(() => setHarvestingId(null), 3000)
  }

  const handleHarvestAll = async () => {
    // TODO: Implement harvest all functionality
    console.log("Harvesting all positions...")
  }

  const togglePosition = (id) => {
    setExpandedPosition(expandedPosition === id ? null : id)
  }

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text)
    toast.success("Copied to clipboard!")
  }

  const togglePrivateKeyVisibility = (walletId) => {
    setVisiblePrivateKeys(prev => ({
      ...prev,
      [walletId]: !prev[walletId]
    }))
  }

  const handleEditWallet = (wallet) => {
    setEditingWallet(wallet)
    setFormData({
      name: wallet.name,
      privateKey: wallet.privateKey || "",
      address: wallet.address,
      status: wallet.status || true
    })
    setIsEditMode(true)
    setShowAddWalletModal(true)
  }

  const handleCloseModal = () => {
    setShowAddWalletModal(false)
    setIsEditMode(false)
    setEditingWallet(null)
    setFormData({ name: "", privateKey: "", address: "", status: true })
  }

  const handleToggleWalletStatus = async (wallet) => {
    try {
      const newStatus = !wallet.status
      await subAdminAPI.updateWalletStatus(wallet._id, newStatus)
      
      setWallets(prevWallets =>
        prevWallets.map(w =>
          w._id === wallet._id
            ? { ...w, status: newStatus }
            : w
        )
      )
      
      toast.success(`Wallet status updated to ${newStatus ? 'True' : 'False'}`)
    } catch (error) {
      console.error("Error updating wallet status:", error)
      toast.error("Failed to update wallet status")
    }
  }

  const positions = poolDetails?.positions || []

  const totalPendingYield = poolDetails?.totalYield || positions.reduce((sum, pos) => {
    const yieldValue = pos.pendingRewards?.total_usd || 0
    return sum + (isNaN(yieldValue) ? 0 : yieldValue)
  }, 0)

  const calculateWalletOverview = () => {
    if (!poolDetails) {
      return {
        assetsByPool: [],
        totalAssetsByPool: 0,
        assetsByToken: [],
        idleTokens: [],
        totalIdleTokens: 0,
        sol: null,
      }
    }

    const positions = poolDetails.positions || []
    
    if (positions.length === 0) {
      return {
        assetsByPool: [],
        totalAssetsByPool: 0,
        assetsByToken: [],
        idleTokens: [],
        totalIdleTokens: 0,
        sol: poolDetails.idleTokens?.sol || null,
      }
    }

    const poolColors = [
      "from-blue-500 to-cyan-400",
      "from-purple-500 to-pink-400",
      "from-cyan-500 to-teal-400",
      "from-orange-500 to-red-400",
    ]

    const assetsByPool = positions.map((pos, idx) => {
      const posValue = pos.positionValueUSD || 0
      return {
        name: `${pos.tokenA?.symbol || "Unknown"}/${pos.tokenB?.symbol || "Unknown"}`,
        value: posValue,
        color: poolColors[idx % poolColors.length],
      }
    })

    const totalAssetsByPool = assetsByPool.reduce((sum, a) => sum + a.value, 0)
    const assetsByPoolWithPercentage = assetsByPool.map((a) => ({
      ...a,
      percentage: totalAssetsByPool > 0 ? (a.value / totalAssetsByPool) * 100 : 0,
    }))

    const idleTokensFromApi = poolDetails.idleTokens || {}
    const idleTokensList = []

    if (idleTokensFromApi.tokens && Array.isArray(idleTokensFromApi.tokens)) {
      idleTokensList.push(...idleTokensFromApi.tokens.map(t => ({
        symbol: t.symbol,
        amount: t.amount,
        value: t.valueUsd,
        mint: t.mint,
        priceUsd: t.priceUsd,
      })))
    }

    const totalIdleTokens = parseFloat(idleTokensFromApi.total) || idleTokensList.reduce((sum, t) => sum + (t.value || 0), 0)

    return {
      assetsByPool: assetsByPoolWithPercentage,
      totalAssetsByPool,
      assetsByToken: [],
      idleTokens: idleTokensList,
      totalIdleTokens,
      sol: idleTokensFromApi.sol || null,
    }
  }

  const walletOverview = calculateWalletOverview()

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto w-full px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-8">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center">
                  <FaTint className="w-5 h-5 text-white" />
                </div>
                <span className="text-xl font-bold text-blue-600">Raydium</span>
              </div>
            </div>

              <div className="flex items-center gap-3">
     
              <button
                onClick={() => {
                  setFormData({ name: "", privateKey: "", address: "", status: true })
                  setIsEditMode(false)
                  setEditingWallet(null)
                  setShowAddWalletModal(true)
                }}
                disabled={loadingWallets}
                className="bg-cyan-500 text-white rounded-lg px-4 py-2 h-10 text-sm font-semibold flex items-center gap-2 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FaPlus className="w-4 h-4" />
                Add Wallet
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-6 py-8">
        {loadingWallets ? (
          <div className="text-center py-12">
            <FaSpinner className="w-8 h-8 text-cyan-500 animate-spin mx-auto mb-4" />
            <p className="text-slate-600">Loading wallets...</p>
          </div>
        ) : wallets.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-600 mb-4">No wallets added yet. Click "Add Wallet" to get started.</p>
          </div>
        ) : !connected ? (
          <div className="bg-white rounded-xl shadow p-4 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-900">S.No</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-900">Wallet Name</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-900">Wallet Address</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-900">Status</th>
                  {/* <th className="px-6 py-4 text-center text-sm font-semibold text-slate-900">Private Key</th> */}
                  <th className="px-6 py-4 text-center text-sm font-semibold text-slate-900">Action</th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((wallet, index) => (
                  <tr
                    key={wallet._id || index}
                    className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-6 py-4 text-center text-sm font-medium text-slate-900">{index + 1}</td>
                    <td className="px-6 py-4 text-center text-sm font-medium text-slate-900">{wallet.name}</td>
                    <td className="px-6 py-4 text-center text-sm font-medium text-slate-900">
                      <button
                        onClick={() => wallet.address && copyToClipboard(wallet.address)}
                        disabled={!wallet.address}
                        className="inline-flex items-center gap-2 text-cyan-600 hover:text-cyan-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="font-mono text-xs">{wallet.address ? `${wallet.address.substring(0, 8)}...${wallet.address.substring(wallet.address.length - 8)}` : "N/A"}</span>
                        <FaCopy className="w-4 h-4" />
                      </button>
                    </td>
                    <td className="px-6 py-4 text-center text-sm">
                      <button
                        onClick={() => handleToggleWalletStatus(wallet)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer hover:opacity-80 transition-opacity ${
                          wallet.status === true 
                            ? 'bg-green-100 text-green-800' 
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {wallet.status === true ? 'True' : 'False'}
                      </button>
                    </td>
                    {/* <td className="px-6 py-4 text-center text-xs font-mono text-slate-500">
                      <button
                        onClick={() => togglePrivateKeyVisibility(wallet._id)}
                        className="inline-flex items-center gap-2 hover:text-slate-900 transition-colors"
                      >
                        {visiblePrivateKeys[wallet._id] ? (
                          <>
                            <span className="font-mono">{wallet.privateKey || "null"}</span>
                            <FaEyeSlash className="w-4 h-4" />
                          </>
                        ) : (
                          <>
                            <span className="font-mono">{"•".repeat(16)}</span>
                            <FaEye className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </td> */}
                    <td className="px-6 py-4 text-center flex gap-2 justify-center">
                      <button
                        onClick={() => setSelectedWallet(wallet._id)}
                        className="bg-cyan-600 text-white hover:bg-cyan-700 rounded px-4 py-2 text-sm font-medium transition-colors"
                      >
                        Open
                      </button>
                      <button
                        onClick={() => handleEditWallet(wallet)}
                        className="bg-blue-600 text-white hover:bg-blue-700 rounded px-4 py-2 text-sm font-medium transition-colors"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-4xl font-bold text-blue-600 mb-2">My Portfolio</h1>
                <div className="flex flex-col gap-1">
                  <p className="text-sm text-slate-500">
                    Wallet Name: <span className="font-medium text-slate-900">{wallets.find((w) => w._id === selectedWallet)?.name}</span>
                  </p>
                  <p className="text-sm text-slate-500">
                    WalletAddress : <span className="font-mono text-indigo-600 font-medium">{wallets.find((w) => w._id === selectedWallet)?.address}</span>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedWallet(null)}
                className="text-slate-600 hover:text-slate-900 font-medium"
              >
                ← Back to Wallets
              </button>
            </div>

            {loadingPoolDetails ? (
              <div className="text-center py-12">
                <FaSpinner className="w-8 h-8 text-cyan-500 animate-spin mx-auto mb-4" />
                <p className="text-slate-600">Loading pool details...</p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-slate-800">Wallet Tokens</h2>
                  <div className="text-right">
                    <p className="text-lg font-bold text-slate-800">Total</p>
                    <p className="text-2xl font-bold text-cyan-600">${walletOverview.totalIdleTokens.toFixed(2)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {walletOverview.sol && (
                    <div className="bg-white rounded-xl shadow border border-slate-100 overflow-hidden hover:shadow-lg transition-shadow">
                      <div className="bg-gradient-to-br from-cyan-50 to-blue-50 px-8 py-7 border-b border-slate-200 flex items-center justify-between">
                        <div>
                          <p className="font-semibold text-slate-900">SOL</p>
                          <p className="text-xs text-slate-500 mt-0.5">{walletOverview.sol.amount.toFixed(6)} SOL</p>
                        </div>
                        <p className="font-bold text-slate-900 text-right">${walletOverview.sol.valueUsd.toFixed(6)}</p>
                      </div>
                    </div>
                  )}

                  {walletOverview.idleTokens.map((token) => (
                    <div
                      key={token.mint}
                      className="bg-white rounded-xl shadow border border-slate-100 overflow-hidden hover:shadow-lg transition-shadow"
                    >
                      <div className="bg-gradient-to-br from-cyan-50 to-blue-50 px-5 py-7 border-b border-slate-200 flex items-center justify-between">
                        <div>
                          <p className="font-semibold text-slate-900">{token.symbol} ({token.priceUsd ? `$${token.priceUsd.toFixed(6)}` : 'N/A'})</p>
                          <p className="text-xs text-slate-600 mt-0.5">{token.amount.toFixed(6)} {token.symbol}</p>
                        </div>
                        <p className="font-bold text-slate-900 text-right">${(token.value || 0).toFixed(6)}</p>
                      </div>
                    </div>
                  ))}

                  {walletOverview.idleTokens.length === 0 && !walletOverview.sol && (
                    <div className="col-span-full text-center py-8">
                      <p className="text-slate-500 text-sm">No tokens available</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* My Position section */}
            {connected && !loadingPoolDetails && (
              <div className="max-w-7xl mx-auto w-full px-6 py-8">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <h2 className="text-xl font-semibold text-slate-900">My Position</h2>
                    <select defaultValue="all" className="w-24 bg-slate-50 border border-slate-200 text-slate-900 rounded-lg h-8 text-sm p-1">
                      <option value="all">All</option>
                    </select>
                    <button
                      onClick={() => navigate("/harvested-pools", { state: { walletId: selectedWallet, walletAddress: wallets.find(w => w._id === selectedWallet)?.address } })}
                      className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-lg px-4 h-8 font-semibold text-sm transition-all duration-200"
                    >
                      <FaHistory className="w-4 h-4" />
                      <span>Harvested Pools</span>
                    </button>
                    <button
                      onClick={() => navigate("/reback-data", { state: { walletId: selectedWallet, walletAddress: wallets.find(w => w._id === selectedWallet)?.address } })}
                      className="flex items-center gap-2 bg-gradient-to-r from-green-600 to-teal-600 hover:from-green-700 hover:to-teal-700 text-white rounded-lg px-4 h-8 font-semibold text-sm transition-all duration-200"
                    >
                      <FaHistory className="w-4 h-4" />
                      <span>Reback Data</span>
                    </button>
                    <button
                      onClick={() => navigate("/deposit-history", { state: { walletId: selectedWallet, walletAddress: wallets.find(w => w._id === selectedWallet)?.address } })}
                      className="flex items-center gap-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-lg px-4 h-8 font-semibold text-sm transition-all duration-200"
                    >
                      <FaHistory className="w-4 h-4" />
                      <span>Deposit History</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-4">
                    {/* Total Yield Display */}
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-slate-500 font-medium">Total Yield</span>
                      <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-4 py-2 rounded-lg">
                        <span className="text-sm font-bold">${totalPendingYield}</span>
                        {/* <FaInfoCircle className="w-4 h-4 text-emerald-200" /> */}
                      </div>
                    </div>
                    {/* <button
                      onClick={handleHarvestAll}
                      className="bg-cyan-500 text-white hover:bg-cyan-600 rounded-lg px-6 h-10 font-semibold"
                    >
                      Harvest All
                    </button> */}
                  </div>
                </div>

                <div className="text-sm font-medium text-slate-700 bg-slate-100 px-4 py-2 rounded-lg">CLMM</div>

                <div className="space-y-3">
                  {positions.map((position) => (
                    <div key={position.nftMint} className="bg-white rounded-xl shadow overflow-hidden">
                      <div>
                        <div className="p-5 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition-colors" onClick={() => togglePosition(position.nftMint)}>
                        <div className="flex items-center gap-4 flex-1">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {position.tokenA.symbol}/{position.tokenB.symbol}
                            </p>
                            <p className="text-xs text-slate-500">ID: {position.poolId}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-6">
                          <div className="text-right">
                            <p className="text-sm font-medium text-slate-900">${position.pendingRewards?.total_usd?.toFixed(6) || "0.00"}</p>
                            {/* <p className="text-xs text-slate-500">Pending Rewards</p> */}
                          </div>

                          <div className="text-right">
                            {/* <div className="flex items-center gap-1">
                              <span className={`text-xs px-2 py-1 rounded bg-blue-100 text-blue-800`}>
                                {position.poolName}
                              </span>
                            </div> */}
                             <div className="flex items-center gap-1">
                            <p className="font-semibold text-slate-900 text-sm">PriceRange:</p>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">{position.priceRange}</p>
                          </div>

                          {/* {expandedPosition === position.nftMint && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleHarvest(position.nftMint)
                              }}
                              disabled={harvestingId === position.nftMint}
                              className="bg-cyan-600 text-white hover:bg-cyan-700 disabled:opacity-50 rounded-lg px-3 py-2 font-semibold text-sm whitespace-nowrap"
                            >
                              {harvestingId === position.nftMint ? (
                                <>
                                  <FaSpinner className="w-3 h-3 mr-1 animate-spin inline" />
                                  Harvesting...
                                </>
                              ) : (
                                "Harvest Position"
                              )}
                            </button>
                          )} */}

                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              togglePosition(position.nftMint)
                            }}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                          >
                            {expandedPosition === position.nftMint ? (
                              <FaChevronUp className="w-5 h-5 text-slate-600" />
                            ) : (
                              <FaChevronDown className="w-5 h-5 text-slate-600" />
                            )}
                          </button>
                        </div>
                      </div>

                      {expandedPosition === position.nftMint && (
                        <div className="bg-slate-50 border-t border-slate-100 p-3 space-y-2">
                          <div className="grid grid-cols-3 gap-2">
                            <div className="bg-white rounded-lg p-2 flex items-center justify-between">
                              <p className="bg-slate-200 text-slate-900 px-2 py-0.5 rounded text-xs font-semibold">Tick Range</p>
                              <p className="text-xs text-slate-900">{position.tickLower} to {position.tickUpper}</p>
                            </div>

                            <div className="bg-white rounded-lg p-2 flex items-center justify-between">
                              <p className="bg-slate-200 text-slate-900 px-2 py-0.5 rounded text-xs font-semibold">Pool Liquidity</p>
                              <p className="text-xs text-slate-900">{position.stats?.poolLiquidityUsd?.toFixed(6) || "0.00"}</p>
                            </div>

                            <div className="bg-white rounded-lg p-2 flex items-center justify-between">
                              <p className="bg-slate-200 text-slate-900 px-2 py-0.5 rounded text-xs font-semibold">24h Volume</p>
                              <p className="text-xs text-slate-900">{position.stats?.volume24h ?? "0"}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div className="bg-white rounded-lg p-2 flex items-center justify-between">
                              <p className="bg-slate-200 text-slate-900 px-2 py-0.5 rounded text-xs font-semibold">24h Fees</p>
                              <p className="text-xs text-slate-900">{position.stats?.fee24h ?? "0"}</p>
                            </div>

                            <div className="bg-white rounded-lg p-2 flex items-center justify-between">
                              <p className="bg-slate-200 text-slate-900 px-2 py-0.5 rounded text-xs font-semibold">Price Lower</p>
                              <p className="text-xs text-slate-900">{position.priceLower?.toFixed(8) || "0"}</p>
                            </div>

                            <div className="bg-white rounded-lg p-2 flex items-center justify-between">
                              <p className="bg-slate-200 text-slate-900 px-2 py-0.5 rounded text-xs font-semibold">Price Upper</p>
                              <p className="text-xs text-slate-900">{position.priceUpper?.toFixed(8) || "0"}</p>
                            </div>
                          </div>

                          <p className="font-semibold text-xs text-slate-900 mb-2">Pending Rewards</p>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                              <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-slate-900 text-sm">{position.tokenA.symbol}</p>
                                <div className="text-right flex-shrink-0">
                                  <p className="text-xs text-slate-900">{position.pendingRewards?.tokenA?.amount?.toFixed(6) || "0"} {position.tokenA.symbol} ( $ {position.pendingRewards?.tokenA?.usd?.toFixed(6) || "0.00"} )</p>
                                </div>
                              </div>
                            </div>

                            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                              <div className="flex items-center justify-between gap-3">
                                <p className="font-semibold text-slate-900 text-sm">{position.tokenB.symbol}</p>
                                <div className="text-right flex-shrink-0">
                                  <p className="text-xs text-slate-900">{position.pendingRewards?.tokenB?.amount?.toFixed(6) || "0"} {position.tokenB.symbol} ( $ {position.pendingRewards?.tokenB?.usd?.toFixed(6) || "0.00"} )</p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            </div>
            )}
          </div>
        )}
      </main>

      {showAddWalletModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg max-w-lg w-full mx-4 p-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-slate-900">{isEditMode ? "Edit Wallet" : "Add Wallet"}</h3>
              <button
                onClick={handleCloseModal}
                className="text-slate-500 hover:text-slate-700"
              >
                <FaTimes className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-900 mb-2">Wallet Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., My Wallet"
                  className="w-full border border-slate-200 rounded-lg px-4 py-2 text-slate-900 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-900 mb-2">Address</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Enter wallet address"
                  className="w-full border border-slate-200 rounded-lg px-4 py-2 text-slate-900 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-900 mb-2">
                  Private Key {!isEditMode && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="password"
                  value={formData.privateKey}
                  onChange={(e) => setFormData({ ...formData, privateKey: e.target.value })}
                  placeholder={isEditMode ? "Leave blank to keep existing key, or enter new key" : "Enter your private key"}
                  className="w-full border border-slate-200 rounded-lg px-4 py-2 text-slate-900 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                {isEditMode && (
                  <p className="text-xs text-slate-500 mt-1">Optional: Leave blank to keep the existing private key</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-900 mb-2">Status</label>
                <select
                  value={String(formData.status)}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value === "true" })}
                  className="w-full border border-slate-200 rounded-lg px-4 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="true">True</option>
                  <option value="false">False</option>
                </select>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={handleCloseModal}
                disabled={addingWallet}
                className="flex-1 border border-slate-200 text-slate-900 rounded-lg px-4 py-2 font-medium hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={handleAddWallet}
                disabled={addingWallet}
                className="flex-1 bg-gradient-to-r from-cyan-400 to-blue-500 text-white rounded-lg px-4 py-2 font-medium hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {addingWallet ? (
                  <>
                    <FaSpinner className="w-4 h-4 animate-spin" />
                    {isEditMode ? "Updating..." : "Adding..."}
                  </>
                ) : (
                  isEditMode ? "Update Wallet" : "Add Wallet"
                )}
              </button>
            </div>
          </div>
        </div>
      )}


    </div>
  )
}
