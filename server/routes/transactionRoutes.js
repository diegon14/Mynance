import express from 'express';
import { 
    postTransaction,
    getTransactions,
    getTransactionById
} from '../controller/transactionController.js';

const router = express.Router();

router.post('/', postTransaction);
router.get('/', getTransactions);
router.get('/:id', getTransactionById);

export default router;