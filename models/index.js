const mongoose = require('mongoose');

const subcategorySchema = new mongoose.Schema({
    name: { type: String, required: true },
    group: { type: String, required: true },
    mainCategory: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

const accountSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: String,
    position: String,
    level: String,
    dob: Date,
    project: String,
    option: Boolean,
    activate: { type: Boolean, default: true }
});

const permissionSchema = new mongoose.Schema({
    level: String,
    permissions: [String]
});

const filesSchema = new mongoose.Schema({
    filename: String,
    path: String,
    projectName: String,
    gridFsId: mongoose.Schema.Types.ObjectId,
    size: Number,
    mimeType: String,
    uploadedBy: mongoose.Schema.Types.ObjectId,
    uploadedAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const folderSchema = new mongoose.Schema({
    folderName: String,
    projectName: String,
    path: String,
    fullPath: String,
    createdBy: mongoose.Schema.Types.ObjectId,
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

const projectSchema = new mongoose.Schema({
    name: { type: String, required: true },
    category: { type: String, required: true },
    type: { type: String, required: true },
    subtype: String,
    done: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now }
});

const categorySchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now }
});

filesSchema.index({ projectName: 1, path: 1, filename: 1 });
filesSchema.index({ gridFsId: 1 });
folderSchema.index({ projectName: 1, path: 1, folderName: 1 });
folderSchema.index({ projectName: 1, fullPath: 1 });
projectSchema.index({ name: 1, category: 1, type: 1, subtype: 1 });

module.exports = {
    Subcategory: mongoose.models.Subcategory || mongoose.model('Subcategory', subcategorySchema),
    Account: mongoose.models.Account || mongoose.model('Account', accountSchema),
    Permission: mongoose.models.Permission || mongoose.model('Permission', permissionSchema),
    Files: mongoose.models.Files || mongoose.model('Files', filesSchema),
    Folder: mongoose.models.Folder || mongoose.model('Folder', folderSchema),
    Project: mongoose.models.Project || mongoose.model('Project', projectSchema),
    Category: mongoose.models.Category || mongoose.model('Category', categorySchema)
};
