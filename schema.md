 # Schema

## 1. Table by table: what columns and types does each one have?

The application uses six main tables,

### 1. User (`users`)

Stores application user profiles. Each user corresponds to a Supabase Auth user.

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID (String) | Primary key; matches Supabase Auth user ID |
| `email` | String | User email; unique |
| `name` | String | User's display name |
| `role` | Role (Enum) | MANAGER or WAITER |
| `created_at` | Timestamp with timezone | Account creation time |
| `updated_at` | Timestamp with timezone | Last update time |

### 2. MenuItem (`menu_items`)

Stores restaurant menu information.

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID (String) | Primary key |
| `name` | String | Menu item name |
| `price_paise` | Integer | Price stored in paise |
| `is_available` | Boolean | Whether the item can be ordered |
| `archived_at` | Nullable timestamp | Archive time; NULL means not archived |
| `created_at` | Timestamp with timezone | Creation time |
| `updated_at` | Timestamp with timezone | Last update time |

The price is stored as an integer in paise instead of a floating-point value to avoid monetary precision issues.

### 3. Order (`orders`)

Stores the main information about each restaurant order.

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID (String) | Primary key |
| `order_number` | String | Human-readable order number; unique |
| `idempotency_key` | Nullable String | Prevents duplicate order creation on repeated requests |
| `table_number` | Integer | Restaurant table number |
| `primary_waiter_id` | UUID (String) | References the primary waiter |
| `status` | OrderStatus (Enum) | Current order status |
| `placed_at` | Timestamp with timezone | Order creation time |
| `served_at` | Nullable timestamp | Time the order was served |
| `archived_at` | Nullable timestamp | Time the order was archived |
| `alert_acknowledged_at` | Nullable timestamp | Latest alert acknowledgement time |
| `updated_at` | Timestamp with timezone | Last update time |

### 4. OrderCollaborator (`order_collaborators`)

Connects waiters with orders they collaborate on.

| Column | Type | Purpose |
|---|---|---|
| `order_id` | UUID (String) | References an order |
| `user_id` | UUID (String) | References the collaborating waiter |
| `added_by` | UUID (String) | References the user who added the collaborator |
| `added_at` | Timestamp with timezone | When the collaborator was added |

The combination of `order_id` and `user_id` forms a composite primary key.

### 5. OrderLine (`order_lines`)

Stores individual menu items belonging to an order.

| Column | Type | Purpose |
|---|---|---|
| `id` | UUID (String) | Primary key |
| `order_id` | UUID (String) | References the parent order |
| `menu_item_id` | UUID (String) | References the original menu item |
| `item_name` | String | Snapshot of the item name |
| `unit_price_paise` | Integer | Snapshot of the item's unit price |
| `quantity` | Integer | Ordered quantity |
| `instructions` | Nullable String | Special preparation instructions |
| `status` | OrderLineStatus (Enum) | ACTIVE, PREPARING, SERVED or VOIDED |
| `void_reason` | Nullable String | Reason for voiding an item |
| `voided_at` | Nullable timestamp | When the item was voided |
| `voided_by` | Nullable UUID (String) | User who voided the item |
| `created_by` | UUID (String) | User who added the item |
| `created_at` | Timestamp with timezone | When the line was created |

### 6. OrderEvent (`order_events`)

Stores the history of actions performed on orders.

| Column | Type | Purpose |
|---|---|---|
| `id` | BigInt | Auto-incrementing primary key |
| `order_id` | UUID (String) | References the related order |
| `event_type` | OrderEventType (Enum) | Type of action performed |
| `actor_id` | UUID (String) | User who performed the action |
| `details` | Nullable JSON | Additional event information |
| `created_at` | Timestamp with timezone | When the event occurred |

The event types include order creation, line addition, line voiding, status changes, collaboration changes, alert acknowledgement, serving, archiving and restoration.

### Enums

The schema defines four enums:

- `Role`: MANAGER, WAITER
- `OrderStatus`: PLACED, ACCEPTED, PREPARING, READY, SERVED, CANCELLED
- `OrderLineStatus`: ACTIVE, PREPARING, SERVED, VOIDED
- `OrderEventType`: ORDER_CREATED, LINE_ADDED, LINE_VOIDED, STATUS_CHANGED, COLLABORATOR_ADDED, COLLABORATOR_REMOVED, ALERT_ACKNOWLEDGED, ORDER_SERVED, ORDER_ARCHIVED, ORDER_RESTORED

## 2. Which relationships are one-to-many, and which are many-to-many?

### One-to-many relationships

- One User can create multiple Orders as their primary waiter.
- One Order can contain multiple OrderLines.
- One MenuItem can appear in multiple OrderLines.
- One Order can have multiple OrderEvents.
- One User can perform multiple OrderEvents.
- One User can create multiple OrderLines.
- One User can void multiple OrderLines.
- One User can be collaborator in different orders.

### Many-to-many relationship

Users and Orders have a many-to-many collaboration relationship through the `OrderCollaborator` table.

- One waiter can collaborate on multiple orders.
- One order can have multiple collaborating waiters.

I used a separate join table instead of an implicit many-to-many relationship because collaboration also needs additional information, such as which waiter joined and when.

The join table uses a composite primary key (`orderId`, `userId`) to prevent the same waiter from being added to the same order more than once.

## 3. Which constraints are enforced by the database, and which by application code — and why did you draw the line there?

### Database-level constraints

I use database constraints to protect the structural integrity of the data.

- Primary keys uniquely identify records.
- Unique constraints prevent duplicate user emails, order numbers and non-null idempotency keys.
- Foreign keys ensure that orders, menu items, collaborators, users and events reference existing records.
- Enum types restrict roles, order statuses, line statuses and event types to supported values.
- Required fields prevent NULL values in mandatory columns.
- The composite primary key on `OrderCollaborator` prevents duplicate collaboration records.
- Foreign key deletion restrictions (`onDelete: Restrict`) prevent deleting records that are still referenced by related records.


### Application-level constraints

Business rules are enforced in the server-side application logic.

Examples include:

- Only Managers can manage menu items and perform Manager-only operations.
- Waiters can access only their own orders and orders they collaborate on.
- Table numbers must be within the permitted range.
- Prices and quantities must be valid and non-negative or positive as appropriate.
- Order status changes must follow the permitted lifecycle.
- Served and cancelled orders cannot be edited.
- Archived orders are read-only until restored.
- Unavailable or archived menu items cannot be added to new orders.
- Collaboration must follow the eligibility rules.

I drew the line this way because database constraints are best for ensuring that records and relationships remain valid, while application logic handles business rules that depend on the authenticated user, current order state and requested operation.

## 4. What did you deliberately denormalise?

The main deliberate denormalisation is in the `OrderLine` table.

I store `item_name` and `unit_price_paise` directly in each order line, even though the line also references the original `MenuItem` through `menu_item_id`.

These fields are snapshots of the menu item at the time it was added to an order.

I did this because menu names and prices can change, and menu items can be archived. Historical orders must still display the original item name and price rather than reflecting later menu changes.

This introduces some intentional duplication, but it preserves historical accuracy and makes past order calculations reliable.

## 5. What would break first if this had 100x the data?

The first challenges would likely be database query performance and the increased load from frequent reads.

1. **Order listing and filtering:** Searching and filtering a much larger order history could become slower.

2. **Dashboard analytics:** Calculating revenue, waiter performance, status breakdowns and order trends across a larger dataset could become expensive.

3. **Order event history:** Retrieving long histories could increase query time and response size. 

4. **Slow-order polling:** Polling every 30 seconds could generate many database requests with a large number of active users.

5. **Database connections:** More concurrent users and requests could put pressure on the database connection pool. 

