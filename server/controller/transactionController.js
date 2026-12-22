
import db from '../database/db.js';

export const postTransaction = (req, res) => {
    try {

        // Extract request body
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

        // Validate date format (YYYY-MM-DD)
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

        // Insert transaction
        const result = db.prepare(`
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
        `).run(
            account_id,
            title.trim(),
            amount_cents,
            type,
            category.trim(),
            date,
            notes ?? ''
        );

        // Retrieve newly created transaction
        const transaction = db.prepare(
            'SELECT * FROM transactions WHERE id = ?'
        ).get(result.lastInsertRowid);

        return res.status(201).json({
            message: 'Transaction created successfully.',
            transaction
        });

    } catch (error) {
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
        const { id } = req.params;
        const transactionId = Number(id);

        if (!Number.isInteger(transactionId) || transactionId <= 0) {
            return res.status(400).json({
                error: 'Invalid transaction ID.'
            });
        }    
        
        // Check if transaction exists
        const transaction = db.prepare(`
            SELECT * FROM transactions
            WHERE id = ?
        `).get(transactionId);

        if (!transaction) {
            return res.status(404).json({
                error: 'Transaction not found.'
            });
        }

        // Delete transaction
        db.prepare(`
            DELETE FROM transactions
            WHERE id = ?
        `).run(transactionId);

        return res.status(200).json({
            message: 'Transaction deleted successfully.',
            transaction
        });

    } catch (error) {
        console.error('Error deleting transaction', error);

        return res.status(500).json({
            error: 'Failed to delete transaction.'
        });
    }
}
