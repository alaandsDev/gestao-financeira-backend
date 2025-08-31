require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const bcrypt = require('bcrypt');
const cors = require('cors');
const bodyParser = require('body-parser');

// Import models
const User = require('./models/User');
const Transaction = require('./models/Transaction');
const Category = require('./models/Category');
const Bank = require('./models/Bank');

// Import configuration
const config = require('./config');
const { MONGODB_URI, PORT, SESSION_SECRET } = config;

const app = express();

// Middleware
app.use(cors({
    origin: ['https://gestao-financeira-alands.netlify.app', 'http://localhost:3000', 'http://localhost:3001'],
    credentials: true
}));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(express.static('public'));
app.use(session({
    secret: config.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        maxAge: 24 * 60 * 60 * 1000 
    }
}));

// MongoDB connection
mongoose.connect(config.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
})
.then(() => console.log('✅ Conectado ao MongoDB Atlas'))
.catch(err => console.error('❌ Erro na conexão MongoDB:', err));

mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('Conectado ao MongoDB');
        initializeData();
    })
    .catch(err => console.error('Erro ao conectar ao MongoDB:', err));

// Initialize default data
async function initializeData() {
    try {
        // Create default user if doesn't exist
        const existingUser = await User.findOne({ username: 'alands01' });
        if (!existingUser) {
            const adminUser = new User({
                username: 'alands01',
                password: 'alands123456',
                fullName: 'Alan Santos',
                email: 'alan@gestao.com'
            });
            await adminUser.save();
            console.log('Usuário admin criado');
            
            // Create default categories for admin user
            const defaultCategories = [
                { name: 'Alimentação', type: 'expense', userId: adminUser._id },
                { name: 'Transporte', type: 'expense', userId: adminUser._id },
                { name: 'Moradia', type: 'expense', userId: adminUser._id },
                { name: 'Saúde', type: 'expense', userId: adminUser._id },
                { name: 'Educação', type: 'expense', userId: adminUser._id },
                { name: 'Lazer', type: 'expense', userId: adminUser._id },
                { name: 'Salário', type: 'income', userId: adminUser._id },
                { name: 'Investimentos', type: 'income', userId: adminUser._id },
                { name: 'Outros', type: 'expense', userId: adminUser._id }
            ];
            
            await Category.insertMany(defaultCategories);
            console.log('Categorias padrão criadas');
            
            // Create default banks for admin user
            const defaultBanks = [
                { name: 'Banco do Brasil', account_number: '12345-6', userId: adminUser._id },
                { name: 'Caixa Econômica', account_number: '67890-1', userId: adminUser._id }
            ];
            
            await Bank.insertMany(defaultBanks);
            console.log('Bancos padrão criados');
        }
    } catch (error) {
        console.error('Erro ao inicializar dados:', error);
    }
}

// Authentication middleware
function requireAuth(req, res, next) {
    if (req.session.userId) {
        next();
    } else {
        res.redirect('/login');
    }
}

// Routes
app.get('/', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        const user = await User.findOne({ username });
        if (!user) {
            return res.json({ success: false, message: 'Usuário não encontrado' });
        }
        
        const isValidPassword = await user.comparePassword(password);
        if (isValidPassword) {
            req.session.userId = user._id;
            res.json({ success: true });
        } else {
            res.json({ success: false, message: 'Senha incorreta' });
        }
    } catch (error) {
        console.error('Erro no login:', error);
        res.status(500).json({ success: false, message: 'Erro interno do servidor' });
    }
});

app.post('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// API Routes
app.get('/api/categories', requireAuth, async (req, res) => {
    try {
        const categories = await Category.find().sort({ type: 1, name: 1 });
        res.json(categories);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/banks', requireAuth, async (req, res) => {
    try {
        const banks = await Bank.find().sort({ name: 1 });
        res.json(banks);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/banks', requireAuth, async (req, res) => {
    try {
        const { name, account_number } = req.body;
        const bank = new Bank({ name, account_number });
        await bank.save();
        res.json(bank);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/categories', requireAuth, async (req, res) => {
    try {
        const { name, type } = req.body;
        const category = new Category({ name, type });
        await category.save();
        res.json(category);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/transactions', requireAuth, async (req, res) => {
    try {
        const { type, amount, description, category_id, bank_id, date } = req.body;
        const transaction = new Transaction({
            type,
            amount,
            description,
            category: category_id,
            bank: bank_id,
            date: new Date(date)
        });
        await transaction.save();
        res.json(transaction);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/transactions', requireAuth, async (req, res) => {
    try {
        const { filter, date } = req.query;
        let dateFilter = {};
        
        if (filter && date) {
            const filterDate = new Date(date);
            
            switch (filter) {
                case 'daily':
                    const startOfDay = new Date(filterDate);
                    startOfDay.setHours(0, 0, 0, 0);
                    const endOfDay = new Date(filterDate);
                    endOfDay.setHours(23, 59, 59, 999);
                    dateFilter = { date: { $gte: startOfDay, $lte: endOfDay } };
                    break;
                    
                case 'weekly':
                    const startOfWeek = new Date(filterDate);
                    startOfWeek.setDate(filterDate.getDate() - filterDate.getDay());
                    startOfWeek.setHours(0, 0, 0, 0);
                    const endOfWeek = new Date(startOfWeek);
                    endOfWeek.setDate(startOfWeek.getDate() + 6);
                    endOfWeek.setHours(23, 59, 59, 999);
                    dateFilter = { date: { $gte: startOfWeek, $lte: endOfWeek } };
                    break;
                    
                case 'monthly':
                    const startOfMonth = new Date(filterDate.getFullYear(), filterDate.getMonth(), 1);
                    const endOfMonth = new Date(filterDate.getFullYear(), filterDate.getMonth() + 1, 0, 23, 59, 59, 999);
                    dateFilter = { date: { $gte: startOfMonth, $lte: endOfMonth } };
                    break;
            }
        }
        
        const transactions = await Transaction.find(dateFilter)
            .populate('category', 'name')
            .populate('bank', 'name account_number')
            .sort({ date: -1, createdAt: -1 });
            
        // Format response to match frontend expectations
        const formattedTransactions = transactions.map(t => ({
            id: t._id,
            type: t.type,
            amount: t.amount,
            description: t.description,
            category_name: t.category.name,
            bank_name: t.bank.name,
            date: t.date,
            created_at: t.createdAt
        }));
        
        res.json(formattedTransactions);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/summary', requireAuth, async (req, res) => {
    try {
        const { filter, date } = req.query;
        let dateFilter = {};
        
        if (filter && date) {
            const filterDate = new Date(date);
            
            switch (filter) {
                case 'daily':
                    const startOfDay = new Date(filterDate);
                    startOfDay.setHours(0, 0, 0, 0);
                    const endOfDay = new Date(filterDate);
                    endOfDay.setHours(23, 59, 59, 999);
                    dateFilter = { date: { $gte: startOfDay, $lte: endOfDay } };
                    break;
                    
                case 'weekly':
                    const startOfWeek = new Date(filterDate);
                    startOfWeek.setDate(filterDate.getDate() - filterDate.getDay());
                    startOfWeek.setHours(0, 0, 0, 0);
                    const endOfWeek = new Date(startOfWeek);
                    endOfWeek.setDate(startOfWeek.getDate() + 6);
                    endOfWeek.setHours(23, 59, 59, 999);
                    dateFilter = { date: { $gte: startOfWeek, $lte: endOfWeek } };
                    break;
                    
                case 'monthly':
                    const startOfMonth = new Date(filterDate.getFullYear(), filterDate.getMonth(), 1);
                    const endOfMonth = new Date(filterDate.getFullYear(), filterDate.getMonth() + 1, 0, 23, 59, 59, 999);
                    dateFilter = { date: { $gte: startOfMonth, $lte: endOfMonth } };
                    break;
            }
        }
        
        const summary = await Transaction.aggregate([
            { $match: dateFilter },
            {
                $group: {
                    _id: '$type',
                    total: { $sum: '$amount' }
                }
            }
        ]);
        
        const result = { income: 0, expense: 0, balance: 0 };
        summary.forEach(item => {
            result[item._id] = item.total;
        });
        result.balance = result.income - result.expense;
        
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});
