import express from 'express';
import { 
    postTransaction,
    getTransactions,
    getTransactionById,
    deleteTransaction
} from '../controller/transactionController.js';

const router = express.Router();

router.post('/', postTransaction);
router.get('/', getTransactions);
router.get('/:id', getTransactionById);
router.delete('/:id', deleteTransaction);

export default router;