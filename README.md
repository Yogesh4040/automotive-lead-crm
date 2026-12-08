
# Automotive Lead Management CRM

## Project Overview

The Automotive Lead Management CRM is a backend application designed to manage customer enquiries and service leads for an automotive service business.

The system helps manage customer information, track enquiries, detect duplicate leads, manage sales activities, and monitor lead progress through different pipeline stages.

It provides a REST API for CRM operations and server-rendered public pages for the automotive service business.

## Technologies Used

- Node.js 22+
- SQLite Database
- JavaScript
- REST API
- HTML and CSS
- JWT Authentication
- SQL Database Migrations

## Key Features

1. User authentication and authorization.
2. Admin and Sales user roles.
3. Customer and lead management.
4. Duplicate lead detection using phone number and email.
5. Lead assignment and tracking.
6. Lead pipeline management.
7. Automatic lead stage history tracking.
8. Input validation and error handling.
9. Protected API endpoints.
10. Server-rendered Home, Services and Contact pages.

## Project Requirements

- Node.js version 22.5 or newer.
- npm package manager.

## Installation and Setup

Clone or download the project.

Open the project folder in VS Code.

Install and configure the application:

```bash
npm install
```

Create the environment file.

For Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Configure the JWT_SECRET in the .env file.

Run database migrations:

```bash
npm run migrate
```

Insert sample data:

```bash
npm run seed
```

Start the application:

```bash
npm start
```

Open the application:

http://localhost:3000

API health check:

http://localhost:3000/health

## Demo Login Credentials

### Administrator

Email: admin@autocare.test

Password: Admin@12345

### Sales User

Email: sales@autocare.test

Password: Sales@12345

Note: These credentials are provided for local development and demonstration only.

## REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/auth/login | User login |
| GET | /api/me | Current user details |
| GET | /api/meta | Application metadata |
| GET | /api/leads | View leads |
| POST | /api/leads | Create a lead |
| GET | /api/leads/:id | View lead details |
| PATCH | /api/leads/:id | Update lead |
| PATCH | /api/leads/:id/stage | Update pipeline stage |
| GET | /api/leads/:id/history | View lead history |
| DELETE | /api/leads/:id | Delete lead |
| GET | /api/customers | View customers |
| GET | /api/users | View users |
| POST | /api/users | Create users |

Protected endpoints require a valid JWT bearer token.

## Lead Management Workflow

New → Contacted → Qualified → Appointment Scheduled → Converted

Lost leads can also be recorded.

Every pipeline transition is stored in the lead stage history.

## Database Structure

The application uses a relational SQLite database.

Main database tables:

- users
- customers
- brands
- lead_sources
- pipeline_stages
- leads
- lead_stage_history
- duplicate_lead_events
- schema_migrations

The Entity Relationship Diagram is available at:

docs/ER_DIAGRAM.png

## Role-Based Access Control

### Admin
- View and manage all leads.
- Assign leads to sales users.
- Create users.
- Delete leads.
- Access administrative operations.

### Sales
- Create new leads.
- View assigned or created leads.
- Update accessible leads.
- Change pipeline stages.
- View lead history.

## Testing

Run the automated test suite:

```bash
npm test
```

### Test Results

- Total tests: 9
- Passed: 9
- Failed: 0

The tests cover authentication, API security, validation, lead creation, duplicate detection, pipeline history and role permissions.

## Project Structure

```text
automotive-crm/
│
├── db/
│   └── migrations/
│
├── docs/
│   ├── ER_DIAGRAM.png
│   ├── ER_DIAGRAM.mmd
│   └── TEST_RUN.png
│
├── public/
│
├── scripts/
│   ├── migrate.js
│   └── seed.js
│
├── src/
│   ├── app.js
│   ├── db.js
│   ├── security.js
│   ├── server.js
│   └── validation.js
│
├── test/
│   └── crm.test.js
│
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## Project Documentation

The project includes:

- Entity Relationship Diagram.
- Database migration scripts.
- Automated test evidence.
- Installation and setup instructions.
- REST API documentation.

## Security Notes

Passwords are stored using PBKDF2-HMAC-SHA256 password hashing.

Authentication uses signed JWT bearer tokens.

Environment secrets should be configured securely before deployment.

Demo credentials must be changed before production use.

---

**Project:** Automotive Lead Management CRM  
**Technology:** Node.js and SQLite  
**Status:** Implemented and locally tested
