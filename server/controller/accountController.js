import db from '../database/db.js'

export const createAccount = (req, res) => {
    try{

        // validating input
        const { name, type, initialBalance } = req.body;

        if (!name || !type || initialBalance === undefined) {
            return res.status(400).json({
                error: 'Name, type and initial balance are required.'
            });
        }

        if (!Number.isInteger(initialBalance) || initialBalance < 0) {
            return res.status(400).json({
                error: 'Initial balance must be a non-negative integer in cents'
            })
        }

        const createAccountTransaction = db.transaction(() => {
            const accountRes = db.prepare(`
                INSERT INTO accounts (name, type)
                VALUES (?, ?)
            `).run(name.trim(), type);

            const accountId = accountRes.lastInsertRowid;

            if (initialBalance > 0) {
                db.prepare(`
                    INSERT INTO transactions (
                    account_id,
                    title,
                    amount_cents,
                    type,
                    category,
                    date )
                    VALUES (?, ?, ?, ?, ?, ?)
                `).run(
                    accountId, 'Initial Balance', initialBalance,
                    'opening_balance', 'Opening Balance', new Date().toISOString().slice(0, 10)
                );
            }
            return accountId;
        });

        const accountId = createAccountTransaction();

        res.status(201).json({
            message: 'Account created successfully.', 
            accountId
        });
    } catch (error) {
        console.error('Error creating account:', error);
        res.status(500).json({
            error: 'Failed to create account.'
        });
    }
}

export const getAccounts = (req, res) => {
    try {
        const accounts = db.prepare(`
            SELECT * FROM accounts
            ORDER BY created_at DESC, id DESC
        `).all()

        return res.status(200).json({
            count: accounts.length,
            accounts
        });

    } catch (error) {
        console.error('Error retrieving accounts.')

        return res.status(500).json({
            error: 'Failed to retrieve accounts.'
        })
    }
}

export const getAccountById = (req, res) => {
    try {
        const { id } = req.params;
        const accountId = Number(id);

        // Validate ID
        if (!Number.isInteger(accountId) || accountId <= 0) {
            return res.status(400).json({
                error: 'Invalid account ID.'
            });
        }

        const account = db.prepare(`
            SELECT * FROM accounts
            WHERE id = ?
        `).get(accountId);

        if (!account) {
            return res.status(404).json({
                error: 'Account not found.'
            });
        }

        return res.status(200).json({
            account
        });

    } catch (error) {
        console.error('Error retrieving account:', error);

        return res.status(500).json({
            error: 'Failed to retrieve account.'
        });
    }
};

export const getAccountBalance = (req, res) => {
    try {
        const { id } = req.params;
        const accountId = Number(id);

        if (!Number.isInteger(accountId) || accountId <= 0) {
            return res.status(400).json({
                error: 'Invalid account ID.'
            });
        }

        const account = db.prepare(`
            SELECT id, name, type
            FROM accounts
            WHERE id = ?
        `).get(accountId);

        if (!account) {
            return res.status(404).json({
                error: 'Account not found.'
            });
        }

        // Calculate total account balance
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
        `).get(accountId);

        // Calculate reserved balance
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
        `).get(accountId);

        const totalBalance = balance.total_balance;
        const reservedBalance = reserved.reserved_balance;
        const availableBalance = totalBalance - reservedBalance;

        return res.status(200).json({
            account,
            balances: {
                total_cents: totalBalance,
                reserved_cents: reservedBalance,
                available_cents: availableBalance
            }
        });

    } catch (error) {
        console.error('Error retrieving account balance:', error);

        return res.status(500).json({
            error: 'Failed to retrieve account balance.'
        });
    }
};