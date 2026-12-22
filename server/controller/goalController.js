import db from '../database/db.js';

export const createGoal = (req, res) => {
    try {
        const {
            name,
            description,
            target_cents,
            deadline
        } = req.body;

        // Validate required fields
        if (!name || target_cents === undefined) {
            return res.status(400).json({
                error: 'Goal name and target amount are required.'
            });
        }

        // Validate name
        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({
                error: 'Goal name must be a non-empty string.'
            });
        }

        // Validate target amount
        if (!Number.isInteger(target_cents) || target_cents <= 0) {
            return res.status(400).json({
                error: 'Target amount must be a positive integer.'
            });
        }

        // Validate optional description
        if (description !== undefined && typeof description !== 'string') {
            return res.status(400).json({
                error: 'Description must be a string.'
            });
        }

        // Validate optional deadline
        if (deadline !== undefined && deadline !== null) {
            if (
                typeof deadline !== 'string' ||
                !/^\d{4}-\d{2}-\d{2}$/.test(deadline) ||
                !Number.isFinite(Date.parse(`${deadline}T00:00:00Z`)) ||
                new Date(`${deadline}T00:00:00Z`).toISOString().slice(0, 10) !== deadline
            ) {
                return res.status(400).json({
                    error: 'Deadline must be a valid date in YYYY-MM-DD format.'
                });
            }
        }

        const result = db.prepare(`
            INSERT INTO goals (
                name,
                description,
                target_cents,
                deadline
            )
            VALUES (?, ?, ?, ?)
        `).run(
            name.trim(),
            description?.trim() ?? '',
            target_cents,
            deadline ?? null
        );

        const goal = db.prepare(`
            SELECT * FROM goals
            WHERE id = ?
        `).get(result.lastInsertRowid);

        return res.status(201).json({
            message: 'Savings goal created successfully.',
            goal
        });

    } catch (error) {
        console.error('Error creating savings goal:', error);

        return res.status(500).json({
            error: 'Failed to create savings goal.'
        });
    }
};

export const getGoals = (req, res) => {
    try {
        const goals = db.prepare(`
            SELECT
                g.*,
                COALESCE(
                    SUM(
                        CASE
                            WHEN ga.action = 'allocate'
                                THEN ga.amount_cents
                            WHEN ga.action = 'withdraw'
                                THEN -ga.amount_cents
                            ELSE 0
                        END
                    ), 0
                ) AS current_savings_cents

            FROM goals g

            LEFT JOIN goal_allocations ga
                ON g.id = ga.goal_id

            GROUP BY g.id
            ORDER BY g.created_at DESC, g.id DESC
        `).all();

        const goalsWithProgress = goals.map(goal => {
            const remaining = Math.max(
                0,
                goal.target_cents - goal.current_savings_cents
            );

            const percentage = Math.min(
                100,
                Number((
                    (goal.current_savings_cents / goal.target_cents) * 100
                ).toFixed(2))
            );

            return {
                ...goal,
                remaining_cents: remaining,
                progress_percentage: percentage,
                completed: goal.current_savings_cents >= goal.target_cents
            };
        });

        return res.status(200).json({
            count: goalsWithProgress.length,
            goals: goalsWithProgress
        });

    } catch (error) {
        console.error('Error retrieving savings goals:', error);

        return res.status(500).json({
            error: 'Failed to retrieve savings goals.'
        });
    }
};

export const getGoalById = (req, res) => {
    try {
        const { id } = req.params;
        const goalId = Number(id);

        if (!Number.isInteger(goalId) || goalId <= 0) {
            return res.status(400).json({
                error: 'Invalid goal ID.'
            });
        }

        const goal = db.prepare(`
            SELECT *
            FROM goals
            WHERE id = ?
        `).get(goalId);

        if (!goal) {
            return res.status(404).json({
                error: 'Savings goal not found.'
            });
        }

        return res.status(200).json({
            goal
        });

    } catch (error) {
        console.error('Error retrieving savings goal:', error);

        return res.status(500).json({
            error: 'Failed to retrieve savings goal.'
        });
    }
};

export const deleteGoal = (req, res) => {
    try {
        const { id } = req.params;
        const goalId = Number(id);

        if (!Number.isInteger(goalId) || goalId <= 0) {
            return res.status(400).json({
                error: 'Invalid goal ID.'
            });
        }

        // Check whether goal exists
        const goal = db.prepare(`
            SELECT *
            FROM goals
            WHERE id = ?
        `).get(goalId);

        if (!goal) {
            return res.status(404).json({
                error: 'Savings goal not found.'
            });
        }

        // Check for existing allocations
        const allocations = db.prepare(`
            SELECT COUNT(*) AS count
            FROM goal_allocations
            WHERE goal_id = ?
        `).get(goalId);

        if (allocations.count > 0) {
            return res.status(409).json({
                error: 'Cannot delete a goal with existing allocations.'
            });
        }

        db.prepare(`
            DELETE FROM goals
            WHERE id = ?
        `).run(goalId);

        return res.status(200).json({
            message: 'Savings goal deleted successfully.',
            goal
        });

    } catch (error) {
        console.error('Error deleting savings goal:', error);

        return res.status(500).json({
            error: 'Failed to delete savings goal.'
        });
    }
};

const getGoalProgress = db.prepare(`
    SELECT
        g.id,
        g.name,
        g.target_cents,
        g.status,

        COALESCE(
            SUM(
                CASE
                    WHEN ga.action = 'allocate'
                        THEN ga.amount_cents
                    WHEN ga.action = 'withdraw'
                        THEN -ga.amount_cents
                    ELSE 0
                END
            ), 0
        ) AS current_savings_cents

    FROM goals g
    LEFT JOIN goal_allocations ga
        ON g.id = ga.goal_id

    WHERE g.id = ?

    GROUP BY g.id
`);

export const getGoalProgressById = (req, res) => {
    try {
        const goalId = Number(req.params.id);

        if (!Number.isInteger(goalId) || goalId <= 0) {
            return res.status(400).json({
                error: 'Invalid goal ID.'
            });
        }

        const goal = getGoalProgress.get(goalId);

        if (!goal) {
            return res.status(404).json({
                error: 'Savings goal not found.'
            });
        }

        const currentSavings = goal.current_savings_cents;
        const target = goal.target_cents;

        const remaining = Math.max(0, target - currentSavings);

        const percentage = Math.min(
            100,
            Number(((currentSavings / target) * 100).toFixed(2))
        );

        const completed = currentSavings >= target;

        return res.status(200).json({
            goal: {
                id: goal.id,
                name: goal.name,
                status: goal.status,
                target_cents: target,
                current_savings_cents: currentSavings,
                remaining_cents: remaining,
                progress_percentage: percentage,
                completed
            }
        });

    } catch (error) {
        console.error('Error calculating goal progress:', error);

        return res.status(500).json({
            error: 'Failed to calculate goal progress.'
        });
    }
};
