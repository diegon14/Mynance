import express from 'express'
import {
    createGoal,
    getGoals,
    getGoalById,
    deleteGoal,
    getGoalProgressById
} from '../controller/goalController.js'

const router = express.Router();

router.post('/', createGoal);
router.get('/', getGoals);
router.get('/:id', getGoalById);
router.delete('/:id', deleteGoal);
router.get('/:id/progress', getGoalProgressById);

export default router;