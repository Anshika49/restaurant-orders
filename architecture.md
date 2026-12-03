## **Architecture**

### **1. What are the moving pieces, and how do they talk to each other?**

The application uses Next.js, React, TypeScript, Tailwind CSS, Supabase Auth, PostgreSQL, and Prisma. The frontend sends requests to Next.js API routes. These routes validate input, verify the user's identity and role, and call the service layer. Prisma communicates with PostgreSQL to read or update data. Supabase handles authentication.

### **2. Where does each piece run?**

- **Frontend:** Runs in the user's browser.
- **Next.js application and API routes:** Run on the server, locally during development and on Vercel after deployment.
- **Supabase Auth:** Handles login and authentication.
- **PostgreSQL:** Hosted by Supabase and stores application data.
- **Prisma:** Runs on the server and acts as the ORM between the application and database.

### **3. What is the request path for one representative user action, end to end?**

When a waiter creates an order, the browser submits the selected menu items and table number to a Next.js API route. The server verifies the logged-in user and their role, validates the input, and calls the order service. The service uses Prisma to check menu items and save the order and its line items in PostgreSQL. The server returns the result, and the frontend updates the order list.

### **4. What did you decide not to build, and why?**

I decided not to build custom authentication, WebSocket-based real-time updates, a separate backend using Express or Render, or unnecessary advanced features. Supabase Auth and Next.js already covered the required functionality, while 30-second polling was sufficient for slow-order alerts. This kept the architecture simpler and easier to maintain.