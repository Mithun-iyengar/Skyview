# Frontend Documentation

## Project Overview
Skyline Airways is a React + Vite frontend for flight search, booking, wallet-based payment, booking history, authentication, and an admin flight-management entry point. The UI is organized as a single-page application with route-based pages and shared layout components.

The frontend is designed to work with the microservices backend through the API gateway. For flights, it also maintains a local cache so the UI can still render when the backend is temporarily unavailable.

## Tech Stack
- React 18
- Vite
- React Router DOM
- Axios is installed, but the active API layer uses native `fetch`
- Bootstrap 5 and Bootstrap Icons
- Vitest, Testing Library, and JSDOM for tests

## Folder Structure
- `src/App.jsx`: route table and app shell
- `src/main.jsx`: application bootstrap and global styles
- `src/pages/`: route-level screens
- `src/pages/admin/`: admin login and flight creation screens
- `src/components/`: shared UI pieces
- `src/components/admin/`: admin-specific form controls
- `src/components/flights/`: flight listing cards and destination tiles
- `src/utils/apiService.js`: gateway-aware API wrapper
- `src/utils/bookingApi.js`: booking helper with local fallback cache
- `src/utils/flightData.js`: flight fetch, normalize, cache, and create/delete helpers

## Component Hierarchy
The root application renders a shared shell:
- `App`
  - `ToastProvider`
  - `Header`
  - `main`
    - route pages such as `Home`, `SearchFlights`, `FlightDetails`, `Booking`, `Confirmation`, `Reservations`, `Login`, `Register`, `AdminLogin`, `AddFlight`
  - `Footer`

Key reusable components include `HeroSection`, `SearchFilters`, `FlightCard`, `SeatMap`, `PassengerForm`, `FormInput`, `DestinationCard`, `Toast`, `WalletCard`, and admin configuration widgets.

## State Management Approach
This frontend uses local React state rather than Redux or a global client cache.

- Page state is handled with `useState`, `useEffect`, `useMemo`, and `useRef`
- Authentication state is stored in `localStorage` and `sessionStorage`
- Toast notifications are shared through React context
- Flight data is cached in `localStorage` so the UI can merge remote flights with locally created flights
- Booking history also falls back to local storage when the backend is unavailable
- Cross-component refresh events use browser events such as `authChange`, `walletUpdated`, and `flightsUpdated`

## API Integration
`src/utils/apiService.js` is the main gateway-aware request layer.

It provides:
- `flightApi` for flight list/read/create/delete calls
- `bookingApi` for booking retrieval and creation
- `walletApi` for wallet balance and top-up/deduct actions
- `seatApi` as a disabled stub in the current flow

Behavior worth noting:
- Adds `Authorization: Bearer <token>` when a user token exists
- Uses a timeout wrapper around fetch
- Clears auth state automatically on 401 responses
- Treats `/api` as the default gateway base in development

In practice, the app uses three API layers:
- `apiService.js` for gateway-backed booking, wallet, and flight calls
- `bookingApi.js` for booking helpers and local fallback persistence
- `flightData.js` for flight fetch/normalize/cache logic and admin flight sync

## Authentication Flow
User authentication is JWT-based.

Login flow:
1. User submits identifier and password on `/login`.
2. The frontend posts to `/api/auth/login` and falls back to the auth-service direct URL if needed.
3. On success, the token, display name, and user id are stored in both local and session storage.
4. A custom `authChange` event refreshes the header and wallet state.

Registration flow:
1. User submits full name, email, phone, and password on `/register`.
2. The frontend posts to `/api/auth/register` with a direct-service fallback.
3. On success, the app routes back to login.

Admin authentication:
- Admin login uses a separate session key, `skyline_admin_auth`
- Protected admin routes check `sessionStorage` before rendering

## Booking and Payment Flow
The active booking flow is on `FlightDetails` and is wallet-driven.

Step by step:
1. User opens a flight from the search results or home page.
2. `FlightDetails` loads the selected flight, seat classes, and seat availability.
3. The user selects seats and the `PassengerForm` collects primary and additional passenger data.
4. The form validates passenger names, age, email, phone, Aadhaar, and duplicates across all passengers.
5. The app checks that the user is signed in.
6. The app reads the wallet balance through `walletApi.getBalance()`.
7. If the balance is enough, the user confirms payment and the wallet is debited with `walletApi.deductMoney()`.
8. The booking is stored locally with `addLocalBooking()` so reservations can still show history immediately.
9. The confirmation UI is shown through navigation state and the confirmation page renders the booking summary.

Important implementation detail:
- The current frontend does not submit the full booking object from `FlightDetails` to the booking service in the main UI path. Instead, it performs wallet deduction and persists a local booking copy for reservations display. The backend booking service exists and is documented separately below.

## Booking Screen Behavior
`FlightDetails` manages the main booking state with several steps:
- `details`
- `seats`
- `passenger`

It also maintains:
- selected seats
- pending passenger details
- wallet balance
- booking confirmation state
- modal state for payment approval

`PassengerForm` is responsible for validating passenger entries before the app advances to payment approval.

## Reservations Flow
`Reservations` reads the current user id from storage or JWT, then loads bookings through `bookingApi.getUserBookings()`.

If the backend call fails, the page uses the locally cached bookings stored by `addLocalBooking()`.

## Admin Panel Logic
Admin support currently includes:
- admin login
- flight creation and deletion through the admin add-flight screen
- syncing created flights into local cache for immediate UI display

What is not present in the current frontend:
- dedicated admin booking management screen
- dedicated user management screen

So the admin panel is flight-management focused, not a full operations console.

## Error Handling Strategy
Error handling is split across page-level UI state and toast notifications.

- Login and register pages show inline errors plus temporary toast messages
- Flight loading failures show error states and toast feedback
- Wallet problems and insufficient funds are surfaced to the user immediately
- The API wrapper clears auth state on unauthorized responses
- Booking and passenger validation errors are handled before any payment action is attempted

## UI/UX Flow
The UI is a premium travel flow with a shared header/footer shell and route-driven pages.

Primary journey:
1. Home page shows featured flights and destinations.
2. Search page filters flights by route, date, time, and price.
3. Flight details page shows seat selection and passenger capture.
4. Payment approval uses the wallet balance and confirms the booking.
5. Confirmation page summarizes the reservation.
6. Reservations page lists the user’s bookings.

The app also uses toast overlays, loading skeletons, and cached fallback data to keep the experience responsive.
