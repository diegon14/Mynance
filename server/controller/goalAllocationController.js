import db from '../database/db.js';

export const createAllocation = (req, res) => {
    try {
        const {
            goal_id,
            account_id,
            amount_cents,
            date
        } = req.body;

        // Validate required fields
        if (
            goal_id === undefined ||
            account_id === undefined ||
            amount_cents === undefined ||
            !date
        ) {
            return res.status(400).json({
                error: 'Goal ID, account ID, amount and date are required.'
            });
        }

        // Validate IDs
        if (
            !Number.isInteger(goal_id) || goal_id <= 0 ||
            !Number.isInteger(account_id) || account_id <= 0
        ) {
            return res.status(400).json({
                error: 'Invalid goal ID or account ID.'
            });
        }

        // Validate amount
        if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
            return res.status(400).json({
                error: 'Amount must be a positive integer.'
            });
        }

        // Validate date
        if (
            typeof date !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ||
            new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
        ) {
            return res.status(400).json({
                error: 'Date must be a valid date in YYYY-MM-DD format.'
            });
        }

        // Perform validation and insertion atomically
        const createAllocationTransaction = db.transaction(() => {

            // Check account
            const account = db.prepare(`
                SELECT id, name
                FROM accounts
                WHERE id = ?
            `).get(account_id);

            if (!account) {
                return {
                    status: 404,
                    body: { error: 'Account not found.' }
                };
            }

            // Check goal
            const goal = db.prepare(`
                SELECT id, name, status, target_cents
                FROM goals
                WHERE id = ?
            `).get(goal_id);

            if (!goal) {
                return {
                    status: 404,
                    body: { error: 'Savings goal not found.' }
                };
            }

            // Only active goals can receive allocations
            if (goal.status !== 'active') {
                return {
                    status: 409,
                    body: {
                        error: 'Cannot allocate money to a completed goal.'
                    }
                };
            }

            // Calculate current savings for this goal
            const goalSavings = db.prepare(`
                SELECT
                    COALESCE(
                        SUM(
                            CASE
                                WHEN action = 'allocate'
                                    THEN amount_cents
                                WHEN action = 'withdraw'
                                    THEN -amount_cents
                                ELSE 0
                            END
                        ), 0
                    ) AS current_savings
                FROM goal_allocations
                WHERE goal_id = ?
            `).get(goal_id);

            // Calculate remaining goal amount
            const remainingGoalAmount = Math.max(
                0,
                goal.target_cents - goalSavings.current_savings
            );

            // Prevent allocation beyond goal target
            if (amount_cents > remainingGoalAmount) {
                return {
                    status: 409,
                    body: {
                        error: 'Allocation exceeds the remaining goal amount.',
                        remaining_goal_cents: remainingGoalAmount
                    }
                };
            }

            // Calculate account balance
            const balance = db.prepare(`
                SELECT
                    COALESCE(
                        SUM(
                            CASE
                                WHEN type IN ('opening_balance', 'income')
                                    THEN amount_cents
                                WHEN type = 'expense'
                                    THEN -amount_cents
                                ELSE 0
                            END
                        ), 0
                    ) AS total_balance
                FROM transactions
                WHERE account_id = ?
            `).get(account_id);

            // Calculate currently reserved money
            const reserved = db.prepare(`
                SELECT
                    COALESCE(
                        SUM(
                            CASE
                                WHEN action = 'allocate'
                                    THEN amount_cents
                                WHEN action = 'withdraw'
                                    THEN -amount_cents
                                ELSE 0
                            END
                        ), 0
                    ) AS reserved_balance
                FROM goal_allocations
                WHERE account_id = ?
            `).get(account_id);

            const availableBalance =
                balance.total_balance - reserved.reserved_balance;

            // Prevent allocation beyond available account balance
            if (amount_cents > availableBalance) {
                return {
                    status: 409,
                    body: {
                        error: 'Insufficient available balance.',
                        available_cents: availableBalance
                    }
                };
            }

            // Insert allocation
            const result = db.prepare(`
                INSERT INTO goal_allocations (
                    goal_id,
                    account_id,
                    amount_cents,
                    action,
                    date
                )
                VALUES (?, ?, ?, 'allocate', ?)
            `).run(
                goal_id,
                account_id,
                amount_cents,
                date
            );

            // Retrieve newly created allocation
            const allocation = db.prepare(`
                SELECT *
                FROM goal_allocations
                WHERE id = ?
            `).get(result.lastInsertRowid);

            return {
                status: 201,
                body: {
                    message: 'Money allocated successfully.',
                    allocation,
                    available_cents: availableBalance - amount_cents,
                    remaining_goal_cents: remainingGoalAmount - amount_cents
                }
            };
        });

        const result = createAllocationTransaction();

        return res.status(result.status).json(result.body);

    } catch (error) {
        console.error('Error creating allocation:', error);

        return res.status(500).json({
            error: 'Failed to create allocation.'
        });
    }
};

export const withdrawAllocation = (req, res) => {
    try {
        const {
            goal_id,
            account_id,
            amount_cents,
            date
        } = req.body;

        // Validate required fields
        if (
            goal_id === undefined ||
            account_id === undefined ||
            amount_cents === undefined ||
            !date
        ) {
            return res.status(400).json({
                error: 'Goal ID, account ID, amount and date are required.'
            });
        }

        // Validate IDs
        if (
            !Number.isInteger(goal_id) || goal_id <= 0 ||
            !Number.isInteger(account_id) || account_id <= 0
        ) {
            return res.status(400).json({
                error: 'Invalid goal ID or account ID.'
            });
        }

        // Validate amount
        if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
            return res.status(400).json({
                error: 'Amount must be a positive integer.'
            });
        }

        // Validate date
        if (
            typeof date !== 'string' ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) ||
            new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date
        ) {
            return res.status(400).json({
                error: 'Date must be a valid date in YYYY-MM-DD format.'
            });
        }

        // Perform checks and withdrawal atomically
        const withdrawTransaction = db.transaction(() => {

            // Check account
            const account = db.prepare(`
                SELECT id FROM accounts
                WHERE id = ?
            `).get(account_id);

            if (!account) {
                return {
                    status: 404,
                    body: { error: 'Account not found.' }
                };
            }

            // Check goal
            const goal = db.prepare(`
                SELECT id, name
                FROM goals
                WHERE id = ?
            `).get(goal_id);

            if (!goal) {
                return {
                    status: 404,
                    body: { error: 'Savings goal not found.' }
                };
            }

            // Calculate amount currently reserved for this goal/account
            const reserved = db.prepare(`
                SELECT
                    COALESCE(
                        SUM(
                            CASE
                                WHEN action = 'allocate'
                                    THEN amount_cents
                                WHEN action = 'withdraw'
                                    THEN -amount_cents
                                ELSE 0
                            END
                        ), 0
                    ) AS reserved_balance
                FROM goal_allocations
                WHERE goal_id = ? AND account_id = ?
            `).get(goal_id, account_id);

            // Prevent withdrawing more than reserved
            if (amount_cents > reserved.reserved_balance) {
                return {
                    status: 409,
                    body: {
                        error: 'Insufficient reserved balance for this goal.',
                        reserved_cents: reserved.reserved_balance
                    }
                };
            }

            // Record withdrawal
            const result = db.prepare(`
                INSERT INTO goal_allocations (
                    goal_id,
                    account_id,
                    amount_cents,
                    action,
                    date
                )
                VALUES (?, ?, ?, 'withdraw', ?)
            `).run(
                goal_id,
                account_id,
                amount_cents,
                date
            );

            const allocation = db.prepare(`
                SELECT *
                FROM goal_allocations
                WHERE id = ?
            `).get(result.lastInsertRowid);

            return {
                status: 201,
                body: {
                    message: 'Money withdrawn from savings goal successfully.',
                    allocation,
                    remaining_reserved_cents:
                        reserved.reserved_balance - amount_cents
                }
            };
        });

        const result = withdrawTransaction();

        return res.status(result.status).json(result.body);

    } catch (error) {
        console.error('Error withdrawing allocation:', error);

        return res.status(500).json({
            error: 'Failed to withdraw allocation.'
        });
    }
};

export const getAllocations = (req, res) => {
    try {
        const { goal_id, account_id } = req.query;

        let query = `
            SELECT
                ga.*,
                g.name AS goal_name,
                a.name AS account_name
            FROM goal_allocations ga
            JOIN goals g ON ga.goal_id = g.id
            JOIN accounts a ON ga.account_id = a.id
        `;

        const conditions = [];
        const params = [];

        // Filter by goal
        if (goal_id !== undefined) {
            const goalId = Number(goal_id);

            if (!Number.isInteger(goalId) || goalId <= 0) {
                return res.status(400).json({
                    error: 'Invalid goal ID.'
                });
            }

            conditions.push('ga.goal_id = ?');
            params.push(goalId);
        }

        // Filter by account
        if (account_id !== undefined) {
            const accountId = Number(account_id);

            if (!Number.isInteger(accountId) || accountId <= 0) {
                return res.status(400).json({
                    error: 'Invalid account ID.'
                });
            }

            conditions.push('ga.account_id = ?');
            params.push(accountId);
        }

        // Add filters to query
        if (conditions.length > 0) {
            query += ` WHERE ${conditions.join(' AND ')}`;
        }

        query += ` ORDER BY ga.date DESC, ga.id DESC`;

        const allocations = db.prepare(query).all(...params);

        return res.status(200).json({
            count: allocations.length,
            allocations
        });

    } catch (error) {
        console.error('Error retrieving allocations:', error);

        return res.status(500).json({
            error: 'Failed to retrieve allocations.'
        });
    }
};
