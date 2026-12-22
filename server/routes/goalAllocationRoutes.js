import express from 'express';

import {
    createAllocation,
    withdrawAllocation
} from '../controller/goalAllocationController.js';

const router = express.Router();

router.post('/', createAllocation);

router.post('/withdraw', withdrawAllocation);

export default router;