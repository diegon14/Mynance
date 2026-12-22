import express from 'express';

import {
    createAllocation,
    withdrawAllocation,
    getAllocations
} from '../controller/goalAllocationController.js';

const router = express.Router();

router.post('/', createAllocation);

router.post('/withdraw', withdrawAllocation);

router.get('/', getAllocations);

export default router;