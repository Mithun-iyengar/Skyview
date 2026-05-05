import React, { useEffect, useState } from 'react'
import { bookingApi, getCurrentUserId } from '../utils/bookingApi'

export default function Reservations() {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [successBanner, setSuccessBanner] = useState('')
  const [userId, setUserId] = useState(null)

  useEffect(() => {
    const message = sessionStorage.getItem('skyline_booking_success')
    if (message) {
      setSuccessBanner(message)
      sessionStorage.removeItem('skyline_booking_success')
    }
  }, [])

  useEffect(() => {
    async function fetchBookings() {
      const currentUserId = getCurrentUserId()
      setUserId(currentUserId)
      if (!currentUserId) {
        setError('Please sign in to view your bookings.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)
      try {
        const data = await bookingApi.getUserBookings(currentUserId)
        const normalized = Array.isArray(data) ? data : []
        normalized.sort((a, b) => {
          const left = new Date(a?.createdAt || 0).getTime()
          const right = new Date(b?.createdAt || 0).getTime()
          return right - left
        })
        setBookings(normalized)
      } catch (err) {
        setError(err.message || 'Failed to load bookings')
      } finally {
        setLoading(false)
      }
    }

    fetchBookings()
  }, [])

  return (
    <section className="page reservations container">
      <h1>My Bookings</h1>

      {successBanner && (
        <div className="admin-alert-success" style={{ marginBottom: '12px' }}>
          {successBanner}
        </div>
      )}

      {loading && (
        <div className="loading-message">
          <div className="spinner" />
          <p>Loading your bookings...</p>
        </div>
      )}

      {error && (
        <div className="error-message">
          <h3>Unable to fetch bookings</h3>
          <p>{error}</p>
        </div>
      )}

      {!loading && !error && bookings.length === 0 && (
        <div className="empty-message">
          <p>{userId ? 'No bookings found for your account.' : 'Please sign in to view your bookings.'}</p>
        </div>
      )}

      <div className="bookings-list">
        {bookings.map((b) => (
          <div key={b.id} className="booking-card">
            <div className="booking-row">
              <strong>Booking #</strong> <span>{b.id}</span>
            </div>
            <div className="booking-row">
              <strong>When</strong> <span>{b.createdAt ? new Date(b.createdAt).toLocaleString() : '—'}</span>
            </div>
            <div className="booking-row">
              <strong>Status</strong> <span>{b.status || '—'}</span>
            </div>
            <div className="booking-row">
              <strong>Flight</strong>
              <span>
                {b.flightId ? (
                  <a href={`/flight/${b.flightId}`} target="_blank" rel="noreferrer">
                    View Flight #{b.flightId}
                  </a>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <div className="booking-row">
              <strong>Seats</strong>
              <span>{Array.isArray(b.seatNumbers) ? b.seatNumbers.join(', ') : '—'}</span>
            </div>
            <div className="booking-row">
              <strong>Amount</strong>
              <span>{b.totalAmount != null ? `₹${Number(b.totalAmount).toLocaleString('en-IN')}` : '—'}</span>
            </div>
            <div className="booking-row">
              <strong>Passenger</strong>
              <span>
                {b.passengerName ? (
                  <>
                    {b.passengerName} • {b.passengerEmail || 'no email'} • {b.passengerPhone || 'no phone'}
                  </>
                ) : (
                  '—'
                )}
              </span>
            </div>

            {Array.isArray(b.additionalPassengers) && b.additionalPassengers.length > 0 && (
              <div className="booking-row">
                <strong>Additional Passengers</strong>
                <div className="passenger-list">
                  {b.additionalPassengers.map((p, idx) => (
                    <div key={idx} className="passenger-item">
                      {p.fullName || p.name || 'Unnamed'} • Age: {p.age || '—'} • {p.mealPreference || '—'}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
