require('dotenv').config();

const mongoose = require('mongoose');
const { GridFSBucket } = require('mongodb');
const connectDatabase = require('../config/database');
const { Files } = require('../models');

async function backfillFileMetadata() {
    await connectDatabase();
    const gfs = new GridFSBucket(mongoose.connection.db, {
        bucketName: 'uploads'
    });

    const gridFiles = await gfs.find({}).toArray();
    let updated = 0;
    let skipped = 0;

    for (const gridFile of gridFiles) {
        const metadata = gridFile.metadata || {};
        if (!metadata.projectName || !metadata.path) {
            skipped += 1;
            continue;
        }

        const result = await Files.findOneAndUpdate(
            {
                projectName: metadata.projectName,
                path: metadata.path,
                filename: gridFile.filename
            },
            {
                $set: {
                    gridFsId: gridFile._id,
                    size: gridFile.length,
                    mimeType: metadata.mimeType || gridFile.contentType,
                    uploadedBy: metadata.uploadedBy,
                    updatedAt: new Date()
                },
                $setOnInsert: {
                    filename: gridFile.filename,
                    projectName: metadata.projectName,
                    path: metadata.path,
                    uploadedAt: metadata.uploadDate || gridFile.uploadDate || new Date()
                }
            },
            {
                new: true,
                upsert: true
            }
        );

        if (result) {
            updated += 1;
        }
    }

    console.log(`Backfill complete. Updated or inserted: ${updated}. Skipped: ${skipped}.`);
    await mongoose.disconnect();
}

backfillFileMetadata().catch(async (error) => {
    console.error('Backfill failed:', error);
    await mongoose.disconnect();
    process.exit(1);
});
