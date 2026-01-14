import express from "express";
const router = express.Router();
import { auth ,validateAdminOrSubadminPermission} from "../middleware/authMiddleware.js";

import MainController from "../controller/mainController.js";

// router.post("/generateWallet", MainController.generateWallet);
router.post('/addNetwork',auth,validateAdminOrSubadminPermission("canCreate"), MainController.addNetwork);
router.get('/getNetworks',auth,validateAdminOrSubadminPermission("canRead"), MainController.getNetworks);
router.post("/createAndUpdateMainWallet",
    auth,validateAdminOrSubadminPermission("canCreate"),
     MainController.createAndUpdateMainWallet);
router.get("/getMainWallets",auth,validateAdminOrSubadminPermission("canCreate"), MainController.getMainWallets);
router.post("/createToken",auth,validateAdminOrSubadminPermission("canCreate"), MainController.createToken);
router.get("/getTokens",auth,validateAdminOrSubadminPermission("canRead"), MainController.getTokens);
// router.get("/saveLiquidityPools", MainController.saveLiquidityPools);
// router.get("/getTokensLiquidityPools", MainController.getTokensLiquidityPools);
router.post("/addLiquidityPool",auth,validateAdminOrSubadminPermission("canCreate"), MainController.addLiquidityPool);
router.get("/getPools",auth,validateAdminOrSubadminPermission("canRead"), MainController.getPools);

router.get('/getTokensWithPools', auth,validateAdminOrSubadminPermission("canRead"), MainController.getTokensWithPools);

router.post("/createWalletString",auth,validateAdminOrSubadminPermission("canCreate"), MainController.createWalletString);
router.post("/generatePoolWallets",
    auth,validateAdminOrSubadminPermission("canCreate"), 
    MainController.generatePoolWallets);
router.get("/reconcilation",auth,validateAdminOrSubadminPermission("canCreate"), MainController.reconcilation);
router.get("/getWalletInfo", MainController.getWalletInfo);
router.get("/getPublicKeyFromFile", MainController.getPublicKeyFromFile);
router.get("/fetchWalletPrivateKey", MainController.fetchWalletPrivateKey);
router.post("/updateWalletStatus",auth,validateAdminOrSubadminPermission("canCreate"), MainController.updateWalletStatus);

router.post("/addSymbol", auth, validateAdminOrSubadminPermission("canCreate"), MainController.addSymbol);
router.get("/getSymbols", auth, validateAdminOrSubadminPermission("canRead"), MainController.getSymbols);



export default router;

