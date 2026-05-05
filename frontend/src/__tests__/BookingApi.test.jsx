import { describe, it, expect, beforeEach, vi } from 'vitest'
import { bookingApi, getCurrentUserId } from '../utils/bookingApi'

function createStorageMock() {
  const store = {}
  return {
    getItem: vi.fn((key) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null)),
    setItem: vi.fn((key, value) => {
      store[key] = String(value)
    }),
    removeItem: vi.fn((key) => {
      delete store[key]
    }),
    clear: vi.fn(() => {
      Object.keys(store).forEach((key) => delete store[key])
    }),
  }
}

describe('bookingApi', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubGlobal('localStorage', createStorageMock())
    vi.stubGlobal('sessionStorage', createStorageMock())
  })

  it('reads the current user id from a stored JWT in sessionStorage', () => {
    const payload = { userId: 42 }
    const token = `header.${btoa(JSON.stringify(payload))}.signature`
    sessionStorage.setItem('skyline_user_token', token)

    expect(getCurrentUserId()).toBe(42)
  })

  it('calls the correct bookings endpoint with Authorization header', async () => {
    const response = { ok: true, json: async () => [] }
    const tokenPayload = { userId: 99 }
    const token = `header.${btoa(JSON.stringify(tokenPayload))}.signature`
    localStorage.setItem('skyline_user_token', token)

    global.fetch = vi.fn().mockResolvedValue(response)

    await bookingApi.getUserBookings(99)

    expect(global.fetch).toHaveBeenCalledWith('/api/v1/bookings/user/99', {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })
  })

  it('rejects duplicate passenger details before sending a booking request', async () => {
    const bookingData = {
      flightId: 45,
      userId: 99,
      passengerEmail: 'john@example.com',
      passengerPhone: '9999999999',
      aadhaarNumber: '123456789012',
      additionalPassengers: [
        {
          fullName: 'Jane Doe',
          email: 'john@example.com',
          phone: '8888888888',
          aadhaarNumber: '123456789013'
        }
      ]
    }

    global.fetch = vi.fn()

    await expect(bookingApi.createBooking(bookingData)).rejects.toThrow('Duplicate passenger details found in booking')
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
