const express = require('express');
const archiver = require('archiver');
const { Folder, Project } = require('../models');
const { isAuthenticated, requirePermission } = require('../middleware/auth');
const { requireProjectAccess } = require('../middleware/projectAccess');
const { hasPathTraversal } = require('../utils/security');
const { PERMISSIONS } = require('../constants/permissions');
const { hasInvalidObjectId } = require('../utils/validation');

function createProjectRoutes({ getGfs }) {
    const router = express.Router();

    function requireGfs(res) {
        const gfs = getGfs();
        if (!gfs) {
            res.status(503).json({ message: 'File storage is not ready yet' });
            return null;
        }
        return gfs;
    }

    router.post('/create-project', isAuthenticated, requirePermission(PERMISSIONS.ADD_ALL), async (req, res) => {
        const { projectName, category, type, name } = req.body;

        if (!projectName || !category || !type) {
            return res.status(400).json({ message: 'Project name, category and type are required.' });
        }

        try {
            const existingProject = await Project.findOne({
                name: projectName,
                category,
                type,
                subtype: name
            });

            if (existingProject) {
                return res.status(400).json({ message: 'Project already exists in this category.' });
            }

            const newProject = new Project({
                name: projectName,
                category,
                type,
                subtype: name,
                done: false
            });
            await newProject.save();
            res.status(201).json({ message: 'Project created successfully.' });
        } catch (error) {
            console.error('Error creating project:', error);
            res.status(500).json({ message: 'Error creating project.', error });
        }
    });

    router.delete('/delete-projects', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
        const { projectNames, category, type } = req.body;

        if (!projectNames || projectNames.length === 0) {
            return res.status(400).json({ message: 'No projects selected.' });
        }

        try {
            const result = await Project.updateMany(
                {
                    name: { $in: projectNames },
                    category,
                    type
                },
                { $set: { done: true } }
            );

            res.status(200).json({ message: 'Projects marked as completed successfully.', result });
        } catch (error) {
            console.error('Error marking projects as completed:', error);
            res.status(500).json({ message: 'Error marking projects as completed.', error });
        }
    });

    router.get('/projects', isAuthenticated, async (req, res) => {
        try {
            const query = {};
            if (req.query.done !== undefined) {
                query.done = req.query.done === 'true';
            }

            const projects = await Project.find(query).sort({ createdAt: -1 });
            res.json(projects);
        } catch (error) {
            console.error('Error fetching projects:', error);
            res.status(500).json({ message: 'Error fetching projects', error: error.message });
        }
    });

    router.post('/download-single-project', isAuthenticated, requirePermission(PERMISSIONS.ACCESS, PERMISSIONS.ACCESS_ALL), async (req, res) => {
        const { projectName } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (hasPathTraversal(projectName)) {
            return res.status(400).json({ message: 'Invalid project name' });
        }
        if (!(await requireProjectAccess(req, res, projectName))) return;

        try {
            const archive = archiver('zip', { zlib: { level: 9 } });
            res.attachment(`${projectName}.zip`);
            archive.pipe(res);

            const files = await gfs.find({
                'metadata.projectName': projectName
            }).toArray();

            for (const file of files) {
                const downloadStream = gfs.openDownloadStream(file._id);
                const filePath = file.metadata.path.replace(projectName + '/', '');
                archive.append(downloadStream, { name: filePath + file.filename });
            }

            archive.on('error', (err) => {
                throw err;
            });

            await archive.finalize();
        } catch (error) {
            console.error('Error downloading project:', error);
            res.status(500).json({ message: 'Error downloading project' });
        }
    });

    router.post('/download-projects', isAuthenticated, requirePermission(PERMISSIONS.ACCESS, PERMISSIONS.ACCESS_ALL), async (req, res) => {
        const { selectedProjects } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!selectedProjects || selectedProjects.some(project => hasPathTraversal(project.name))) {
            return res.status(400).json({ message: 'Invalid project name' });
        }
        for (const project of selectedProjects) {
            if (!(await requireProjectAccess(req, res, project.name))) return;
        }

        try {
            const archive = archiver('zip', { zlib: { level: 9 } });
            res.attachment('downloaded_projects.zip');
            archive.pipe(res);

            for (const project of selectedProjects) {
                const files = await gfs.find({
                    'metadata.projectName': project.name
                }).toArray();

                for (const file of files) {
                    const downloadStream = gfs.openDownloadStream(file._id);
                    const filePath = `${project.name}/${file.metadata.path.replace(project.name + '/', '')}`;
                    archive.append(downloadStream, { name: filePath + file.filename });
                }
            }

            archive.on('error', (err) => {
                throw err;
            });

            await archive.finalize();
        } catch (error) {
            console.error('Error downloading projects:', error);
            res.status(500).json({ message: 'Error downloading projects' });
        }
    });

    router.post('/undone-projects', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
        const { projectIds } = req.body;

        if (!projectIds || projectIds.length === 0) {
            return res.status(400).json({ message: 'No projects selected.' });
        }
        if (hasInvalidObjectId(projectIds)) {
            return res.status(400).json({ message: 'Invalid project IDs provided.' });
        }

        try {
            const result = await Project.updateMany(
                { _id: { $in: projectIds } },
                { $set: { done: false } }
            );

            res.status(200).json({ message: 'Projects marked as active successfully', result });
        } catch (error) {
            console.error('Error marking projects as active:', error);
            res.status(500).json({ message: 'Error marking projects as active', error });
        }
    });

    router.delete('/permanently-delete-projects', isAuthenticated, requirePermission(PERMISSIONS.DELETE_ALL), async (req, res) => {
        const { projectNames, category, type } = req.body;
        const gfs = requireGfs(res);
        if (!gfs) return;

        if (!projectNames || projectNames.length === 0) {
            return res.status(400).json({ message: 'No projects selected.' });
        }
        if (projectNames.some(projectName => hasPathTraversal(projectName))) {
            return res.status(400).json({ message: 'Invalid project name.' });
        }

        try {
            await Project.deleteMany({
                name: { $in: projectNames },
                category,
                type
            });

            for (const projectName of projectNames) {
                const files = await gfs.find({ 'metadata.projectName': projectName }).toArray();
                for (const file of files) {
                    await gfs.delete(file._id);
                }

                await Folder.deleteMany({ projectName });
            }

            res.status(200).json({ message: 'Items deleted successfully' });
        } catch (error) {
            console.error('Error deleting projects:', error);
            res.status(500).json({ message: 'Error deleting projects', error });
        }
    });

    return router;
}

module.exports = createProjectRoutes;
