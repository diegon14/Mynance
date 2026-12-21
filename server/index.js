import express from 'express';
import cors from 'cors';
import db from './database/db.js';
import accountRoutes from './routes/accountRoutes.js'
import transactionRoutes from './routes/transactionRoutes.js'

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.send('Mynance API is running!');
});

app.get('/api/accounts', (req, res) => {
    const accounts = db.prepare(
        'SELECT * FROM accounts'
    ).all();

    res.json(accounts);
});

app.use('/api/accounts', accountRoutes);

app.use('/api/transactions', transactionRoutes);

app.listen(3000, () => {
    console.log('Mynance API running on port 3000');
});