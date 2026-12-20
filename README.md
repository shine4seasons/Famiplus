# FamiPlus Management Website

Node.js + Express + EJS application for managing FamiPlus accounts, permissions, project groups, projects, folders, and uploaded files.

## Requirements

- Node.js 18+
- MongoDB connection string

## Environment

Copy `.env.example` to `.env` and update the values:

```env
MONGO_URI=mongodb://localhost:27017/famiplus
SESSION_SECRET=replace-with-a-long-random-secret
FILE_EXPLORER_ROOT=.
PORT=3000
CORS_ORIGIN=
NODE_ENV=development
JSON_BODY_LIMIT=1mb
```

Do not commit real database credentials. `.env` is ignored by git; if a credential has been shared or committed, rotate it before deploying.
`SESSION_SECRET` is required when `NODE_ENV=production`.

## Run

```bash
npm install
npm run start
```

The app runs at:

```text
http://localhost:3000
```

Health check:

```text
GET /health
```

## Useful Scripts

- `npm run start`: start the app.
- `npm run dev`: start the app for local development.
- `npm run check`: check server-side JavaScript syntax.
- `npm test`: currently runs the syntax check.
- `npm run backfill:file-metadata`: sync existing GridFS files into `Files` metadata.
- `npm run backfill:folder-tree`: normalize folder metadata, fill `fullPath`, and report duplicate/orphan folder paths.

## Structure

- `app.js`: Express setup, sessions, Mongo/GridFS setup, upload middleware, router mounting.
- `config/database.js`: MongoDB connection.
- `config/session.js`: session and cookie options.
- `config/cors.js`: CORS options.
- `config/upload.js`: Multer upload directories and limits.
- `constants/permissions.js`: shared permission and level constants.
- `middleware/auth.js`: login/admin/permission middleware.
- `middleware/securityHeaders.js`: baseline HTTP security headers.
- `middleware/viewLocals.js`: shared EJS locals.
- `middleware/errorHandler.js`: 404 and error responses.
- `models/index.js`: Mongoose schemas and models.
- `routes/viewRoutes.js`: EJS page rendering routes.
- `routes/authRoutes.js`: login/logout APIs.
- `routes/accountRoutes.js`: account APIs.
- `routes/permissionRoutes.js`: permission APIs.
- `routes/categoryRoutes.js`: category and subcategory APIs.
- `routes/projectRoutes.js`: project APIs and project ZIP downloads.
- `routes/fileRoutes.js`: folder/file upload, download, delete, and rename APIs.
- `routes/api.js`: restricted file explorer API.
- `utils/security.js`: password hashing and path safety helpers.

## Notes

- New passwords are stored with `crypto.scrypt` hashes.
- Existing plaintext passwords are still accepted once and upgraded to a hash after successful login.
- Sensitive write/download/delete APIs require login and permission checks.

## File management regression checks

After `npm ci`, run `npm test` for syntax checks and six Node tests covering project paths, Vietnamese folder names, literal search patterns and batch ID validation. These helper tests run without MongoDB. They do not exercise route permissions.
