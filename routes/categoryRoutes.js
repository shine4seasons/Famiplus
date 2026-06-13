const express = require('express');
const { Category, Subcategory } = require('../models');
const { isAuthenticated, requirePermission } = require('../middleware/auth');
const { PERMISSIONS } = require('../constants/permissions');
const { isValidObjectId } = require('../utils/validation');

const router = express.Router();

const predefinedCategories = [
    'PROJECTS UNDER RESEARCH',
    'PROJECTS IN PREPARATION',
    'ONGOING INVESTMENT PROJECTS',
    'OPERATING INVESTMENT PROJECTS'
];

router.post('/create-category', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), async (req, res) => {
    const { categoryName } = req.body;

    if (!categoryName) {
        return res.status(400).json({ message: 'Category name is required' });
    }

    try {
        const existingCategory = await Category.findOne({ name: categoryName });
        if (existingCategory) {
            return res.status(400).json({ message: 'A category with this name already exists' });
        }

        const newCategory = new Category({ name: categoryName });
        await newCategory.save();
        res.status(201).json({ message: 'Category created successfully' });
    } catch (error) {
        console.error('Error creating category:', error);
        if (error.code === 11000) {
            res.status(400).json({ message: 'A category with this name already exists' });
        } else {
            res.status(500).json({ message: 'Error creating category', error: error.message });
        }
    }
});

router.delete('/delete-categories', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
    const { categoryNames } = req.body;

    if (!categoryNames || categoryNames.length === 0) {
        return res.status(400).json({ message: 'No categories selected for deletion' });
    }

    try {
        const categoriesToDelete = categoryNames.filter(name => !predefinedCategories.includes(name));

        if (categoriesToDelete.length === 0) {
            return res.status(400).json({ message: 'Cannot delete predefined categories' });
        }

        const result = await Category.deleteMany({ name: { $in: categoriesToDelete } });
        res.status(200).json({
            message: `Successfully deleted ${result.deletedCount} categories`,
            result
        });
    } catch (error) {
        console.error('Error deleting categories:', error);
        res.status(500).json({ message: 'Error deleting categories', error: error.message });
    }
});

router.post('/add-category', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), async (req, res) => {
    const { name } = req.body;

    if (!name) {
        return res.status(400).json({ message: 'Category name is required' });
    }

    try {
        const existingCategory = await Category.findOne({ name });
        if (existingCategory) {
            return res.status(400).json({ message: 'Category already exists' });
        }

        const newCategory = new Category({ name });
        await newCategory.save();

        res.status(201).json({
            message: 'Category created successfully',
            category: newCategory
        });
    } catch (error) {
        console.error('Error creating category:', error);
        res.status(500).json({ message: 'Error creating category', error: error.message });
    }
});

router.delete('/delete-category/:id', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid category ID' });
    }

    try {
        const category = await Category.findById(id);
        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }

        if (predefinedCategories.includes(category.name)) {
            return res.status(400).json({ message: 'Cannot delete predefined categories' });
        }

        await Category.findByIdAndDelete(id);
        res.status(200).json({ message: 'Items deleted successfully' });
    } catch (error) {
        console.error('Error deleting category:', error);
        res.status(500).json({ message: 'Error deleting category', error: error.message });
    }
});

router.get('/get-categories', isAuthenticated, async (req, res) => {
    try {
        const categories = await Category.find({}).sort({ name: 1 });
        res.status(200).json(categories);
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({ message: 'Error fetching categories', error: error.message });
    }
});

router.get('/category/:id', isAuthenticated, async (req, res) => {
    try {
        if (!isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Invalid category ID' });
        }
        const category = await Category.findById(req.params.id);
        if (!category) {
            return res.status(404).json({ message: 'Category not found' });
        }
        res.status(200).json(category);
    } catch (error) {
        console.error('Error fetching category:', error);
        res.status(500).json({ message: 'Error fetching category', error: error.message });
    }
});

router.post('/save-subcategory', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), async (req, res) => {
    const { subcategoryName, selectedGroup, mainCategory } = req.body;

    if (!subcategoryName || !selectedGroup || !mainCategory) {
        return res.status(400).json({ message: 'All fields are required' });
    }

    try {
        const existingSubcategory = await Subcategory.findOne({
            name: subcategoryName,
            group: selectedGroup,
            mainCategory
        });

        if (existingSubcategory) {
            return res.status(400).json({ message: 'This subcategory already exists in the selected group' });
        }

        const newSubcategory = new Subcategory({
            name: subcategoryName,
            group: selectedGroup,
            mainCategory
        });

        await newSubcategory.save();
        res.status(201).json({ message: 'Subcategory created successfully' });
    } catch (error) {
        console.error('Error creating subcategory:', error);
        res.status(500).json({ message: 'Error creating subcategory' });
    }
});

router.get('/subcategories/:category', isAuthenticated, async (req, res) => {
    try {
        const subcategories = await Subcategory.find({});
        res.json(subcategories);
    } catch (error) {
        console.error('Error fetching subcategories:', error);
        res.status(500).json({ message: 'Error fetching subcategories' });
    }
});

router.delete('/delete-subcategories', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
    const { subcategoryNames, mainCategory, group } = req.body;

    if (!subcategoryNames || subcategoryNames.length === 0) {
        return res.status(400).json({ message: 'No subcategories selected for deletion' });
    }

    try {
        await Subcategory.deleteMany({
            name: { $in: subcategoryNames },
            mainCategory,
            group
        });

        res.status(200).json({ message: 'Items deleted successfully' });
    } catch (error) {
        console.error('Error deleting subcategories:', error);
        res.status(500).json({ message: 'Error deleting subcategories' });
    }
});

module.exports = router;
