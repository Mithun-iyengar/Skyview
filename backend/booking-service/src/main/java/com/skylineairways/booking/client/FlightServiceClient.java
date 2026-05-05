package com.skylineairways.booking.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.Map;

@FeignClient(name = "flight-service")
public interface FlightServiceClient {

    @PostMapping("/flights/{flightId}/seats/occupy")
    void markSeatsOccupied(@PathVariable("flightId") Long flightId, @RequestBody Map<String, Object> request);
}
