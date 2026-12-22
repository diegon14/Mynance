import express from 'express';
import { createAccount,
        getAccounts,
        getAccountById,
        getAccountBalance
 } from '../controller/accountController.js';

const router = express.Router();

router.post('/', createAccount);
router.get('/', getAccounts);
router.get('/:id', getAccountById);
router.get('/:id/balance', getAccountBalance);

export default router;