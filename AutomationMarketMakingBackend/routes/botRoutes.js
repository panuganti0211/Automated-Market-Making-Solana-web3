import express from "express";
const router = express.Router();
import BotController from "../controller/BotController.js";
import { apiKeyAuth,auth ,validateAdminOrSubadminPermission} from "../middleware/authMiddleware.js";


router.post('/createSwapBot',auth,validateAdminOrSubadminPermission("canCreate"), BotController.createSwapBot);
router.post('/updateSwapBot',auth,validateAdminOrSubadminPermission("canCreate"), BotController.createSwapBot);
router.get('/getSwapBots',apiKeyAuth,auth,validateAdminOrSubadminPermission("canRead"), BotController.getSwapBots);
router.post('/botDeactivate',auth,validateAdminOrSubadminPermission("canCreate"), BotController.botDeactivate);

router.post('/createAndUpdateSettings',auth,validateAdminOrSubadminPermission("canCreate"), BotController.createAndUpdateSettings);
router.get('/getBotSettings',auth,validateAdminOrSubadminPermission("canRead"), BotController.getBotSettings);

router.get('/getEncryptionPassword', BotController.getEncryptionPassword);
router.get('/getPrivateKeyFromWallet', BotController.getPrivateKeyFromWallet);

 

export default router;
