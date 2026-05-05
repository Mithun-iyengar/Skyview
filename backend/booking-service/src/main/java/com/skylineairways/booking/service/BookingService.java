package com.skylineairways.booking.service;

import com.skylineairways.booking.client.FlightServiceClient;
import com.skylineairways.booking.client.NotificationServiceClient;
import com.skylineairways.booking.client.PaymentServiceClient;
import com.skylineairways.booking.dto.PaymentResponse;
import com.skylineairways.booking.exception.DuplicatePassengerException;
import com.skylineairways.booking.exception.InvalidPassengerDetailsException;
import com.skylineairways.booking.exception.PaymentFailedException;
import com.skylineairways.booking.model.Booking;
import com.skylineairways.booking.model.BookingPassenger;
import com.skylineairways.booking.repository.BookingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class BookingService {

    private final BookingRepository bookingRepository;
    private final SeatLockService seatLockService;
    private final FlightServiceClient flightServiceClient;
    private final PaymentServiceClient paymentServiceClient;
    private final NotificationServiceClient notificationServiceClient;

    @Transactional
    public Booking createBooking(Long flightId, Long userId, List<String> seatNumbers,
                                String passengerName, String passengerEmail, String passengerPhone,
                                Integer passengerAge, String aadhaarNumber, String passportNumber,
                                String mealPreference, Boolean wheelchairAssistance, BigDecimal totalAmount,
                                List<BookingPassenger> additionalPassengers,
                                boolean walletPayment) {

        log.info("Creating booking for user {} on flight {}", userId, flightId);

        validatePassengerDetails(passengerName, passengerEmail, passengerPhone, passengerAge, aadhaarNumber, passportNumber);
        validateAdditionalPassengers(additionalPassengers);
        validateDuplicatePassengerIdentifiers(passengerEmail, passengerPhone, aadhaarNumber, passportNumber, additionalPassengers);

        Booking booking = new Booking();
        booking.setFlightId(flightId);
        booking.setUserId(userId);
        booking.setSeatNumbers(seatNumbers);
        booking.setPassengerName(passengerName);
        booking.setPassengerEmail(passengerEmail);
        booking.setPassengerPhone(passengerPhone);
        booking.setPassengerAge(passengerAge);
        booking.setAadhaarNumber(aadhaarNumber);
        booking.setMealPreference(mealPreference);
        booking.setWheelchairAssistance(wheelchairAssistance);
        booking.setTotalAmount(totalAmount);
        booking.setStatus(walletPayment ? "CONFIRMED" : "PENDING_PAYMENT");
        booking.setCreatedAt(Instant.now());

        List<BookingPassenger> passengers = buildBookingPassengers(passengerName, passengerEmail, passengerPhone,
                passengerAge, aadhaarNumber, passportNumber, mealPreference, additionalPassengers);
        booking.setPassengers(passengers);
        linkPassengersToBooking(booking);

        Booking savedBooking = bookingRepository.save(booking);

        if (walletPayment) {
            flightServiceClient.markSeatsOccupied(flightId, Map.of("seatNumbers", seatNumbers));
            savedBooking.setStatus("CONFIRMED");
            bookingRepository.save(savedBooking);
            String bookingDetails = buildBookingDetails(savedBooking);
            notificationServiceClient.sendBookingConfirmation(passengerEmail, bookingDetails);
            log.info("Booking created through wallet payment: {}", savedBooking.getId());
            return savedBooking;
        }

        try {
            Map<String, Object> paymentRequest = Map.of(
                    "bookingId", savedBooking.getId(),
                    "amount", totalAmount
            );
            PaymentResponse paymentResponse = paymentServiceClient.processPayment(paymentRequest);

            if ("SUCCESS".equals(paymentResponse.getStatus())) {
                flightServiceClient.markSeatsOccupied(flightId, Map.of("seatNumbers", seatNumbers));
                savedBooking.setStatus("CONFIRMED");
                bookingRepository.save(savedBooking);
                String bookingDetails = buildBookingDetails(savedBooking);
                notificationServiceClient.sendBookingConfirmation(passengerEmail, bookingDetails);
                log.info("Booking created and payment processed successfully: {}", savedBooking.getId());
            } else {
                savedBooking.setStatus("PAYMENT_FAILED");
                bookingRepository.save(savedBooking);
                String paymentDetails = "Booking ID: " + savedBooking.getId() + ", Amount: " + totalAmount;
                notificationServiceClient.sendPaymentFailed(passengerEmail, paymentDetails);
                throw new PaymentFailedException("Payment processing failed");
            }

        } catch (Exception e) {
            savedBooking.setStatus("PAYMENT_FAILED");
            bookingRepository.save(savedBooking);
            String paymentDetails = "Booking ID: " + savedBooking.getId() + ", Amount: " + totalAmount;
            try {
                notificationServiceClient.sendPaymentFailed(passengerEmail, paymentDetails);
            } catch (Exception notificationException) {
                log.error("Failed to send payment failed notification", notificationException);
            }
            log.error("Payment processing failed for booking {}", savedBooking.getId(), e);
            throw new PaymentFailedException("Payment processing failed: " + e.getMessage());
        }

        return savedBooking;
    }

    private List<BookingPassenger> buildBookingPassengers(String passengerName, String passengerEmail,
                                                          String passengerPhone, Integer passengerAge,
                                                          String aadhaarNumber, String passportNumber,
                                                          String mealPreference,
                                                          List<BookingPassenger> additionalPassengers) {
        List<BookingPassenger> passengers = new ArrayList<>();

        BookingPassenger primaryPassenger = new BookingPassenger();
        primaryPassenger.setFullName(passengerName);
        primaryPassenger.setEmail(passengerEmail);
        primaryPassenger.setPhone(passengerPhone);
        primaryPassenger.setAge(passengerAge);
        primaryPassenger.setAadhaarNumber(aadhaarNumber);
        primaryPassenger.setPassportNumber(passportNumber);
        primaryPassenger.setMealPreference(mealPreference);
        primaryPassenger.setPrimaryPassenger(true);
        passengers.add(primaryPassenger);

        if (additionalPassengers != null) {
            for (BookingPassenger additionalPassenger : additionalPassengers) {
                additionalPassenger.setPrimaryPassenger(false);
                passengers.add(additionalPassenger);
            }
        }

        return passengers;
    }

    private void linkPassengersToBooking(Booking booking) {
        if (booking.getPassengers() == null) {
            return;
        }
        booking.getPassengers().forEach(passenger -> passenger.setBooking(booking));
    }

    private void validatePassengerDetails(String name, String email, String phone, Integer age, String aadhaar, String passportNumber) {
        if (name == null || name.trim().isEmpty()) {
            throw new InvalidPassengerDetailsException("Passenger name is required");
        }
        if (email == null || !email.matches("^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$")) {
            throw new InvalidPassengerDetailsException("Valid email is required");
        }
        if (phone == null || !phone.matches("^\\d{10}$")) {
            throw new InvalidPassengerDetailsException("Valid 10-digit phone number is required");
        }
        if (age == null || age < 1 || age > 120) {
            throw new InvalidPassengerDetailsException("Valid age is required");
        }
        if (aadhaar == null || !aadhaar.matches("^\\d{12}$")) {
            throw new InvalidPassengerDetailsException("Valid 12-digit Aadhaar number is required");
        }
        validateOptionalPassportNumber(passportNumber, "Primary passenger passport number must be 6 to 20 alphanumeric characters");
    }

    private void validateAdditionalPassengers(List<BookingPassenger> additionalPassengers) {
        if (additionalPassengers == null) {
            return;
        }

        for (BookingPassenger passenger : additionalPassengers) {
            if (passenger == null) {
                throw new InvalidPassengerDetailsException("Additional passenger details are invalid");
            }

            if (passenger.getFullName() == null || passenger.getFullName().trim().isEmpty()) {
                throw new InvalidPassengerDetailsException("Additional passenger name is required");
            }

            Integer age = passenger.getAge();
            if (age == null || age < 1 || age > 120) {
                throw new InvalidPassengerDetailsException("Valid additional passenger age is required");
            }

            if (passenger.getMealPreference() == null || passenger.getMealPreference().trim().isEmpty()) {
                throw new InvalidPassengerDetailsException("Additional passenger meal preference is required");
            }

            if (passenger.getEmail() != null && !passenger.getEmail().trim().isEmpty()) {
                String email = passenger.getEmail().trim();
                if (!email.matches("^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$")) {
                    throw new InvalidPassengerDetailsException("Additional passenger email must be valid");
                }
            }
            if (passenger.getPhone() != null && !passenger.getPhone().trim().isEmpty()) {
                String phone = passenger.getPhone().trim();
                if (!phone.matches("^\\d{10}$")) {
                    throw new InvalidPassengerDetailsException("Additional passenger phone must be 10 digits");
                }
            }
            if (passenger.getAadhaarNumber() != null && !passenger.getAadhaarNumber().trim().isEmpty()) {
                String aadhaar = passenger.getAadhaarNumber().trim();
                if (!aadhaar.matches("^\\d{12}$")) {
                    throw new InvalidPassengerDetailsException("Additional passenger Aadhaar must be 12 digits");
                }
            }

            validateOptionalPassportNumber(passenger.getPassportNumber(), "Additional passenger passport number must be 6 to 20 alphanumeric characters");
        }
    }

    private void validateDuplicatePassengerIdentifiers(String passengerEmail, String passengerPhone,
                                                       String aadhaarNumber, String passportNumber,
                                                       List<BookingPassenger> additionalPassengers) {
        Set<String> uniqueKeys = new HashSet<>();

        addUniqueKey(uniqueKeys, "EMAIL", passengerEmail);
        addUniqueKey(uniqueKeys, "PHONE", passengerPhone);
        addUniqueKey(uniqueKeys, "AADHAAR", aadhaarNumber);
        addUniqueKey(uniqueKeys, "PASSPORT", passportNumber);

        if (additionalPassengers == null) {
            return;
        }

        for (BookingPassenger passenger : additionalPassengers) {
            addUniqueKey(uniqueKeys, "EMAIL", passenger.getEmail());
            addUniqueKey(uniqueKeys, "PHONE", passenger.getPhone());
            addUniqueKey(uniqueKeys, "AADHAAR", passenger.getAadhaarNumber());
            addUniqueKey(uniqueKeys, "PASSPORT", passenger.getPassportNumber());
        }
    }

    private void addUniqueKey(Set<String> uniqueKeys, String type, String value) {
        String normalizedValue = normalizeIdentifier(value);
        if (normalizedValue.isEmpty()) {
            return;
        }
        String normalized = type + ":" + normalizedValue;
        if (!uniqueKeys.add(normalized)) {
            throw new DuplicatePassengerException("Duplicate passenger details found in booking");
        }
    }

    private void validateOptionalPassportNumber(String passportNumber, String errorMessage) {
        if (passportNumber == null || passportNumber.trim().isEmpty()) {
            return;
        }

        if (!passportNumber.trim().matches("^[A-Za-z0-9]{6,20}$")) {
            throw new InvalidPassengerDetailsException(errorMessage);
        }
    }

    private String normalizeIdentifier(String value) {
        return value == null ? "" : value.trim().toLowerCase();
    }

    @Transactional(readOnly = true)
    public List<Booking> getUserBookings(Long userId) {
        log.debug("Getting bookings for user {}", userId);
        return bookingRepository.findByUserId(userId);
    }

    @Transactional(readOnly = true)
    public Booking getBookingById(Long bookingId) {
        Objects.requireNonNull(bookingId, "bookingId must not be null");
        log.debug("Getting booking by id {}", bookingId);
        return bookingRepository.findById(bookingId)
                .orElseThrow(() -> new InvalidPassengerDetailsException("Booking not found"));
    }

    private String buildBookingDetails(Booking booking) {
        return String.format(
            "Booking ID: %d\n" +
            "Flight ID: %d\n" +
            "Passenger: %s\n" +
            "Email: %s\n" +
            "Seats: %s\n" +
            "Total Amount: %.2f\n" +
            "Status: %s",
            booking.getId(),
            booking.getFlightId(),
            booking.getPassengerName(),
            booking.getPassengerEmail(),
            String.join(", ", booking.getSeatNumbers()),
            booking.getTotalAmount(),
            booking.getStatus()
        );
    }
}