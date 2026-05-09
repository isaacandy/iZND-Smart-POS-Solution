# Security Specification - iZND POS

## Data Invariants
1. A **Table** can only be clear (AVAILABLE) if there are no OPEN orders associated with it.
2. An **Order** must have at least one item and a valid `tableId`.
3. Only **Staff** (Waiters, Cashiers, Admins) can update order item statuses to `READY` or `SERVED`.
4. Only **Waiters** or **Cashiers** can set an order item status to `VOIDED` once it has been `SENT`.
5. **Customers** can only create orders and read their own table's status/orders.

## The "Dirty Dozen" Payloads
1. **Identity Spoofing**: Attempt to create an order with a fake `source: 'CASHIER'` from a non-staff auth.
2. **Resource Poisoning**: Create a table with a 1MB string as the `number`.
3. **Privilege Escalation**: Update own user profile to set `role: 'ADMIN'`.
4. **State Shortcutting**: Update an order status directly to `PAID` without going through the payment flow.
5. **Orphaned Write**: Create an order for a `tableId` that doesn't exist.
6. **Shadow field injection**: Update a table with an extra `isVerified: true` field.
7. **Negative Price**: Create a menu item with `price: -100`.
8. **PII Leak**: Attempt to list all `users` as an unauthenticated user.
9. **Email Spoofing**: Attempt to access admin routes with a non-verified email that matches an admin email.
10. **Terminal State Break**: Attempt to update an order after its status is `PAID`.
11. **Massive Array**: Create an order with 10,000 items.
12. **Unauthorized Void**: Customer attempting to `VOID` an item that is already `PREPARING`.

## Test Runner (Draft)
See `firestore.rules.test.ts` for implementation.
