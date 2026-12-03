# Submission

## Links

- **GitHub repository:** https://github.com/Anshika49/restaurant-orders
- **Live application:** https://restaurant-orders-beta.vercel.app

## Notes for the reviewer

This is a restaurant order management application with separate Manager and Waiter roles.
The application may take a little time to sign in and load the pages.

## Demo credentials

| Role | Email | Password |
|------|-------|----------|
| Manager | manager@manager.com | manager |
| Waiter | waiter@waiter.com | waiter |
|Waiter  | waiter1@waiter.com | waiter1 |

## Stack

| Layer | What you used | Why |
|-------|---------------|-----|
| Frontend | Next.js, React, TypeScript, Tailwind CSS | To build a responsive, component-based user interface with type safety. |
| Backend | Next.js App Router, API Route Handlers, Prisma ORM, Zod | To implement server-side logic, secure APIs, database operations and input validation. |
| Database | Supabase PostgreSQL | To store users, menu items, orders, collaborators and order event history. |
| Authentication | Supabase Auth | To provide secure authentication and session management for Manager and Waiter accounts. |
| Hosting | Vercel and Supabase | To deploy the Next.js application and host the database and authentication services. |

## Goal checklist

| # | Goal | Status | Notes |
|---|------|--------|-------|
| 1 | Accounts and roles | Done | Separate accounts for Manager and Waiter. used protected routes and server-side authorization. |
| 2 | Orders | Done | Create orders, manage order items, update quantities and void items with reasons. |
| 3 | Order Lines | Done |  New item can be added anytime before serving and full order total is visible.|
| 4 | Order lifecycle with rules | Done | Track order statuses with lifecycle validation and restrictions. |
| 5 | Order collaboration | Done | Waiters can join eligible orders and manage their collaboration. |
| 6 | Finding Order  | Done | Filter orders based on different options. |
| 7 | Bulk operations | Done | Perform bulk actions and export order data. |
| 8 | Dashboard analytics | Done | Display order statistics, status breakdowns, waiter performance and order trends. |
| 9 | History | Partial | History of every order. |
| 10 | Slow-order alerts | Done | Identify delayed orders, acknowledge alerts and provide recurring reminders. |

## How much time did you actually spend?

Approx 3-3.5 hours daily which is equivalent to 18-20 hours.

## What would you do next, with another 12 hours?

With another 12 hours, I would focus on:

1. Improving the UI/UX of the project.
2. Improving error handling and edge-case validation across the application.
3. Performing additional testing across different screen sizes and devices.
4. Improving performance for order listing, filtering and dashboard analytics.
5. Adding more features in the application.


## What are you least happy with in this codebase, and why?

Although the application has a structured service layer and server-side validation,i would like to improve it by adding automated integration tests which would make it easy to catch regressions when adding or modifying features.

I would also like to continue refining the UI and error-handling experience to make the application more reliable and intuitive for restaurant staff.