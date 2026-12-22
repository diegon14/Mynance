import db from '../database/db.js';

export const getDashboard = (req, res) => {
    try {
        // Calculate total balance across all accounts
        const balance = db.prepare(`
            SELECT COALESCE(
                SUM(
                    CASE
                        WHEN type IN ('opening_balance', 'income')
                            THEN amount_cents
                        WHEN type = 'expense'
                            THEN -amount_cents
                        ELSE 0
                    END
                ), 0
            ) AS total_balance_cents
            FROM transactions
        `).get();

        // Calculate total reserved balance across all accounts
        const reserved = db.prepare(`
            SELECT COALESCE(
                SUM(
                    CASE
                        WHEN action = 'allocate' THEN amount_cents
                        WHEN action = 'withdraw' THEN -amount_cents
                        ELSE 0
                    END
                ), 0
            ) AS reserved_balance_cents
            FROM goal_allocations
        `).get();

        // Calculate available balance
        const totalBalance = balance.total_balance_cents;
        const reservedBalance = reserved.reserved_balance_cents;
        const availableBalance = totalBalance - reservedBalance;

        // Get active and completed goal counts
        const goalCounts = db.prepare(`
            SELECT
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_count,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count
            FROM goals
        `).get();

        // Get the 5 most recent transactions
        const recentTransactions = db.prepare(`
            SELECT
                transactions.id,
                transactions.title,
                transactions.amount_cents,
                transactions.type,
                transactions.category,
                transactions.date,
                transactions.notes,
                transactions.account_id,
                accounts.name AS account_name
            FROM transactions
            JOIN accounts ON transactions.account_id = accounts.id
            ORDER BY transactions.date DESC, transactions.id DESC
            LIMIT 5
        `).all();

        // Return dashboard data
        res.status(200).json({
            balances: {
                total_balance_cents: totalBalance,
                reserved_balance_cents: reservedBalance,
                available_balance_cents: availableBalance
            },
            goals: {
                active_count: goalCounts.active_count || 0,
                completed_count: goalCounts.completed_count || 0
            },
            recent_transactions: recentTransactions
        });

    } catch (error) {
        console.error('Error fetching dashboard:', error);

        res.status(500).json({
            error: 'Failed to retrieve dashboard data.'
        });
    }
};