const express = require('express');
const { Account, Permission } = require('../models');
const { isAuthenticated, isAdmin } = require('../middleware/auth');
const { hasInvalidObjectId, isValidObjectId } = require('../utils/validation');

const router = express.Router();

router.post('/permissions', isAuthenticated, isAdmin, async (req, res) => {
    const { level, permissions } = req.body;
    const newPermission = new Permission({ level, permissions });

    try {
        await newPermission.save();
        res.status(201).json({ message: 'Permission level saved successfully' });
    } catch (error) {
        res.status(400).json({ message: 'Error saving permission:', error });
    }
});

router.get('/permissions', isAuthenticated, isAdmin, async (req, res) => {
    try {
        const permissions = await Permission.find({});
        if (!permissions || permissions.length === 0) {
            return res.status(404).json({ message: 'No permissions found.' });
        }
        const fixedLevel = { _id: 'none', level: 'none', permissions: [] };
        res.status(200).json([fixedLevel, ...permissions]);
    } catch (error) {
        console.error('Error fetching permissions:', error);
        res.status(500).json({ message: 'Error fetching permissions', error: error.message });
    }
});

router.put('/permissions/:id', isAuthenticated, isAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { level, permissions } = req.body;

        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: 'Invalid permission ID', success: false });
        }

        const updatedPermission = await Permission.findByIdAndUpdate(
            id,
            { level: level.trim(), permissions },
            { new: true }
        );

        if (!updatedPermission) {
            return res.status(404).json({ message: 'Permission not found', success: false });
        }

        res.status(200).json({ message: 'Permission updated successfully', success: true, updatedPermission });
    } catch (error) {
        console.error('Error updating permission:', error);
        res.status(500).json({ message: 'Server error while updating permission', success: false, error });
    }
});

router.delete('/permissions/:id', isAuthenticated, isAdmin, async (req, res) => {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid permission ID.' });
    }

    try {
        const permission = await Permission.findById(id);
        if (!permission) {
            return res.status(404).json({ message: 'Permission not found.' });
        }

        const result = await Permission.findByIdAndDelete(id);
        await Account.updateMany(
            { level: permission.level },
            { $set: { level: 'none' } }
        );

        res.status(200).json({ message: 'Permission deleted successfully and accounts reassigned.', result });
    } catch (error) {
        console.error('Error deleting permission:', error);
        res.status(500).json({ message: 'Error deleting permission.', error });
    }
});

router.get('/permissions/:id', isAuthenticated, isAdmin, async (req, res) => {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid permission ID.' });
    }

    try {
        const permission = await Permission.findById(id);

        if (!permission) {
            return res.status(404).json({ message: 'Permission not found.' });
        }

        res.status(200).json(permission);
    } catch (error) {
        console.error('Error fetching permission:', error);
        res.status(500).json({ message: 'Error fetching permission.', error });
    }
});

router.delete('/permissions', isAuthenticated, isAdmin, async (req, res) => {
    const { levelIds } = req.body;

    if (!levelIds || levelIds.length === 0) {
        return res.status(400).json({ message: 'No levels provided for deletion.' });
    }
    if (hasInvalidObjectId(levelIds)) {
        return res.status(400).json({ message: 'Invalid permission IDs provided.' });
    }

    try {
        const result = await Permission.deleteMany({ _id: { $in: levelIds } });
        if (result.deletedCount > 0) {
            res.status(200).json({ message: 'Permissions deleted successfully.', result });
        } else {
            res.status(404).json({ message: 'No permissions found to delete.' });
        }
    } catch (error) {
        console.error('Error deleting permissions:', error);
        res.status(500).json({ message: 'Error deleting permissions.', error });
    }
});

module.exports = router;
