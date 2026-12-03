## **AI Prompts**

I used AI (ChatGPT and Antigravity) throughout development to plan the architecture, generate code, debug issues, and improve the application.

### **1. Menu and order management**

**Prompt:**\
Asked AI to implement order creation, editing, status management, and order history.

**What you got:**\
Menu management and order workflows with database integration.

**What you corrected:**\
Fixed duplicate order creation caused by repeated submissions and improved validation and navigation.

### **2. Collaboration and slow-order alerts**

**Prompt:**\
Asked AI to implement waiter collaboration, joinable orders, order lifecycle management, and slow-order alerts.

**What you got:**\
Self-service collaboration, order history, archive/restore, and alert functionality.

**What you corrected:**\
Initially, the collaboration design allowed others to add waiters. I changed it so waiters could join eligible orders themselves. I also clarified that waiters must not see their own orders in Joinable Orders.

### **3. Analytics, bulk operations, and exports**

**Prompt:**\
Asked AI to implement dashboard analytics, bulk menu/order actions, filters, and CSV exports.

**What you got:**\
Dashboard statistics, bulk operations, filtering, and export functionality.

**What you corrected:**\
Refined permissions, date handling, per-item bulk validation, and CSV security requirements.


**Example of an incorrect AI output:** AI initially suggested that managers or primary waiters should add collaborators. I checked this against the intended workflow, corrected the requirement to self-service joining, and updated the implementation prompt accordingly. Also AI did a mistake that the primary waiter were able to see the orders created by them in joinable orders section.