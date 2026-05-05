import React, { useState, useEffect } from 'react'
import { useToast } from './ToastProvider'

const SEAT_COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K']

function generateSeatLayout(classType, rows, columnsPerRow) {
  const prefix = classType === 'BUSINESS' ? 'B' : 'E'
  const seats = []

  for (let row = 1; row <= Number(rows || 0); row += 1) {
    for (let col = 0; col < Number(columnsPerRow || 0) && col < SEAT_COLUMNS.length; col += 1) {
      seats.push({
        seatNumber: `${prefix}${row}${SEAT_COLUMNS[col]}`,
        seatStatus: 'AVAILABLE',
        row,
        column: SEAT_COLUMNS[col],
        seatType:
          col === 0 || col === columnsPerRow - 1
            ? 'WINDOW'
            : columnsPerRow > 2 && (col === 1 || col === columnsPerRow - 2)
              ? 'AISLE'
              : 'MIDDLE',
      })
    }
  }

  return seats
}

export default function SeatMap({ flight, selectedSeats, setSelectedSeats, onBack, onNext, isLoading = false }) {
  const { addToast } = useToast()
  const [seatLocks, setSeatLocks] = useState({})
  const [lockTimers, setLockTimers] = useState({})
  const [error, setError] = useState(null)

  const sortedSeatClasses = [...(flight?.seatClasses || [])].map((seatClass) => {
    const rows = Number(seatClass?.rows || 0)
    const columnsPerRow = Number(seatClass?.columnsPerRow || 0)
    const seats = Array.isArray(seatClass?.seats) && seatClass.seats.length > 0
      ? seatClass.seats
      : generateSeatLayout(seatClass?.classType, rows, columnsPerRow)

    return {
      ...seatClass,
      rows,
      columnsPerRow,
      totalSeats: Number(seatClass?.totalSeats || rows * columnsPerRow || seats.length),
      pricePerSeat: Number(seatClass?.pricePerSeat || 0),
      seats,
    }
  }).sort((a, b) => {
    const order = { BUSINESS: 0, ECONOMY: 1 }
    return (order[a.classType] ?? 2) - (order[b.classType] ?? 2)
  })

  const allSeats = sortedSeatClasses.flatMap((seatClass) => seatClass.seats || [])
  const bookedSeats = allSeats.filter((seat) => seat.seatStatus === 'OCCUPIED').length
  const availableSeats = allSeats.filter((seat) => seat.seatStatus !== 'OCCUPIED').length
  const totalSeats = allSeats.length

  useEffect(() => {
    // Update timers for locked seats
    const interval = setInterval(() => {
      setLockTimers(prev => {
        const updated = { ...prev }
        let hasExpired = false
        
        Object.keys(updated).forEach(seatNumber => {
          updated[seatNumber] -= 1
          if (updated[seatNumber] <= 0) {
            delete updated[seatNumber]
            delete seatLocks[seatNumber]
            hasExpired = true
          }
        })
        
        if (hasExpired) {
          setSeatLocks(prev => {
            const updated = { ...prev }
            Object.keys(updated).forEach(key => {
              if (!lockTimers[key] || lockTimers[key] <= 0) {
                delete updated[key]
              }
            })
            return updated
          })
        }
        
        return updated
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [seatLocks])

  const getSeatTypeClass = (seatType) => {
    switch (seatType) {
      case 'WINDOW': return 'window-seat'
      case 'AISLE': return 'aisle-seat'
      case 'MIDDLE': return 'middle-seat'
      default: return ''
    }
  }

  const getSeatClassPrefix = (classType) => {
    return classType === 'ECONOMY' ? 'E' : 'B'
  }

  const isSeatLocked = (seatNumber) => {
    return Boolean(seatLocks[seatNumber])
  }

  const isSeatSelected = (seatNumber) => {
    return selectedSeats.includes(seatNumber)
  }

  const handleSeatClick = (seat) => {
    setError(null)

    if (seat.seatStatus === 'OCCUPIED') {
      addToast('This seat is already booked', 'warning', 3000)
      return
    }

    if (isSeatLocked(seat.seatNumber) && !isSeatSelected(seat.seatNumber)) {
      addToast('This seat is temporarily held. Please try again in a moment.', 'info', 3000)
      return
    }

    if (isSeatSelected(seat.seatNumber)) {
      // Deselect the seat
      setSelectedSeats(selectedSeats.filter(s => s !== seat.seatNumber))
      const newTimers = { ...lockTimers }
      delete newTimers[seat.seatNumber]
      setLockTimers(newTimers)
      addToast(`Seat ${seat.seatNumber} deselected`, 'info', 2000)
    } else {
      // Select the seat
      if (selectedSeats.length >= 10) {
        setError('Maximum 10 seats can be selected')
        addToast('Maximum 10 seats can be selected', 'error', 3000)
        return
      }
      
      setSelectedSeats([...selectedSeats, seat.seatNumber])
      setLockTimers(prev => ({ ...prev, [seat.seatNumber]: 300 }))
      addToast(`Seat ${seat.seatNumber} selected`, 'success', 2000)
    }
  }

  const formatCountdown = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const renderSeat = (seat) => {
    const isSelected = isSeatSelected(seat.seatNumber)
    const isLocked = isSeatLocked(seat.seatNumber)
    const isOccupied = seat.seatStatus === 'OCCUPIED'
    const lockedTime = lockTimers[seat.seatNumber]

    let seatClassName = `seat-button ${getSeatTypeClass(seat.seatType)}`
    if (isOccupied) seatClassName += ' occupied'
    else if (isLocked && !isSelected) seatClassName += ' locked'
    else if (isSelected) seatClassName += ' selected'

    return (
      <button
        key={seat.seatNumber}
        className={seatClassName}
        onClick={() => handleSeatClick(seat)}
        disabled={isOccupied || (isLocked && !isSelected) || isLoading}
        title={`${seat.seatNumber} - ${seat.seatType}`}
        aria-label={`Seat ${seat.seatNumber}`}
      >
        <span className="seat-number">{seat.seatNumber}</span>
        {isLocked && lockedTime && (
          <span className="lock-timer">{formatCountdown(lockedTime)}</span>
        )}
        {isOccupied && <span className="occupied-icon">×</span>}
      </button>
    )
  }

  const renderSeatClass = (seatClass) => {
    if (!seatClass.seats || seatClass.seats.length === 0) return null

    const seatsByRow = {}
    seatClass.seats.forEach(seat => {
      if (!seatsByRow[seat.row]) seatsByRow[seat.row] = []
      seatsByRow[seat.row].push(seat)
    })

    // Sort seats in each row by column
    const columnOrder = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K']
    Object.keys(seatsByRow).forEach(row => {
      seatsByRow[row].sort((a, b) => {
        return columnOrder.indexOf(a.column) - columnOrder.indexOf(b.column)
      })
    })

    return (
      <div key={seatClass.classType} className={`seat-class-section ${seatClass.classType.toLowerCase()}`}>
        <div className="class-header">
          <h3>{seatClass.className}</h3>
          <div className="class-price-badge">₹{Number(seatClass.pricePerSeat || 0).toLocaleString('en-IN')}</div>
        </div>

        <div className="seat-grid-wrapper">
          {Object.keys(seatsByRow)
            .sort((a, b) => parseInt(a) - parseInt(b))
            .map(row => (
              <div key={row} className="seat-row">
                <span className="row-label">{row}</span>
                <div className="row-seats">
                  {seatsByRow[row].map(seat => renderSeat(seat))}
                </div>
              </div>
            ))}
        </div>
      </div>
    )
  }

  return (
    <div className="seat-map-container">
      <div className="seat-map-header">
        <h2>Select Your Seats</h2>
        <p className="seat-selection-hint">Choose up to 10 seats • 5-minute hold time</p>
      </div>

      <div className="seat-map-stats">
        <div className="seat-map-stat">
          <span>Total Seats</span>
          <strong>{totalSeats}</strong>
        </div>
        <div className="seat-map-stat">
          <span>Available</span>
          <strong>{availableSeats}</strong>
        </div>
        <div className="seat-map-stat">
          <span>Booked</span>
          <strong>{bookedSeats}</strong>
        </div>
        <div className="seat-map-stat">
          <span>Selected</span>
          <strong>{selectedSeats.length}</strong>
        </div>
      </div>

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="close-error">×</button>
        </div>
      )}

      <div className="legend-section">
        <h4>Legend</h4>
        <div className="legend-grid">
          <div className="legend-item">
            <button className="seat-button window-seat" disabled></button>
            <span>Available Window Seat</span>
          </div>
          <div className="legend-item">
            <button className="seat-button aisle-seat" disabled></button>
            <span>Available Aisle Seat</span>
          </div>
          <div className="legend-item">
            <button className="seat-button middle-seat" disabled></button>
            <span>Available Middle Seat</span>
          </div>
          <div className="legend-item">
            <button className="seat-button selected" disabled></button>
            <span>Your Selection</span>
          </div>
          <div className="legend-item">
            <button className="seat-button locked" disabled></button>
            <span>Temporarily Held</span>
          </div>
          <div className="legend-item">
            <button className="seat-button occupied" disabled></button>
            <span>Booked</span>
          </div>
        </div>
      </div>

      <div className="seat-map-content">
        {sortedSeatClasses.length > 0 ? (
          <div className="seat-classes-container">
            {sortedSeatClasses.map(renderSeatClass)}
          </div>
        ) : (
          <div className="no-seats-message">No seat information available</div>
        )}
      </div>

      <div className="seat-selection-summary">
        <div className="summary-info">
          <h3>Your Selection</h3>
          {selectedSeats.length > 0 ? (
            <div className="selected-seats-list">
              <p><strong>{selectedSeats.length} seat{selectedSeats.length !== 1 ? 's' : ''} selected:</strong></p>
              <div className="seats-tags">
                {selectedSeats.map(seat => (
                  <span key={seat} className="seat-tag">
                    {seat}
                    <span className="timer">{lockTimers[seat] ? formatCountdown(lockTimers[seat]) : ''}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="no-selection">Select seats to proceed</p>
          )}
        </div>
      </div>

      <div className="seat-map-actions">
        <button 
          onClick={onBack} 
          className="btn btn-secondary"
          disabled={isLoading}
        >
          ← Back to Flight Details
        </button>
        <button 
          onClick={() => onNext(selectedSeats)} 
          className="btn btn-primary" 
          disabled={selectedSeats.length === 0 || isLoading}
        >
          {isLoading ? 'Processing...' : 'Continue to Passenger Details'}
        </button>
      </div>
    </div>
  )
}