import express from 'express';
import { createAccount,
        getAccounts,
        getAccountById
 } from '../controller/accountController.js';

const router = express.Router();

router.post('/', createAccount);
router.get('/', getAccounts);
router.get('/:id', getAccountById);

export default router;