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