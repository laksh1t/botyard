require('dotenv').config();
if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is not set. Add it to your .env file before starting Botyard.");
    process.exit(1);
}
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./server/routes/authRoutes');
const botRoutes = require('./server/routes/botRoutes');

const app = express();
app.use(cors());
app.use(express.json());

require('./server/queue'); // Boot up BullMQ worker

// API Routes mapped to Controllers
app.use('/api/auth', authRoutes);
app.use('/api/bots', botRoutes);

// Serve built frontend assets if present
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
        if (req.method === 'GET' && !req.path.startsWith('/api')) {
            return res.sendFile(path.join(distPath, 'index.html'));
        }
        next();
    });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Botyard API Gateway is running cleanly on port ${PORT}`);
});
