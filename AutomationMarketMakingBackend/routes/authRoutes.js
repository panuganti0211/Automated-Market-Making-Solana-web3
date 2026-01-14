import express from "express";
const router = express.Router();
 
import authController from "../controller/AuthController 1.js";
import { auth, validateAdminOrSubadminPermission } from '../middleware/authMiddleware.js'
 
 
 
router.post('/signup', authController.signup);
router.post('/verifyRegistration', authController.verifyRegistration);
router.post('/login', authController.login);
router.post('/verifyLogin', authController.verifyLogin);
router.post('/logout', auth, authController.logout);
//here everything is in RBAC model- Role Based Access Control
router.get('/getUserActivity', auth, validateAdminOrSubadminPermission("canRead"), authController.getUserActivity);
router.post('/assignPermissions', auth, validateAdminOrSubadminPermission("canUpdate"), authController.assignPermissions);
router.get('/getAdminsAndSubAdmins', auth, validateAdminOrSubadminPermission("canRead"), authController.getAdminsAndSubAdmins);
router.delete('/deleteSubadmin', auth, validateAdminOrSubadminPermission("canDelete"), authController.deleteSubadmin);

 
 
export default router;
 