# Hostinger Deployment Guide

This guide explains how to deploy the PackCatalog backend to Hostinger (VPS or Node.js hosting).

## Prerequisites

- Node.js (version 18.17.0 or higher)
- MySQL Database
- PM2 (Process Manager) installed globally on the server

## Deployment Steps

### 1. Upload Files
Zip the `backend` directory (excluding `node_modules` and `prisma/dev.db`) and upload it to your Hostinger server via File Manager or Git.

### 2. Install Dependencies
Navigate to the project directory on the server and run:
```bash
npm install
```
This will also run `prisma generate` as a post-install step.

### 3. Configure Environment Variables
Create a `.env` file in the `backend` directory based on `.env.example`.
Ensure you set:
- `DATABASE_URL` with your Hostinger MySQL credentials.
- `JWT_SECRET` and `JWT_REFRESH_SECRET` to strong random strings.
- `ALLOWED_ORIGINS` with your frontend domain(s).

### 4. Run Database Migrations
Apply Prisma migrations to your production MySQL database:
```bash
npx prisma migrate deploy
```

### 5. Start the Application with PM2
Start the server using PM2 to keep it running in the background:
```bash
pm2 start server.js --name "packcatalog-backend"
```

To ensure PM2 restarts the app on server reboot:
```bash
pm2 save
pm2 startup
```

## Verification

Check the health of the API by visiting:
`https://your-api-domain.com/api/health`

It should return `{ "status": "ok" }`.

## Troubleshooting

- **CORS Errors**: Ensure the origin in the browser matches one of the domains listed in `ALLOWED_ORIGINS` in your `.env`.
- **Database Connection**: Verify that the MySQL user has access to the database from the host where the Node.js app is running.
