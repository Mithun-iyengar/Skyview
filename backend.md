# Backend Documentation

## Project Overview
Skyline Airways backend is a Spring Boot microservices system with a gateway, auth service, flight service, booking service, payment service, notification service, and Eureka registry. The codebase also includes a separate Flyway-based migration module that creates the shared schema and seeds the default admin account.

The services communicate primarily through REST and Feign clients, with the API Gateway fronting the user-facing routes.

## Microservices Architecture
Services present in the repository:
- `service-registry`
- `api-gateway`
- `auth-service`
- `flight-service`
- `booking-service`
- `payment-service`
- `notification-service`
- `db-migration` as a supporting migration utility

## Responsibilities by Service

### service-registry
Eureka server used for service discovery.

### api-gateway
Routes traffic to the backend services and applies JWT-aware request filtering for protected routes.

### auth-service
Handles user registration, user login, admin login, wallet operations, JWT creation/validation, and email notifications for auth events.

### flight-service
Owns flight management, flight listing, flight lookup, flight creation, flight deletion, seat generation, and seat occupancy updates.

### booking-service
Owns booking creation, passenger validation, duplicate detection, optional seat locking support, payment orchestration, and confirmation notification dispatch.

### payment-service
Processes payment requests, stores payment records, and returns payment status.

### notification-service
Sends and records notification emails for booking confirmation and payment outcomes.

### db-migration
Runs Flyway migrations against the shared database and seeds the default admin record.

## Gateway Routing
The gateway maps route prefixes to logical services:
- `/api/auth/**` and `/api/v1/auth/**` -> `auth-service`
- `/api/admin/auth/**` and `/api/v1/admin/auth/**` -> `auth-service`
- `/api/wallet/**` and `/api/v1/wallet/**` -> `auth-service`
- `/api/v1/flights/**` -> `flight-service`
- `/api/v1/bookings/**` -> `booking-service`
- `/api/v1/seats/**` -> `booking-service`
- `/api/v1/payments/**` -> `payment-service`
- `/api/v1/notifications/**` -> `notification-service`

The gateway is configured to permit the route paths and relies on a JWT filter for protected downstream routes.

## Security and JWT
JWT support is implemented in `auth-service` and enforced through the gateway and service security configs.

Auth-service security details:
- Stateless session policy
- CORS enabled
- HTTP basic and form login disabled
- `/api/auth/**`, `/api/v1/auth/**`, and admin auth endpoints are public
- flight read endpoints are public
- wallet endpoints require authentication
- JWT filter extracts `userId` from the token and stores it in the request for downstream use

Gateway security details:
- Gateway security is permissive at the HTTP layer
- JWT validation is handled in the route filter

JWT claims include user or admin identity data such as id, name, email, phone, active flag, and account type.

## API Endpoint Documentation
Below is the practical `/api/v1/*` surface exposed through the gateway.

### Auth Service
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/email/test-login`
- `POST /api/v1/admin/auth/login`
- `GET /api/v1/wallet`
- `POST /api/v1/wallet/add`
- `POST /api/v1/wallet/deduct`

### Flight Service
- `GET /api/v1/flights`
- `GET /api/v1/flights/{id}`
- `POST /api/v1/flights`
- `DELETE /api/v1/flights/{id}`
- `POST /api/v1/flights/{id}/seats/occupy`

### Booking Service
- `POST /api/v1/bookings`
- `GET /api/v1/bookings/{bookingId}`
- `GET /api/v1/bookings/user/{userId}`
- `POST /api/v1/seats/lock`
- `POST /api/v1/seats/release`

### Payment Service
- `POST /api/v1/payments/process`
- `GET /api/v1/payments/booking/{bookingId}`

### Notification Service
- `POST /api/v1/notifications/booking-confirmation`
- `POST /api/v1/notifications/payment-success`
- `POST /api/v1/notifications/payment-failed`

## Request and Response Formats

### Auth registration request
```json
{
  "fullName": "Asha Kumar",
  "email": "asha@example.com",
  "phone": "9876543210",
  "password": "secret123"
}
```

### Auth login request
```json
{
  "identifier": "asha@example.com",
  "password": "secret123"
}
```

### Auth response
```json
{
  "token": "jwt-token",
  "name": "Asha Kumar"
}
```

### Wallet request
```json
{
  "amount": 1500.0
}
```

### Flight create request
The flight endpoint accepts a flight object with route, timing, pricing, services, and seat class configuration.

### Booking create request
```json
{
  "flightId": 12,
  "userId": 7,
  "seatNumbers": ["B1A", "E3C"],
  "passengerName": "Asha Kumar",
  "passengerEmail": "asha@example.com",
  "passengerPhone": "9876543210",
  "passengerAge": 29,
  "aadhaarNumber": "123456789012",
  "passportNumber": "P1234567",
  "mealPreference": "vegetarian",
  "wheelchairAssistance": false,
  "additionalPassengers": [],
  "totalAmount": 12500,
  "paymentMethod": "WALLET"
}
```

### Booking response
The booking service returns a `BookingResponseDto` containing:
- booking id
- flight id
- user id
- seat numbers
- primary passenger fields
- additional passengers
- total amount
- status
- createdAt timestamp

### Payment request
```json
{
  "bookingId": 12,
  "amount": 12500
}
```

### Payment response
```json
{
  "id": 1,
  "bookingId": 12,
  "amount": 12500,
  "status": "SUCCESS",
  "createdAt": "2026-05-05T10:00:00Z"
}
```

## Database Schema and Relationships
The repository uses MySQL with JPA auto-update in the service modules and Flyway in the migration module.

Core tables created by the migration layer include:
- `users`
- `admins`
- `flights`
- `flight_seat_classes`
- `flight_seat_classes_seats`
- `bookings`
- `booking_seat_numbers`
- `seat_locks`
- `payments`
- `notifications`

Entity relationships in the live service code:
- `User` to `Wallet`: one-to-one
- `Flight` to `SeatClass`: one-to-many
- `SeatClass` to `Seat`: element collection
- `Booking` to `BookingPassenger`: one-to-many
- `Booking` to `seatNumbers`: element collection
- `Booking` to `flightId` and `userId`: stored as scalar foreign-key identifiers
- `Payment` to `bookingId`: scalar reference
- `Notification` stores email delivery records

## Business Logic

### auth-service
- Registration requires at least one identifier: full name, email, or phone
- Duplicate identifiers are rejected
- Passwords are BCrypt-hashed
- Login validates credentials and returns a JWT
- Default admin is seeded at startup if absent

### wallet flow
- Wallets are created on demand
- Balance cannot go below zero
- Add/deduct requests require amounts greater than zero

### flight-service
- Flight creation validates departure and arrival timing
- Base fare, taxes, and business multiplier are normalized
- Economy and business prices are derived from the fare inputs
- Seat classes and seats are generated automatically from rows and columns
- Occupied seats are marked directly on the stored flight model

### booking-service
- Passenger details are validated before booking creation
- Additional passengers are validated individually
- Duplicate email, phone, Aadhaar, or passport values across passengers are rejected
- If `walletPayment` is true, booking is confirmed without calling payment-service
- Otherwise the booking service calls payment-service, then marks seats occupied and confirms the booking on success
- Failed payments set booking status to `PAYMENT_FAILED` and trigger a failure notification

### payment-service
- Payment processing is simulated with an 80 percent success rate
- Successful payments are persisted with `SUCCESS`
- Failed payments throw a payment-specific exception

### notification-service
- Sends HTML/plain mail notifications and stores a record for each attempt
- Tracks success or failure state per notification

## Inter-Service Communication
Communication patterns used in the repository:
- REST via Spring Cloud OpenFeign between booking-service and payment/flight/notification services
- REST from frontend to gateway and gateway to downstream services
- JWT propagation through Authorization headers and gateway filter enrichment

Feign clients in booking-service:
- `FlightServiceClient`
- `PaymentServiceClient`
- `NotificationServiceClient`

## Error Handling and Logging
Each service has centralized exception handling.

- `auth-service` returns structured error payloads with timestamp, status, error, message, and path
- `booking-service` returns structured map responses for invalid passengers, duplicates, payment failure, seat lock expiry, and not found cases
- `flight-service` returns map-based error responses for bad requests and unexpected failures
- `payment-service` and `notification-service` return compact error objects with a code and message

Logging is enabled across services with DEBUG or INFO-level application logging. Key service actions log booking creation, payment handling, seat updates, notification dispatch, and gateway routing.

## Transaction Flow: Booking to Confirmation
End-to-end backend flow for a standard booking:
1. Frontend sends a booking request to the gateway.
2. Gateway routes the request to `booking-service`.
3. `booking-service` validates passenger data and creates a booking record.
4. If wallet payment is not used, `booking-service` calls `payment-service` through Feign.
5. `payment-service` processes the payment and returns success or failure.
6. On success, `booking-service` calls `flight-service` to mark seats occupied.
7. `booking-service` updates booking status to `CONFIRMED`.
8. `booking-service` calls `notification-service` to send the booking confirmation email.
9. The frontend then shows the confirmation page and reservation list.

Wallet-based booking short-circuits payment-service:
1. Frontend reads the wallet balance from `auth-service`.
2. Frontend deducts the amount from the wallet.
3. Frontend persists a local booking summary for UI continuity.

That wallet path is currently the dominant browser flow, while the backend booking-service also supports the full orchestrated booking path.

## Admin Logic
Admin capabilities present in the codebase:
- admin authentication through `AdminAuthController`
- admin token generation through `AdminAuthService`
- flight management through `flight-service` create and delete endpoints

Not currently present as dedicated backend admin modules:
- user management endpoints
- booking management endpoints for admin dashboards

The admin flow is therefore focused on flight administration and authentication, not a full back-office CRUD suite.

## Notes on Schema Ownership
The migration module defines the baseline schema across the shared MySQL database. Individual services also use JPA `ddl-auto: update`, so the live schema may evolve beyond the initial migration scripts. The docs above reflect the concrete entity classes and the Flyway baseline together.
