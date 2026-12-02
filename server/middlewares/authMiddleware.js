const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers.authorization;
    
    // Fallback to query token if header is missing (for SSE EventSource connections)
    const token = (authHeader && authHeader.startsWith('Bearer '))
        ? authHeader.split(' ')[1]
        : (req.path.endsWith('/logs') ? req.query.token : undefined);

    if (!token) {
        return res.status(401).json({ error: 'Unauthorized: Missing Token' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        req.user = decoded;
        next();
    } catch (e) {
        if (e instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Unauthorized: Token expired' });
        }
        return res.status(401).json({ error: 'Unauthorized: Invalid Token' });
    }
};

module.exports = authMiddleware;
