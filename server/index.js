import express from 'express';
import cors from 'cors';

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.send('SpendWise API is running!');
});

app.listen(3000, () => {
    console.log('SpendWise API running on port 3000');
});