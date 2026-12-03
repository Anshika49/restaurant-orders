## **Decisions**

### **Decision 1**

- **Chose:** Supabase Auth for user authentication.
- **Rejected:** Building custom authentication with database sessions and password hashing.
- **Why:** Supabase Auth provided a simpler and more secure authentication solution, reducing unnecessary complexity.

### **Decision 2**

- **Chose:** Prisma ORM with PostgreSQL for database management.
- **Rejected:** Writing raw SQL queries for all database operations.
- **Why:** Prisma made database queries, relationships, and schema management easier to maintain.

### **Decision 3**

- **Chose:** A separate `OrderCollaborator` table for order collaboration.
- **Rejected:** An implicit many-to-many relationship.
- **Why:** The join table stores additional information, such as which waiter joined an order and when they joined. Waiters can join eligible orders themselves.

### **Decision 4**

- **Chose:** Polling every 30 seconds for slow-order alerts.
- **Rejected:** Implementing WebSockets or real-time event infrastructure.
- **Why:** Polling was simpler to implement and sufficient for the application's alert requirements without adding infrastructure complexity.

### **Decision 5**

- **Chose:** Allowing any eligible waiter to join another waiter's or a manager's order.
- **Rejected:** Requiring the manager or primary waiter to add collaborators.
- **Why:** Self-service collaboration makes teamwork faster and avoids depending on another person to grant access.

**Later reversed:** Initially, the collaboration approach involved a primary waiter or manager adding collaborators. We changed it to self-service joining because we wanted waiters to collaborate independently through the Joinable Orders section.