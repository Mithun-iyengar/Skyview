package com.skylineairways.flight.controller;

import com.skylineairways.flight.model.Flight;
import com.skylineairways.flight.service.FlightService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/flights")
@RequiredArgsConstructor
@Slf4j
public class FlightController {

    private final FlightService flightService;

    @GetMapping
    public ResponseEntity<List<Flight>> getFlights() {
        log.info("Request to get all flights");
        return ResponseEntity.ok(flightService.listFlights());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Flight> getFlight(@PathVariable Long id) {
        log.info("Request to get flight: {}", id);
        return ResponseEntity.ok(flightService.getFlightById(id));
    }

    @PostMapping
    public ResponseEntity<Flight> createFlight(@RequestBody Flight flight) {
        try {
            log.info("Request to create flight: {}", flight.getFlightNumber());
            log.debug("Flight details - sourceAirport: {}, destinationAirport: {}, departureTime: {}",
                    flight.getSourceAirport(), flight.getDestinationAirport(), flight.getDepartureTime());
            log.debug("Seat classes count: {}", flight.getSeatClasses() != null ? flight.getSeatClasses().size() : 0);
            return ResponseEntity.status(HttpStatus.CREATED).body(flightService.createFlight(flight));
        } catch (Exception e) {
            log.error("Error creating flight: {}", e.getMessage(), e);
            throw e;
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteFlight(@PathVariable Long id) {
        log.info("Request to delete flight: {}", id);
        flightService.deleteFlight(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/seats/occupy")
    public ResponseEntity<Flight> occupySeats(@PathVariable Long id, @RequestBody Map<String, Object> request) {
        @SuppressWarnings("unchecked")
        List<String> seatNumbers = (List<String>) request.get("seatNumbers");
        log.info("Request to mark seats occupied on flight {}: {}", id, seatNumbers);
        return ResponseEntity.ok(flightService.markSeatsOccupied(id, seatNumbers));
    }
}