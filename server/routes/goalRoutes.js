import express from 'express'
import {
    createGoal,
    getGoals,
    getGoalById
} from '../controller/goalController.js'

const router = express.Router();

router.post('/', createGoal);
router.get('/', getGoals);
router.get('/:id', getGoalById)

export default router;