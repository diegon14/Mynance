
import db from '../database/db.js';

export const postTransaction = (req, res) => {
    try {
        const {
            account_id,
            title,
            amount_cents,
            type,
            category,
            date,
            notes
        } = req.body;

        // Validate required fields
        if (
            account_id === undefined ||
            !title ||
            amount_cents === undefined ||
            !type ||
            !category ||
            !date
        ) {
            return res.status(400).json({
                error: 'Account ID, title, amount, type, category and date are required.'
            });
        }

        // Validate account ID
        if (!Number.isInteger(account_id) || account_id <= 0) {
            return res.status(400).json({
                error: 'Invalid account ID.'
            });
        }

        // Validate title and category
        if (
            typeof title !== 'string' ||
            !title.trim() ||
            typeof category !== 'string' ||
            !category.trim()
        ) {
            return res.status(400).json({
                error: 'Title and category must be non-empty strings.'
            });
        }

        // Validate amount
        if (!Number.isInteger(amount_cents) || amount_cents <= 0) {
            return res.status(400).json({
                error: 'Amount must be a positive integer.'
            });
        }

        // Validate transaction type
        const validTypes = ['opening_balance', 'income', 'expense'];

        if (!validTypes.includes(type)) {
            return res.status(400).json({
                error: 'Invalid transaction type.'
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

        // Validate notes
        if (notes !== undefined && typeof notes !== 'string') {
            return res.status(400).json({
                error: 'Notes must be a string.'
            });
        }

        // Verify account exists
        const account = db.prepare(
            'SELECT id FROM accounts WHERE id = ?'
        ).get(account_id);

        if (!account) {
            return res.status(404).json({
                error: 'Account not found.'
            });
        }

        // Prepare database statements
        const getOpeningBalance = db.prepare(`
            SELECT id
            FROM transactions
            WHERE account_id = ?
            AND type = 'opening_balance'
        `);

        const getTotalBalance = db.prepare(`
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
            ) AS balance
            FROM transactions
            WHERE account_id = ?
        `);

        const getReservedBalance = db.prepare(`
            SELECT COALESCE(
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
            WHERE account_id = ?
        `);

        const insertTransaction = db.prepare(`
            INSERT INTO transactions (
                account_id,
                title,
                amount_cents,
                type,
                category,
                date,
                notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        const getTransaction = db.prepare(`
            SELECT *
            FROM transactions
            WHERE id = ?
        `);

        // Execute validation and insertion atomically
        const createTransaction = db.transaction(() => {

            // Prevent duplicate opening balances
            if (type === 'opening_balance') {
                const existingOpeningBalance =
                    getOpeningBalance.get(account_id);

                if (existingOpeningBalance) {
                    throw new Error('OPENING_BALANCE_EXISTS');
                }
            }

            // Check available balance before expenses
            if (type === 'expense') {
                const totalBalance =
                    getTotalBalance.get(account_id).balance;

                const reservedBalance =
                    getReservedBalance.get(account_id).balance;

                const availableBalance =
                    totalBalance - reservedBalance;

                if (amount_cents > availableBalance) {
                    throw new Error('INSUFFICIENT_FUNDS');
                }
            }

            // Insert transaction
            const result = insertTransaction.run(
                account_id,
                title.trim(),
                amount_cents,
                type,
                category.trim(),
                date,
                notes ?? ''
            );

            return getTransaction.get(result.lastInsertRowid);
        });

        const transaction = createTransaction();

        return res.status(201).json({
            message: 'Transaction created successfully.',
            transaction
        });

    } catch (error) {

        if (error.message === 'INSUFFICIENT_FUNDS') {
            return res.status(409).json({
                error: 'Insufficient available balance. Some funds may be reserved for savings goals.'
            });
        }

        if (error.message === 'OPENING_BALANCE_EXISTS') {
            return res.status(409).json({
                error: 'An opening balance already exists for this account.'
            });
        }

        console.error('Error posting transaction:', error);

        return res.status(500).json({
            error: 'Failed to post transaction.'
        });
    }
};


export const getTransactions = (req, res) => {
    try {
        // Extract query parameters
        const { account_id } = req.query;

        let transactions;

        // Filter by account if account_id is provided
        if (account_id !== undefined) {
            const accountId = Number(account_id);

            // Validate account ID
            if (!Number.isInteger(accountId) || accountId <= 0) {
                return res.status(400).json({
                    error: 'Invalid account ID.'
                });
            }

            // Verify account exists
            const account = db.prepare(
                'SELECT id FROM accounts WHERE id = ?'
            ).get(accountId);

            if (!account) {
                return res.status(404).json({
                    error: 'Account not found.'
                });
            }

            // Retrieve transactions for specific account
            transactions = db.prepare(`
                SELECT * FROM transactions
                WHERE account_id = ?
                ORDER BY date DESC, id DESC
            `).all(accountId);

        } else {
            // Retrieve all transactions
            transactions = db.prepare(`
                SELECT * FROM transactions
                ORDER BY date DESC, id DESC
            `).all();
        }

        return res.status(200).json({
            count: transactions.length,
            transactions
        });

    } catch (error) {
        console.error('Error retrieving transactions:', error);

        return res.status(500).json({
            error: 'Failed to retrieve transactions.'
        })
    }
}

export const getTransactionById = (req, res) => {
    try {
        const { id } = req.params;
        const transactionId = Number(id);

        if (!Number.isInteger(transactionId) || transactionId <= 0) {
            return res.status(400).json({
                error: 'Invalid transaction ID.'
            });
        }

        const transaction = db.prepare(`
            SELECT * FROM transactions
            WHERE id = ?
        `).get(transactionId);

        if (!transaction) {
            return res.status(404).json({
                error: 'Transaction not found.'
            });
        }

        return res.status(200).json({ 
            transaction
        });
    } catch (error) {
        console.error('Error retrieving transaction:', error);
        return res.status(500).json({
            error: 'Failed to retrieve transaction.'
        });
    }
}

export const deleteTransaction = (req, res) => {
    try {
        const transactionId = Number(req.params.id);

        // Validate transaction ID
        if (!Number.isInteger(transactionId) || transactionId <= 0) {
            return res.status(400).json({
                error: 'Invalid transaction ID.'
            });
        }

        const getTransaction = db.prepare(`
            SELECT *
            FROM transactions
            WHERE id = ?
        `);

        const getTotalBalance = db.prepare(`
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
            ) AS balance
            FROM transactions
            WHERE account_id = ?
        `);

        const getReservedBalance = db.prepare(`
            SELECT COALESCE(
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
            WHERE account_id = ?
        `);

        const removeTransaction = db.prepare(`
            DELETE FROM transactions
            WHERE id = ?
        `);

        const deleteTransactionSafely = db.transaction(() => {

            const transaction = getTransaction.get(transactionId);

            if (!transaction) {
                return { notFound: true };
            }

            const totalBalance =
                getTotalBalance.get(transaction.account_id).balance;

            const reservedBalance =
                getReservedBalance.get(transaction.account_id).balance;

            // Calculate balance after deleting this transaction
            const newBalance =
                totalBalance -
                (transaction.type === 'expense'
                    ? -transaction.amount_cents
                    : transaction.amount_cents);

            const newAvailableBalance =
                newBalance - reservedBalance;

            if (newAvailableBalance < 0) {
                return { insufficientFunds: true };
            }

            removeTransaction.run(transactionId);

            return { transaction };
        });

        const result = deleteTransactionSafely();

        if (result.notFound) {
            return res.status(404).json({
                error: 'Transaction not found.'
            });
        }

        if (result.insufficientFunds) {
            return res.status(409).json({
                error: 'Cannot delete this transaction because it would leave insufficient funds to cover existing savings allocations.'
            });
        }

        return res.status(200).json({
            message: 'Transaction deleted successfully.',
            transaction: result.transaction
        });

    } catch (error) {
        console.error('Error deleting transaction:', error);

        return res.status(500).json({
            error: 'Failed to delete transaction.'
        });
    }
};