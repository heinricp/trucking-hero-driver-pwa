Trucking Hero - PWA Specification

Version: 3.0

Date: 2025-12-10

## 1. Introduction

### 1.1. Project Overview

The "Trucking Hero" project aims to develop a Progressive Web Application (PWA) to replace a subset of functionality currently handled by a Softr application. The primary goal is to provide drivers with a modern, reliable, and "offline-first" mobile application for completing key tasks.

The initial release (MVP) will focus exclusively on the Fuel Expense capturing workflow.

### 1.2. Key Objectives

- Offline-First: The PWA must be fully functional offline. Data (including images and PDF documents) must be stored locally on the device and synced in the background when an internet connection is available.

- Modern UI/UX: The application should have a modern, visually appealing, and intuitive user interface.

- Performance: The app must be fast and responsive, even on devices with slow or intermittent internet connections.

- Backend Reusability: The existing Airtable base must be used as the backend database.

- Authentication Independence: The app will use a custom "Magic Link" (Passwordless) authentication flow, removing dependencies on third-party portals like Softr.


### 1.3. Out of Scope (for MVP)

- Ad-hoc Expense Creation: Drivers cannot create new (unplanned) fuel expenses. The workflow only supports completing pre-created orders.

- Other Expense Types: The app will not handle any expenses other than fuel.

- Load Management: All functionality related to the maintenance of loads is out of scope for this version.


##

---

2. System Architecture

### 2.1. Technology Stack

- Framework: Nuxt 4 (Vue 3).

- Architecture: The application will be built as a single project using Nuxt. The frontend (PWA) will communicate with the backend logic (BFF) via Nuxt Server Routes (/server/api/...).

- Backend: Airtable (Business Account).

- Base ID: app13TFn8mmLUPHkb

- API Reference: [Airtable Web API](https://airtable.com/developers/web/api/introduction)


- Authentication: Custom Magic Link (Passwordless) via Airtable Automation.

- Local Storage: IndexedDB (via Dexie.js or localforage) for storing offline data, including JSON records, image blobs, and document binaries.

- Deployment: Docker Container.


- The application must be containerized (Node.js runtime) and capable of running in a standard Docker environment.

##

---

3. Authentication (Magic Link)

### 3.1. Overview

The app will use a passwordless login system. The user enters their email, receives a link via email, and clicks it to authenticate.

### 3.2. Schema Requirements

The Users table (tbltnveTU5hycZO4G) requires two new fields to support this flow:

1. Magicauthtoken (Single Line Text): To store the temporary 6-digit code or UUID.

2. Magicauthexpiry (Date & Time): To store the expiration timestamp of the token.


### 3.3. The Login Flow

1. Request:

- User enters their Email Address in the PWA Login Screen.

- PWA sends the email to the Nuxt BFF.


2. Generation (BFF):

- BFF searches the Users table for the email.

- If found: BFF generates a cryptographically secure random token (e.g., a 6-digit code or UUID) and calculates an expiry time (Current Time + 8 hours).

- BFF updates the User's record in Airtable with the Token and Expiry values.


3. Delivery (Airtable Automation):

- An Airtable Automation triggers when the magicauthtoken field is updated.

- Action: Send an email to the User.

- Template: The email body must contain a link constructed as:  
  https://[YOUR_APP_DOMAIN]/auth/verify?token={magicauthtoken}

- Note: The [YOUR_APP_DOMAIN] portion is configured directly inside the Airtable Automation email body, allowing for easy updates without redeploying code.


4. Verification:

- User clicks the link on their device.

- The PWA opens the /auth/verify route and extracts the token from the URL query parameters.

- PWA sends the token to the Nuxt BFF.

- BFF Validation:


- Fetches the user with that matching token.

- Checks if NOW < magicauthexpiry.


- If Valid: BFF generates a long-lived JWT (Session Token, expires after 90 days), clears the magicauthtoken in Airtable, and returns the JWT to the PWA.

5. Proactive Refresh & Status Check:

- To prevent session expiration and data loss, the PWA automatically requests a new 90-day JWT when the current token is older than 80 days.

- This happens in the background during periodic synchronization when the device is online.

- **Active Status Verification:** During the refresh request, the BFF must verify that the user's "Active user status" field in Airtable is still set to "Active".

- **Inactive Account Handling:** If the user status is no longer "Active", the BFF will return a 403 Forbidden error instead of a new token. 

- **Final Sync:** Upon receiving a 403 during token refresh, the PWA will attempt one final synchronization of any pending local data (using the existing, still-valid token) before redirecting the user to the "Session Expired" page.

### 3.4. Session Persistence

- Offline: The PWA must remain "logged in" offline using the stored JWT.

- Graceful 401 Handling: If the JWT expires while online (401 error), the app must NOT clear the local IndexedDB if there is unsynced data. Instead, it must:
  1. Suspend background sync (via a global flag).
  2. Redirect the user to a "Session Expired" page to request a new Magic Link.
  3. Preserving the local data ensures that the driver can re-authenticate and sync their work once the new session is established.

- Standard Logout: A manual logout from the Settings page must still clear the local database and redirect to the Login screen.


### 3.5. Security Filter

- Critical: All data queries (GET, POST, PATCH) must be filtered by the logged-in user's Trucking hero clients ID (flddlGQcmu6bKZqIn). A user must never see data from another client.

##

---

4. Data Model (Airtable)

Based on the provided schema, the following tables are relevant for the MVP.

- Users (tbltnveTU5hycZO4G): Represents drivers.

- Important Field: Current truck (fldnKLSuL60RxlsAk).

- New Fields: fld_auth_token, fld_auth_expiry.


- Trucks (tbltSgcn2BtdTMQnb): Represents vehicles.

- Refueling locations (tblFkGbTQ9eCyUOjb): Represents fuel stations.

- All driver expenses (tblP4whXpHjyIaZyU): The core table for fuel orders.


- Note: This is the primary target for data entry.

- LoadsOrders (tblU3sm7RfScVnlP9): Represents loads.

- Note: After the user signin, this table is used to retrieve the current load linked.

- Filter: Only retrieve loads for the same “Trucking hero client” as the driver and where the “Multiple loads driver update” (fldUr8WNRKJMaoKt9) does not equal “Done with loads trip” (seleb4qe4Hl8zbCIe).


##

---

5. Functional Requirements (MVP)

### 5.1. F1: PWA Installation

- F1.1: The web application must be a valid PWA (manifest.json, service worker).

- F1.2: Browser must prompt "Add to Home Screen" on mobile.

- F1.3: Provide a manual "Install App" button within the UI.


### 5.2. F2: Offline Data Synchronization

- F2.1: Sync Queue: Any data created or updated while offline (updated expense records, photos) must be stored in a local queue (IndexedDB). The data stored by the driver while offline will take preference over changes made by the office staff online.

- F2.2: Trigger Logic: The service worker/app must attempt to process the queue when:


- The app launches.

- The device comes online.

- Interval: Every 10 minutes (only while the app is open/foreground).

- After a successful sync, set the status to “Synced”.


- F2.3: Failure Strategy:

- Non-Blocking: If a record fails to sync, do not block the rest of the queue.

- Retry Limit: Retry a failed item max 5 times. After 5 failures, mark as "Failed" in the UI history. Include a “Pending” status while the data has not yet synced.


- F2.4: Conflict Resolution ("Zombie Records"):

- If the Office deletes a Load from Airtable while the driver is offline, the Sync will return a 404 Not Found.

- Resolution: The app must catch the 404 and automatically mark the status to “Orphaned”. These should be visible in the history, but not be synced again.


- F2.5: Housekeeping

- Successful and Orphaned records can be deleted from local storage after 15 days from the last status update.

### 5.3. F3: Fuel Expense Workflow

#### F3.1: Home Screen

- Purpose: The main screen of the application. The driver immediately sees their current load information.

- Data Source: LoadsOrder table. Filter by logged-in User's "Trucking hero client" AND where Driver (fldHLi2WyoYjOmQUT) matches the current user.
- 
- UI Elements:
- The top of the page should display the Application name, date and time (YYYY-MM-DD hh:mm) that date was last sync'ed, and include a logout button
- Welcome message (e.g., “Welcome John Doe”).
- Current Load Card:
- Truck (fldXlVcp7WHaVO5HM)
- Load Reference
- Client
- Multiple Loads Driver Update
- Latest Driver Note (fldlikt87CL2Hjp1e)
- Pickup location 1 (fldPjTMrsqZjQv67q)
- Drop Off Location 1

- Actions: “Add Fuel Expense” (F3.2) and “View Fuel History” (F3.5).

#### F3.2: Add Fuel Expense (Select Truck)

- Display Logic:

1. Retrieve: Fetch the Current truck (fldnKLSuL60RxlsAk) from the logged-in User's profile (tbltnveTU5hycZO4G).

2. Retrieve: Fetch the list of Trucks where the truck belongs to the Trucking Hero Client (fld9w3TYTlPhtQjpx) and where the Active status (fldFcssIhFcWWzhx5) equals “Active” (selkBMv5JK47BEhoS).


- UI Layout:

- Section 1 (Top): Display the driver's linked Current truck (if available) with a clear label (e.g., "Your Assigned Truck"). This makes the most likely choice the easiest to tap.

- Section 2 (Below): Display the list of all other active trucks for the client.


- Information to Show:

- Truck Name/Number (fldBSmRC9qAtrDPmd)

- Truck Registration number (fld5bvbxWciT8XTOU)


- Action: Allow the user to select a Truck to proceed.

#### F3.3: Add Fuel Expense (Open Orders)

- Display Logic:

- Display "Open Fuel Orders" (tblP4whXpHjyIaZyU) for the selected truck (fldoHLRiELBhiW4ih).

- Filter Condition: An order is "open" when the Liters pumped (fldM5SATqXD0lr0lm) is EMPTY.


- Show the following Fuel Expense information:

- Supplier order nr (fldeKjVSWAFIAOwyG)

- Truck Name/Number (fldBSmRC9qAtrDPmd)

- Truck Registration number (fld5bvbxWciT8XTOU)

- Supplier order doc (fldxS9e9oB0e9K7pA). This user should be able to open the document if needed on his device.


- Action: Allow the user to select an order for completion (F3.4).

- Document Handling (Aggressive Pre-fetch):


- The app must identify the Supplier order doc (fldxS9e9oB0e9K7pA) attachment.
- On initial sync, the app must download the actual binary files for all open orders to IndexedDB. Store the document as a blob to enable offline viewing.
- The Supplier order doc is only downloaded for viewing purposes, and the online version can always be viewed as the correct version of the document.
- UI Feedback: Display a progress bar ("Downloading documents...") to encourage the user to keep the app open during this process.


#### F3.4: Complete Order (Update Record)

The driver fills in the required data to complete the fuel order.

A. Auto-Populated Fields (Hidden from User)

The app must calculate/fill these values in the background payload:

1. Driver: The Record ID of the currently logged-in user.

2. Date and time: The current timestamp when the record is saved locally.


- Schema ID: fld3gV3rOkMh1JbSP (Do NOT rely on the system "Created Time").

3. Payment option: Default to "Account".

B. Visible Fields (User Input)

The driver must complete these fields:

1. Odometer (fldBvkDHSYZxqplMY): Numeric input. Validation: Trust the driver's input (no blocking if value is lower than cached).

2. Odometer photo (fldb7Ylixn8PqXgCy): Camera/File.

3. Liters pumped (fldM5SATqXD0lr0lm): Decimal input.

4. Pump photo (fldyG3GJWbzgPukGg): Camera/File.

5. Slip photo (fldUOTLe6dqv9ovHf): Camera/File.


C. Conditional Field: "Amount (Rand)"

The visibility of the Amount (Rand) (fld9QsrxSoLalReoZ) field depends on the value of “Has predefined rate (from Refueling location)” (fldnz0rNIlGX776os).

- API Logic (Array Handling):

- Airtable returns Lookup fields as Arrays (e.g., ["Yes"]).

- The code must implement a robust check: IF (Array.isArray(field) ? field[0] === 'Yes' : field === 'Yes').


- Pricing Fetch Strategy (API Expansion):

- Do not make a separate API call to fetch the price.

- When fetching the Fuel Order, the BFF must use the Airtable expand parameter on the Refueling location (fldGPPq4jEG4VriXa) field to retrieve the linked Current fuel price/L (pre neg) (fld3XcwjtOooAHkxO) in the same response.


- Logic:

- IF "Has predefined rate" is True:

- Action: HIDE the “Amount(Rand)” (fld9QsrxSoLalReoZ) field.

- Calculation: The App calculates Total = Liters * Price and submits this value in the background. The Price is derived from the expanded Refueling location record.


- ELSE (False/Empty):

- Action: SHOW the Amount field.

- Input: Driver must manually type the total Rand value from the slip.


#### F3.5: Fuel Order History

- Display read-only list of pending/recent orders.

- Flag items that have "Failed" after 5 retries.

- Only display fuel orders which the user last updated. Do not dispay orders where the last updated by is empty or not the current looged-in user.


### 5.4. F4: Image Handling (Content API)

- F4.1: Proxy Architecture: The PWA will upload images to the Nuxt BFF. The BFF will act as a secure proxy to relay the binary data to Airtable's Content API, protecting the API key and ensuring strict CORS handling.

- F4.2: Flow:


1. PWA (Compression): Compress the image client-side to ensure the file size is strictly under 5MB (Airtable hard limit).

2. PWA (Upload): Send the binary file (via FormData) to the Nuxt BFF.

3. Nuxt BFF: Receive the stream and immediately call the Airtable Content API endpoint:


- POST https://content.airtable.com/v0/{baseId}/{recordId}/{attachmentFieldId}/uploadAttachment

4. Airtable: Processes the binary stream and attaches it to the record.

- F4.3: Naming: Files named automatically: [TruckName]_[Timestamp]_[PhotoType].jpg. The timestamp position should include date and time (YYYYMMDDHHmm).

##

---

6. Deployment & Deliverables

### 6.1. Deployment Environment

- Containerization: The application must be delivered as a Docker Container.

- Runtime: Node.js (Nuxt running in server mode via Nitro).


### 6.2. Deliverables

1. Source Code: Complete Git repository.

2. Dockerfile: A production-ready Dockerfile to build the Nuxt application.

3. Documentation: README including setup instructions for the Docker environment.


##

---

7. Appendix

### 7.1. UI Technology Recommendations

- Framework: Nuxt 4 (Vue 3).

- Styling: Tailwind CSS.

- Offline Storage: Dexie.js (IndexedDB wrapper).

- Icons: Lucide Icons.

- State Management: Pinia + pinia-plugin-persistedstate.