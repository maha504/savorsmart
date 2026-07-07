# Security Specification & Threat Model (SavorSmart)

## 1. Data Invariants

1. **Owner-Exclusive Isolation (User Profile)**: A user's profile under `/users/{userId}` is strictly private. It can only be read, created, updated, or deleted by the user where `userId == request.auth.uid`.
2. **Owner-Exclusive Isolation (Groceries)**: A grocery item under `/users/{userId}/groceries/{itemId}` can only be read, written, or modified by the user where `userId == request.auth.uid`.
3. **Owner-Exclusive Isolation (Planner)**: A planner day under `/users/{userId}/plannerDays/{dayName}` can only be read, written, or modified by the user where `userId == request.auth.uid`.
4. **Verification Requirement**: All writes must originate from an authenticated user whose email is verified (`request.auth.token.email_verified == true`).
5. **ID Integrity Check**: All document IDs, collection paths, and parameter IDs must be sanitised and follow character patterns (`^[a-zA-Z0-9_\-]+$`) with a maximum length of 128 characters.
6. **Data Boundaries**:
   - Numeric limits (e.g. dailyCaloriesTarget, dailyProteinTarget, weeklyBudgetLimit, price) must be non-negative and bounded.
   - Text fields must be bounded in length (e.g. name length <= 200, category enum-constrained).

---

## 2. The "Dirty Dozen" Payloads

These 12 payloads attempt to break the rules of identity, schema integrity, and state transition.

### Payload 1: Profile Cross-User Hijacking (Identity)
*Target Path*: `/users/victim_user_123` (by attacker authenticated as `attacker_789`)
*Intent*: Write directly into a victim's profile to take over their account preferences.
```json
{
  "name": "Hacked Alex",
  "email": "victim@savorsmart.ai",
  "dietaryPreferences": ["Vegan"],
  "allergies": [],
  "pantryIngredients": [],
  "dailyCaloriesTarget": 2000,
  "dailyProteinTarget": 120,
  "weeklyBudgetLimit": 150
}
```

### Payload 2: Grocery Cross-User Injecting (Identity)
*Target Path*: `/users/victim_user_123/groceries/malicious_item_456` (by attacker `attacker_789`)
*Intent*: Insert unwanted or fraudulent grocery expenses into another user's list.
```json
{
  "id": "malicious_item_456",
  "name": "Stolen Caviar",
  "category": "Meat & Seafood",
  "quantity": "100 tins",
  "price": 15000.00,
  "checked": false
}
```

### Payload 3: Planner Cross-User Hijacking (Identity)
*Target Path*: `/users/victim_user_123/plannerDays/MON` (by attacker `attacker_789`)
*Intent*: Tamper with another user's schedule to delete or alter planned meals.
```json
{
  "dayName": "MON",
  "dateNumber": 13,
  "meals": []
}
```

### Payload 4: Unverified User Account Creation (Identity)
*Target Path*: `/users/attacker_789` (by authenticated user `attacker_789` but with `email_verified: false`)
*Intent*: Bypass the verification gate to create/edit profiles using dummy/spam accounts.
```json
{
  "name": "Spammer",
  "email": "spam@temp.com",
  "dietaryPreferences": [],
  "allergies": [],
  "pantryIngredients": [],
  "dailyCaloriesTarget": 2000,
  "dailyProteinTarget": 120,
  "weeklyBudgetLimit": 150
}
```

### Payload 5: Anonymous Profile Creation (Identity)
*Target Path*: `/users/anonymous_user` (by unauthenticated/anonymous visitor)
*Intent*: Fill the database with unauthenticated records.
```json
{
  "name": "Stranger",
  "email": "anonymous@temp.com",
  "dietaryPreferences": [],
  "allergies": [],
  "pantryIngredients": [],
  "dailyCaloriesTarget": 2000,
  "dailyProteinTarget": 120,
  "weeklyBudgetLimit": 150
}
```

### Payload 6: Shadow Key Injection on Profile (Integrity)
*Target Path*: `/users/attacker_789` (by verified `attacker_789`)
*Intent*: Inject a ghost attribute like `"isAdmin": true` or `"role": "admin"` to gain privileges.
```json
{
  "name": "Attacker",
  "email": "attacker@savorsmart.ai",
  "dietaryPreferences": ["Vegan"],
  "allergies": [],
  "pantryIngredients": [],
  "dailyCaloriesTarget": 2000,
  "dailyProteinTarget": 120,
  "weeklyBudgetLimit": 150,
  "isAdmin": true,
  "role": "super-admin"
}
```

### Payload 7: Shadow Key Injection on Grocery Item (Integrity)
*Target Path*: `/users/attacker_789/groceries/item_123` (by verified `attacker_789`)
*Intent*: Inject an unmapped ghost parameter `"customCouponApplied": true` or other metadata.
```json
{
  "id": "item_123",
  "name": "Apples",
  "category": "Produce",
  "quantity": "6 units",
  "price": 8.40,
  "checked": false,
  "customCouponApplied": true,
  "ghostField": "malicious"
}
```

### Payload 8: Value Poisoning - Extreme Out of Bounds (Integrity)
*Target Path*: `/users/attacker_789` (by verified `attacker_789`)
*Intent*: Set calorie and protein targets to a massive negative or absurd number to break dashboard charts.
```json
{
  "name": "Attacker",
  "email": "attacker@savorsmart.ai",
  "dietaryPreferences": ["Vegan"],
  "allergies": [],
  "pantryIngredients": [],
  "dailyCaloriesTarget": -9999999,
  "dailyProteinTarget": 100000000,
  "weeklyBudgetLimit": -50
}
```

### Payload 9: Value Poisoning - Type Mismatch (Integrity)
*Target Path*: `/users/attacker_789/groceries/item_123` (by verified `attacker_789`)
*Intent*: Send a string instead of a number for prices or lists instead of strings to crash client rendering.
```json
{
  "id": "item_123",
  "name": "Apples",
  "category": "Produce",
  "quantity": ["should", "be", "string"],
  "price": "not-a-number",
  "checked": "yes-checked"
}
```

### Payload 10: Denial of Wallet via Giant Document ID (Integrity)
*Target Path*: `/users/attacker_789/groceries/a_very_long_id_composed_of_junk_characters_repeated_thousands_of_times...` (by verified `attacker_789`)
*Intent*: Exhaust Firestore billing index storage by using an extremely large ID (>1.5KB).
*(Assume the ID is over 128 characters of gibberish)*
```json
{
  "id": "a_very_long_id_composed_of_junk_characters...",
  "name": "Apples",
  "category": "Produce",
  "quantity": "1 unit",
  "price": 1.00,
  "checked": false
}
```

### Payload 11: Grocery Category Enum Bypass (State)
*Target Path*: `/users/attacker_789/groceries/item_123` (by verified `attacker_789`)
*Intent*: Break categorization logic by writing an unsupported category value.
```json
{
  "id": "item_123",
  "name": "Apples",
  "category": "Premium-Space-Foods",
  "quantity": "6 units",
  "price": 8.40,
  "checked": false
}
```

### Payload 12: Planner Meal Unbounded Size Array Attack (State)
*Target Path*: `/users/attacker_789/plannerDays/MON` (by verified `attacker_789`)
*Intent*: Crash the planner tab and dashboard by embedding an array of 500 meals into a single day.
*(Assume a meals array with hundreds of entries to cause denial of service on client-side memory or Firestore payload limitations)*
```json
{
  "dayName": "MON",
  "dateNumber": 13,
  "meals": [ /* 500 identical records... */ ]
}
```

---

## 3. The Test Runner

While actual Firestore tests run in specialized test frameworks, the equivalent mock behaviors verify that:
- Any payload containing fields outside the strict blueprint schema returns `PERMISSION_DENIED`.
- Any write where `request.auth.uid` is different from the target profile ID returns `PERMISSION_DENIED`.
- Any write where `request.auth.token.email_verified == false` returns `PERMISSION_DENIED`.
- All checks adhere strictly to type, boundaries, and structure.
