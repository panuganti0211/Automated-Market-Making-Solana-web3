import express from "express";
const router = express.Router();

import WalletSoltoPairController from "../controller/walletSoltoPair 3.js";

router.get("/getBalances", WalletSoltoPairController.getBalances);
router.post("/rebalanceWalletsScript", WalletSoltoPairController.rebalanceWalletsScript);


export default router
 