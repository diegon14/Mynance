import db from '../database/db.js';

export const getDashboard = (req, res) => {
    try {

        // Calculate total balance across all accounts
        const totalBalance = db.prepare(`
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
                ) AS balance
            FROM transactions
        `).get().balance;

        // Calculate total reserved balance
        const reservedBalance = db.prepare(`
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
                ) AS balance
            FROM goal_allocations
        `).get().balance;

        // Calculate available balance
        const availableBalance = totalBalance - reservedBalance;

        // Count active goals
        const activeGoals = db.prepare(`
            SELECT COUNT(*) AS count
            FROM goals
            WHERE status = 'active'
        `).get().count;

        // Count completed goals
        const completedGoals = db.prepare(`
            SELECT COUNT(*) AS count
            FROM goals
            WHERE status = 'completed'
        `).get().count;

        return res.status(200).json({
            balances: {
                total_balance_cents: totalBalance,
                reserved_balance_cents: reservedBalance,
                available_balance_cents: availableBalance
            },
            goals: {
                active_count: activeGoals,
                completed_count: completedGoals
            }
        });

    } catch (error) {
        console.error('Error retrieving dashboard:', error);

        return res.status(500).json({
            error: 'Failed to retrieve dashboard data.'
        });
    }
};