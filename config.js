// MongoDB Configuration
const config = {
    MONGODB_URI: 'mongodb+srv://diassdt_db_user:XWTFQjuB9hTYtFJm@cluster0.huth81k.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0',
    PORT: process.env.PORT || 3001,
    SESSION_SECRET: 'gestao_financeira_secret_key_2024'
};

module.exports = config;
