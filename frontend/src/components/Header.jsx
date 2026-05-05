import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { walletApi } from '../utils/apiService'

export default function Header() {
  const [token, setToken] = useState(localStorage.getItem('skyline_user_token') || sessionStorage.getItem('skyline_user_token'))
  const [userName, setUserName] = useState(localStorage.getItem('skyline_user_name') || sessionStorage.getItem('skyline_user_name'))
  const [walletBalance, setWalletBalance] = useState(null)
  const [walletLoading, setWalletLoading] = useState(false)
  const [walletError, setWalletError] = useState(null)
  const [walletMenuOpen, setWalletMenuOpen] = useState(false)
  const [walletPinned, setWalletPinned] = useState(false)
  const [walletAddOpen, setWalletAddOpen] = useState(false)
  const [walletAmount, setWalletAmount] = useState('')
  const [walletAdding, setWalletAdding] = useState(false)
  const navigate = useNavigate()

  const loadWalletBalance = async () => {
    if (!(localStorage.getItem('skyline_user_token') || sessionStorage.getItem('skyline_user_token'))) {
      setWalletBalance(null)
      return
    }

    try {
      setWalletLoading(true)
      setWalletError(null)
      const data = await walletApi.getBalance()
      const balanceValue = Number(data?.balance ?? 0)
      setWalletBalance(Number.isFinite(balanceValue) ? balanceValue : 0)
    } catch (error) {
      setWalletError('Wallet unavailable')
      setWalletBalance(null)
    } finally {
      setWalletLoading(false)
    }
  }

  useEffect(() => {
    const handleAuthChange = () => {
      setToken(localStorage.getItem('skyline_user_token') || sessionStorage.getItem('skyline_user_token'))
      setUserName(localStorage.getItem('skyline_user_name') || sessionStorage.getItem('skyline_user_name'))
      loadWalletBalance()
    }

    const handleWalletUpdate = () => {
      loadWalletBalance()
    }

    window.addEventListener('authChange', handleAuthChange)
    window.addEventListener('storage', handleAuthChange) // for cross-tab
    window.addEventListener('walletUpdated', handleWalletUpdate)

    loadWalletBalance()
    return () => {
      window.removeEventListener('authChange', handleAuthChange)
      window.removeEventListener('storage', handleAuthChange)
      window.removeEventListener('walletUpdated', handleWalletUpdate)
    }
  }, [])

  const handleLogout = () => {
    localStorage.removeItem('skyline_user_token')
    localStorage.removeItem('skyline_user_name')
    localStorage.removeItem('skyline_user_id')
    sessionStorage.removeItem('skyline_user_token')
    sessionStorage.removeItem('skyline_user_name')
    sessionStorage.removeItem('skyline_user_id')
    setToken(null)
    setUserName(null)
    setWalletMenuOpen(false)
    setWalletAddOpen(false)
    setWalletAmount('')
    window.dispatchEvent(new Event('authChange'))
    navigate('/login')
  }

  const handleWalletAddMoney = async () => {
    const amountValue = parseFloat(walletAmount)
    if (!walletAmount || !Number.isFinite(amountValue) || amountValue <= 0) {
      setWalletError('Enter a valid amount')
      return
    }

    try {
      setWalletAdding(true)
      setWalletError(null)
      const data = await walletApi.addMoney(amountValue)
      const balanceValue = Number(data?.balance ?? amountValue)
      setWalletBalance(Number.isFinite(balanceValue) ? balanceValue : 0)
      setWalletAmount('')
      setWalletAddOpen(false)
      window.dispatchEvent(new Event('walletUpdated'))
    } catch (error) {
      setWalletError(error.message || 'Failed to add money')
    } finally {
      setWalletAdding(false)
    }
  }

  const initials = userName ? userName.split(' ').map(n => n[0]).join('').toUpperCase() : ''
  const displayBalance = walletBalance !== null ? `₹${walletBalance.toFixed(2)}` : '—'

  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="d-flex align-items-center">
          <Link to="/" className="brand me-3">Skyline Airways</Link>
          <span className="text-small text-white-50">Premium travel</span>
        </div>
        <nav className="nav">
          <Link to="/" className="nav-link">Home</Link>
          <Link to="/flights" className="nav-link">Book Flights</Link>
          {token ? (
            <>
              <div
                className="user-menu"
                onMouseEnter={() => {
                  setWalletMenuOpen(true)
                  if (walletBalance === null && !walletLoading) {
                    loadWalletBalance()
                  }
                }}
                onMouseLeave={() => {
                  if (!walletAddOpen && !walletPinned) {
                    setWalletMenuOpen(false)
                  }
                }}
              >
                <span
                  className="nav-link user-info"
                  onClick={() => {
                    // toggle popover on click and mark it as pinned so it doesn't close on mouseleave
                    setWalletMenuOpen((v) => !v)
                    setWalletPinned((p) => !p)
                    if (!walletMenuOpen && walletBalance === null && !walletLoading) {
                      loadWalletBalance()
                    }
                  }}
                >
                  <span className="user-avatar">{initials || <i className="bi bi-person-fill"></i>}</span>
                  {userName || 'User'}
                  <i className="bi bi-caret-down-fill user-caret"></i>
                </span>
                {walletMenuOpen && (
                  <div className="wallet-popover" role="status" aria-live="polite">
                    {!walletAddOpen ? (
                      <>
                        <div className="wallet-popover-label">My Wallet</div>
                        <div className="wallet-popover-balance">
                          {walletLoading ? 'Loading...' : displayBalance}
                        </div>
                        <div className="wallet-popover-subtext">
                          {walletError ? walletError : 'Hover to view your balance'}
                        </div>
                                <div style={{display: 'flex', gap: '8px', flexDirection: 'column'}}>
                                  <button type="button" className="wallet-popover-action" onClick={() => setWalletAddOpen(true)}>
                                    Add Money
                                  </button>
                                  <button
                                    type="button"
                                    className="wallet-popover-action wallet-popover-action-secondary"
                                    onClick={() => window.open('/account/reservations', '_blank')}
                                  >
                                    My Bookings
                                  </button>
                                </div>
                      </>
                    ) : (
                      <>
                        <div className="wallet-popover-label">Add Money</div>
                        <div className="wallet-popover-balance">
                          {walletLoading ? 'Loading...' : displayBalance}
                        </div>
                        <input
                          type="number"
                          className="wallet-popover-input"
                          placeholder="Enter amount"
                          value={walletAmount}
                          onChange={(e) => setWalletAmount(e.target.value)}
                          min="0"
                          step="0.01"
                        />
                        {walletError && <div className="wallet-popover-error">{walletError}</div>}
                        <div className="wallet-popover-actions">
                          <button
                            type="button"
                            className="wallet-popover-action wallet-popover-action-secondary"
                            onClick={() => {
                              setWalletAddOpen(false)
                              setWalletError(null)
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="wallet-popover-action"
                            onClick={handleWalletAddMoney}
                            disabled={walletAdding}
                          >
                            {walletAdding ? 'Adding...' : 'Add'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              <button className="nav-link btn-logout" onClick={handleLogout}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link">Login</Link>
              <Link to="/register" className="nav-link">Register</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}
