Read 'AGANTS.md' before stating

Use supabase for the Auth 

NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key

# Carbona Authentication System

Implement an authentication system with two user roles: **Admin** and
**Employee**.

## 1. Admin Registration

The Admin registers the company first:

-   Company name
-   Sector
-   Tax registration number (unique identifier)
-   Number of employees
-   Facility numbers

After registering the company, the Admin creates their own account:

-   Full name
-   Email
-   Password

The system creates the company and associates the Admin account with it.

## 2. Employee Registration

Employees cannot register independently.

The Admin generates invitation codes from the dashboard and shares them
with employees.

Employees register using:

-   Full name
-   Email
-   Password
-   Invitation code

The system validates the invitation code and automatically associates
the employee with the company that generated it.

## 3. Roles and Permissions

### Admin

-   Manage company information.
-   Manage facilities.
-   View and manage employees.
-   Generate and revoke invitation codes.
-   Access company records, analysis, and reports.

### Employee

-   Access their company's dashboard.
-   Upload and manage permitted records.
-   View company analysis and reports according to their permissions.

## 4. Important Requirements

-   Each company must have a unique tax registration number.
-   Each user belongs to one company.
-   Each user has either an `admin` or `employee` role.
-   Employees cannot choose their company or assign themselves a role.
-   Invitation codes must be linked to a specific company.
-   Invitation codes should support expiration, usage limits, and
    revocation.
-   Employees must use a valid invitation code to register.
-   Users must never access another company's data.

## 5. Implementation

Inspect the existing authentication system, database, and frontend
before making changes. Integrate this workflow into the current Carbona
architecture rather than rebuilding existing functionality.


- make DB migrations 
- create structurd logs and tracing
- make ignore files example: gitignore and envignore and update them contstatly
- make a requirements.txt file for the requirements you will add
- Do not bypass architecture without clear technical reason.
- Make test folder that has test functions for everynew feature


### check when done 
- All the modules work proprly
- no errors
