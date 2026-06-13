const express = require('express');
const { Account, Project } = require('../models');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const { cleanText, hashPassword } = require('../utils/security');
const { hasInvalidObjectId, isValidObjectId } = require('../utils/validation');

const router = express.Router();

router.post('/create-account', isAuthenticated, isAdmin, async (req, res) => {
    const { username, email, password, position, level, dob, option } = req.body;

    if (!username || !email || !password || !level) {
        return res.status(400).json({ message: 'Username, email, password and level are required' });
    }

    try {
        const existingAccount = await Account.findOne({ email });
        if (existingAccount) {
            return res.status(400).json({ message: 'Email already exists' });
        }

        const hashedPassword = await hashPassword(password);
        const newAccount = new Account({
            username: cleanText(username),
            email: cleanText(email),
            password: hashedPassword,
            position: cleanText(position),
            level: cleanText(level),
            dob,
            project: 'none',
            option
        });

        await newAccount.save();
        res.status(201).json({ message: 'The account is created successfully' });
    } catch (error) {
        console.error('Error creating account:', error);
        res.status(500).json({ message: 'Error creating account', error: error.message });
    }
});

router.get('/accounts', isAuthenticated, isAdmin, async (req, res) => {
    try {
        const accounts = await Account.find({}).lean();
        const safeAccounts = accounts.map(account => ({
            ...account,
            password: account.password ? '********' : ''
        }));
        res.status(200).json(safeAccounts);
    } catch (error) {
        res.status(400).json({ message: 'Error:', error });
    }
});

router.put('/update-account/:id', isAuthenticated, isAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { email, password, position, level, project } = req.body;
        const updatedProject = project === '' ? null : project;

        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: 'Invalid account ID' });
        }

        const updateFields = {};
        if (email !== undefined) updateFields.email = email;
        if (position !== undefined) updateFields.position = position;
        if (level !== undefined) updateFields.level = level;
        if (project !== undefined) updateFields.project = updatedProject;
        if (password) {
            updateFields.password = await hashPassword(password);
        }

        const updatedAccount = await Account.findByIdAndUpdate(id, updateFields, { new: true });

        if (!updatedAccount) {
            return res.status(404).json({ message: 'Account not found' });
        }

        res.json({ message: 'Update successful', updatedAccount });
    } catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
});

router.put('/deactivate-accounts', isAuthenticated, isAdmin, async (req, res) => {
    const { accountIds } = req.body;

    if (!accountIds || accountIds.length === 0) {
        return res.status(400).json({ message: 'No accounts provided for deactivation.' });
    }
    if (hasInvalidObjectId(accountIds)) {
        return res.status(400).json({ message: 'Invalid account IDs provided.' });
    }

    try {
        const result = await Account.updateMany(
            { _id: { $in: accountIds } },
            { $set: { activate: false } }
        );

        if (result.modifiedCount === 0) {
            return res.status(404).json({ message: 'No accounts found to deactivate.' });
        }

        res.status(200).json({ message: 'Accounts deactivated successfully.', result });
    } catch (error) {
        console.error('Error deactivating accounts:', error);
        res.status(500).json({ message: 'Error deactivating accounts.', error });
    }
});

router.put('/activate-accounts', isAuthenticated, isAdmin, async (req, res) => {
    const { accountIds } = req.body;

    if (!accountIds || accountIds.length === 0) {
        return res.status(400).json({ message: 'No accounts provided for activation.' });
    }
    if (hasInvalidObjectId(accountIds)) {
        return res.status(400).json({ message: 'Invalid account IDs provided.' });
    }

    try {
        const result = await Account.updateMany(
            { _id: { $in: accountIds } },
            { $set: { activate: true } }
        );

        if (result.modifiedCount === 0) {
            return res.status(404).json({ message: 'No accounts found to activate.' });
        }

        res.status(200).json({ message: 'Accounts activated successfully.', result });
    } catch (error) {
        console.error('Error activating accounts:', error);
        res.status(500).json({ message: 'Error activating accounts.', error });
    }
});

router.get('/check-email', isAuthenticated, isAdmin, async (req, res) => {
    const { email } = req.query;

    if (!email) {
        return res.status(400).json({ message: 'Email is required.' });
    }

    try {
        const existingAccount = await Account.findOne({ email });
        res.status(200).json({ exists: Boolean(existingAccount) });
    } catch (error) {
        console.error('Error checking email existence:', error);
        res.status(500).json({ message: 'Error checking email existence.', error });
    }
});

router.get('/get-active-projects', isAuthenticated, isAdmin, async (req, res) => {
    try {
        const activeProjects = await Project.find({ done: false });
        res.json(activeProjects);
    } catch (error) {
        console.error('Error fetching active projects:', error);
        res.status(500).json({ message: 'Error fetching active projects' });
    }
});

module.exports = router;
