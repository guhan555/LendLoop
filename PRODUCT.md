# LendLoop business rules

## Purpose and scope

LendLoop is a single neighborhood board where neighbors list tools and arrange loans. The public board exposes only available tool names and categories. Signed-in neighbors can browse listings, lend, borrow, and see display names. Contact information is private. Payments, delivery, chat, damage disputes, and neighborhood verification are outside the current scope.

## Roles

Users manage their own listings and requests. An owner approves or declines requests and marks their loans returned. Borrowers cancel their pending requests. Administrators can use the board, hide or restore listings, inspect all requests and associated loans, cancel pending requests with a reason, and mark or unmark a lender as Trusted Lender. Administrators do not approve or return another owner's loans. Authorization must be enforced in Convex functions using verified identities and server-controlled roles.

Trusted Lender is an admin-assigned profile badge, not a role or an automated reputation score. Only administrators can grant or revoke it, from the Users section in Admin. This section lists user profiles once each, independently of their listings; any user can lend and can be marked before creating a listing. The badge applies to all of that lender's listings and appears in the signed-in catalog and loan details. Existing users default to untrusted. The latest change records the acting admin and timestamp; repeated writes of the same value leave that metadata unchanged. Sign-in synchronization and repeated seeding preserve the badge. It grants no additional permissions, and public catalog responses remain limited to tool names and categories.

## Dates and requests

Requests have inclusive calendar start and end dates, interpreted in the board time zone (default `Asia/Kolkata`). Owners cannot borrow their own tools. Creating a request must reject dates overlapping any open loan. Approving a request independently and atomically checks the same availability, creates a loan, and declines overlapping pending requests. Pending requests do not reserve dates. An overdue, unreturned loan blocks new requests and approvals, including future dates. Existing approved bookings remain recorded and are flagged for resolution.

The borrow calendar greys out reserved dates, including both the start and end date, and prevents a selected range from crossing a reservation. Cancelled and returned loans release their dates. Availability updates reactively; the backend still rejects conflicts if another approval happens after the calendar was loaded. Calendar responses expose only reserved date ranges, never another borrower's identity.

## Handoff and return

An approved loan reserves dates. Either party can cancel until the first handoff confirmation. The owner confirms the item was handed over; the borrower separately confirms receipt. Either confirmation may come first. The person who made the first confirmation may withdraw it until the other party confirms. The first confirmation blocks cancellation; both confirmations make the loan in progress. Only the owner marks it returned. Dates alone do not establish that handoff occurred.

## Listing deactivation

An owner can stop lending immediately or finish current loans. Both choices block new requests and decline pending requests. Stopping immediately also cancels approved loans with no handoff confirmation; loans with a confirmation remain open. If that sole confirmation is withdrawn while the listing is inactive, the loan is cancelled. Finishing current loans leaves approved loans open and marks the listing retiring until the last open loan is returned or cancelled, then marks it inactive. An admin's hide decision is separate from owner deactivation.

## Automation

Request creation and status changes produce notifications for the relevant party. Notifications are mocks recorded in the application. After one handoff confirmation, the party who has not confirmed receives a reminder on the first daily run at least 24 hours later, then at most once per day while unresolved. A borrower receives an overdue reminder once per day only when both handoff confirmations exist, the inclusive end date has passed, and the loan remains unreturned.

Notifications distinguish the request's current status from delivery status. A declined request is shown as declined even when its notification is queued or delivery has failed; delivery state must not overwrite or obscure the business decision.

Business changes and notification events must commit together. Delivery failures must be visible and retryable without reversing business changes. Signed requests, minimal payloads, and idempotent write-backs protect the Convex and n8n integration. Secrets must not be committed or exported in workflow JSON.

The Notifications button shows a red dot when its feed has entries newer than the user's last read timestamp. Opening the tab marks the loaded feed as read, including new entries displayed while it remains open. Read state is shared across the user's sessions. This is a single timestamp, not a per-message read flag or unread counter. Changes to an existing entry's delivery status do not make it unread again.

## Operational limits

Each tool may have at most 50 pending requests and 50 open loans. New requests or approvals stop at those limits; pending requests can still be declined/cancelled and loans can still be closed. Existing data above a limit must be reduced through those individual actions before bulk deactivation or further booking. Availability must never be decided from a silently truncated reservation list.

Authenticated writes use persistent, transactional per-user token buckets, with tighter limits for new requests and listings. Token buckets allow an initial burst and then refill; they are not fixed or sliding time windows. Failed business transactions roll back quota consumption. Rate-limit errors explain when to retry. The authenticated automation integration has a separate global budget and returns HTTP 429 with Retry-After when exhausted.

Paginated reads enforce server-controlled page, row and byte limits. Automation request bodies are limited to 16 KiB while streaming, including bodies without Content-Length, with a five-second read deadline. Oversized bodies are cancelled and rejected before JSON parsing or HMAC calculation.

