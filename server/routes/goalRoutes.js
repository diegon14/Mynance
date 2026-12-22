import express from 'express'
import {
    createGoal,
    getGoals,
    getGoalById,
    deleteGoal
} from '../controller/goalController.js'

const router = express.Router();

router.post('/', createGoal);
router.get('/', getGoals);
router.get('/:id', getGoalById)
router.delete('/:id', deleteGoal)

export default router;