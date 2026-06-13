const express = require('express');
const { Account, Category, Folder, Project } = require('../models');
const { isAuthenticated, isAdmin, hasBasicAccess } = require('../middleware/auth');
const { canAccessProject } = require('../middleware/projectAccess');
const { normalizeProjectPath } = require('../utils/filePaths');

function getFileIcon(filename) {
    const extension = filename.split('.').pop().toLowerCase();
    switch (extension) {
        case 'pdf':
            return 'fas fa-file-pdf';
        case 'doc':
        case 'docx':
            return 'fas fa-file-word';
        case 'xls':
        case 'xlsx':
            return 'fas fa-file-excel';
        case 'jpg':
        case 'jpeg':
        case 'png':
        case 'gif':
        case 'jfif':
            return 'fas fa-file-image';
        default:
            return 'fas fa-file';
    }
}

function createViewRoutes({ getGfs }) {
    const router = express.Router();

    function requireGfs(res) {
        const gfs = getGfs();
        if (!gfs) {
            res.status(503).send('File storage is not ready yet');
            return null;
        }
        return gfs;
    }

    router.get('/', (req, res) => {
        res.render('home', { isLoggedIn: req.session.isLoggedIn });
    });

    router.get('/login', (req, res) => {
        if (req.session.isLoggedIn) {
            return res.redirect('/');
        }
        res.render('login');
    });

    router.get('/create-account', isAuthenticated, isAdmin, (req, res) => {
        res.render('create-account');
    });

    router.get('/account-management', isAuthenticated, isAdmin, (req, res) => {
        res.render('account-management');
    });

    router.get('/permission-management', isAuthenticated, isAdmin, (req, res) => {
        res.render('permission-management');
    });

    router.get('/folder-management', isAuthenticated, hasBasicAccess, async (req, res) => {
        try {
            const categories = await Category.find({}).sort({ name: 1 });
            res.render('folder-management', {
                folders: [],
                categories
            });
        } catch (error) {
            console.error('Error fetching categories:', error);
            res.status(500).send('Error fetching categories');
        }
    });

    router.get('/project-management', isAuthenticated, async (req, res) => {
        const { category, type, name } = req.query;

        try {
            const projects = await Project.find({
                category,
                type,
                subtype: name,
                done: false
            });

            res.render('project-management', {
                folders: projects,
                category: category || '',
                type: type || '',
                name: name || '',
                currentPath: `${category}/${type}/${name}`
            });
        } catch (error) {
            console.error('Error fetching projects:', error);
            res.status(500).json({ message: 'Error fetching projects' });
        }
    });

    router.get('/deactivated-account-management', isAuthenticated, isAdmin, async (req, res) => {
        try {
            const accounts = await Account.find({ activate: false });
            res.render('deactivated-account-management', { accounts });
        } catch (error) {
            console.error('Error fetching deactivated accounts:', error);
            res.status(500).send('Error fetching deactivated accounts');
        }
    });

    router.get('/completed-projects', isAuthenticated, hasBasicAccess, (req, res) => {
        res.render('completed-projects');
    });

    router.get('/reports', isAuthenticated, hasBasicAccess, (req, res) => {
        res.render('reports');
    });

    router.get('/project-folders', isAuthenticated, async (req, res) => {
        const { project: projectName, path: currentPath, category, type, name } = req.query;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!(await canAccessProject(req, projectName))) {
            return res.status(403).send('You do not have access to this project');
        }

        try {
            const normalizedCurrentPath = normalizeProjectPath(projectName, currentPath);
            if (!normalizedCurrentPath) {
                return res.status(400).send('Invalid folder path');
            }

            const folders = await Folder.find({
                projectName,
                path: normalizedCurrentPath
            }).sort({ folderName: 1 });

            const files = await gfs.find({
                'metadata.projectName': projectName,
                'metadata.path': normalizedCurrentPath
            }).toArray();

            res.render('project-folders', {
                projectName,
                currentPath: normalizedCurrentPath,
                folders,
                files,
                category,
                type,
                name,
                getFileIcon
            });
        } catch (error) {
            console.error('Error fetching project contents:', error);
            res.status(500).send('Error fetching project contents');
        }
    });

    router.get('/subcategories', isAuthenticated, async (req, res) => {
        const { category } = req.query;
        try {
            res.render('subcategories', {
                category: category || ''
            });
        } catch (error) {
            console.error('Error fetching subcategories:', error);
            res.status(500).send('Error fetching subcategories');
        }
    });

    return router;
}

module.exports = createViewRoutes;
