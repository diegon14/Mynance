PRAGMA foreign_keys = ON;

-- ACCOUNTS
CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL
        CHECK (type IN (
            'checking',
            'savings',
            'cash',
            'other'
        )),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- SAVINGS GOALS
CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    target_cents INTEGER NOT NULL
        CHECK (target_cents > 0),
    deadline TEXT,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN (
            'active',
            'completed'
        )),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- TRANSACTIONS
CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    account_id INTEGER NOT NULL,
    goal_id INTEGER,

    title TEXT NOT NULL,

    amount_cents INTEGER NOT NULL
        CHECK (amount_cents > 0),

    type TEXT NOT NULL
        CHECK (type IN (
            'opening_balance',
            'income',
            'expense'
        )),

    category TEXT NOT NULL,
    date TEXT NOT NULL,
    notes TEXT DEFAULT '',

    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (account_id)
        REFERENCES accounts(id),

    FOREIGN KEY (goal_id)
        REFERENCES goals(id),

    CHECK (
        goal_id IS NULL OR type = 'expense'
    )
);

-- GOAL ALLOCATIONS
CREATE TABLE IF NOT EXISTS goal_allocations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    goal_id INTEGER NOT NULL,

    amount_cents INTEGER NOT NULL
        CHECK (amount_cents > 0),

    action TEXT NOT NULL
        CHECK (action IN (
            'allocate',
            'withdraw'
        )),

    date TEXT NOT NULL,

    created_at TEXT DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (goal_id)
        REFERENCES goals(id)
);

-- INDEXES
CREATE INDEX IF NOT EXISTS idx_transactions_account
ON transactions(account_id);

CREATE INDEX IF NOT EXISTS idx_transactions_date
ON transactions(date);

CREATE INDEX IF NOT EXISTS idx_transactions_goal
ON transactions(goal_id);

CREATE INDEX IF NOT EXISTS idx_goal_allocations_goal
ON goal_allocations(goal_id);