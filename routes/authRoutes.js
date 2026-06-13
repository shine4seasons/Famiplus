const express = require('express');
const { Account } = require('../models');
const { hashPassword, verifyPassword } = require('../utils/security');

const router = express.Router();

router.post('/login', async (req, res) => {
    const { email, password } = req.body;

    try {
        const user = await Account.findOne({ email });

        if (!user) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        const isValidPassword = await verifyPassword(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json({ message: 'Invalid email or password' });
        }

        if (!user.activate) {
            return res.status(403).json({ message: 'This account is deactivated' });
        }

        req.session.isLoggedIn = true;
        req.session.user = {
            id: user._id,
            email: user.email,
            username: user.username,
            level: user.level,
            project: user.project
        };

        if (!user.password.startsWith('scrypt$')) {
            user.password = await hashPassword(password);
            await user.save();
        }

        return res.status(200).json({ message: 'Login successful' });
    } catch (error) {
        console.error('Error during login:', error);
        res.status(500).json({ message: 'An error occurred during login' });
    }
});

router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Error destroying session:', err);
            return res.status(500).json({ message: 'Error logging out' });
        }
        res.clearCookie('connect.sid');
        res.redirect('/login');
    });
});

module.exports = router;
