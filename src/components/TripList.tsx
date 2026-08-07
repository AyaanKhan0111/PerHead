import React from 'react';
import type { Trip, Participant } from '../types';
import { Plus, Trash2, Calendar, Users, Sparkles, AlertCircle, X, ChevronDown } from 'lucide-react';

interface TripListProps {
  trips: Trip[];
  onCreateTrip: (trip: Omit<Trip, 'id' | 'createdAt'>) => void;
  onDeleteTrip: (id: string) => void;
  onSelectTrip: (id: string) => void;
  onUpgradeClick: () => void;
  onLoadDemoData: () => void;
  userProStatus: boolean;
  onAcceptInvite: (tripId: string) => void;
  onDeclineInvite: (tripId: string) => void;
}

const AVATAR_COLORS = [
  '#10b981', // Emerald
  '#6366f1', // Indigo
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#0ea5e9', // Sky Blue
  '#8b5cf6', // Violet
  '#f43f5e', // Rose
  '#14b8a6', // Teal
];

export const TripList: React.FC<TripListProps> = ({
  trips,
  onCreateTrip,
  onDeleteTrip,
  onSelectTrip,
  onUpgradeClick,
  onLoadDemoData,
  userProStatus,
  onAcceptInvite,
  onDeclineInvite,
}) => {
  const [showModal, setShowModal] = React.useState(false);
  const [name, setName] = React.useState('');
  const [currency, setCurrency] = React.useState('PKR');
  const [taxRate, setTaxRate] = React.useState(16);
  const [cardFeeRate, setCardFeeRate] = React.useState(5);
  const [note, setNote] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  
  // Participant temp input
  const [participantName, setParticipantName] = React.useState('');
  const [participants, setParticipants] = React.useState<Participant[]>([]);
  
  const [error, setError] = React.useState('');
  const [tripType, setTripType] = React.useState<'multi' | 'single'>('multi');
  const [showAdvancedTrip, setShowAdvancedTrip] = React.useState(false);

  const handleAddParticipant = () => {
    if (!participantName.trim()) return;
    
    const initials = participantName
      .trim()
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);

    const newPart: Participant = {
      id: Math.random().toString(36).substring(2, 9),
      name: participantName.trim(),
      avatarColor: AVATAR_COLORS[participants.length % AVATAR_COLORS.length],
      avatarInitials: initials || 'P',
    };

    setParticipants([...participants, newPart]);
    setParticipantName('');
  };

  const handleRemoveParticipant = (id: string) => {
    setParticipants(participants.filter(p => p.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Trip name is required.');
      return;
    }
    if (participants.length < 2) {
      setError('Please add at least 2 participants.');
      return;
    }

    onCreateTrip({
      name: name.trim(),
      defaultCurrency: currency,
      taxRate: Number(taxRate) || 0,
      cardFeeRate: Number(cardFeeRate) || 0,
      note: note.trim() || undefined,
      participants,
      customCategories: [],
      startDate: startDate || undefined,
      endDate: tripType === 'multi' ? (endDate || undefined) : undefined,
      tripType,
    });

    // Reset Form
    setName('');
    setCurrency('PKR');
    setTaxRate(16);
    setCardFeeRate(5);
    setNote('');
    setStartDate('');
    setEndDate('');
    setParticipants([]);
    setError('');
    setTripType('multi');
    setShowModal(false);
  };

  const activeTrips = trips.filter(t => !t.invitePending);
  const pendingTrips = trips.filter(t => t.invitePending);
  const canCreateTrip = userProStatus || activeTrips.length < 2;

  return (
    <>
      <div className="scroll-content animated-fade-in">
        
        {/* Title Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', marginTop: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>My Trips</h1>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Select or create a trip to split expenses
          </p>
        </div>

        {!userProStatus && (
          <button 
            onClick={onUpgradeClick}
            className="pro-promo-badge"
            style={{ 
              border: 'none', 
              cursor: 'pointer', 
              display: 'flex', 
              alignItems: 'center', 
              gap: '4px',
              animation: 'pulse 2s infinite' 
            }}
          >
            <Sparkles size={12} /> Go Pro
          </button>
        )}
      </div>

      {/* Pending Invitations Section */}
      {pendingTrips.length > 0 && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Users size={16} /> Pending Invitations ({pendingTrips.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {pendingTrips.map(trip => (
              <div 
                key={trip.id} 
                className="card"
                style={{ 
                  background: 'rgba(99, 102, 241, 0.05)', 
                  border: '1px solid rgba(99, 102, 241, 0.15)',
                  padding: '16px',
                  borderRadius: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>{trip.name}</h3>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    Invited by <strong style={{ color: 'var(--text-primary)' }}>{trip.ownerEmail || 'another user'}</strong>
                  </p>
                  {trip.note && (
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px', fontStyle: 'italic' }}>
                      "{trip.note}"
                    </p>
                  )}
                </div>
                
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button 
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onAcceptInvite(trip.id)}
                    style={{ flex: 1, padding: '6px 12px', fontSize: '0.8rem', borderRadius: '10px' }}
                  >
                    Accept
                  </button>
                  <button 
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => onDeclineInvite(trip.id)}
                    style={{ flex: 1, padding: '6px 12px', fontSize: '0.8rem', borderRadius: '10px', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.15)' }}
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Trips list */}
      {activeTrips.length === 0 ? (
        <div 
          style={{ 
            padding: '3rem 1.5rem', 
            textAlign: 'center', 
            background: 'var(--bg-secondary)', 
            border: '1px dashed var(--border-color)', 
            borderRadius: '16px',
            marginTop: '1rem'
          }}
        >
          <CompassIcon style={{ margin: '0 auto 1rem', display: 'block' }} />
          <h3 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>No Trips Yet</h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: '280px', margin: '0 auto 1.5rem' }}>
            Plan your next road trip or dinner out and split expenses fairly.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
            <button 
              className="btn btn-primary" 
              onClick={() => setShowModal(true)}
              style={{ width: 'auto', padding: '0.75rem 1.5rem' }}
            >
              <Plus size={18} /> Create Your First Trip
            </button>
            <button 
              type="button"
              className="btn btn-secondary" 
              onClick={onLoadDemoData}
              style={{ width: 'auto', padding: '0.5rem 1.25rem', fontSize: '0.85rem' }}
            >
              Load Demo Trip
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {activeTrips.map(trip => (
            <div 
              key={trip.id}
              className="card card-gradient"
              onClick={() => onSelectTrip(trip.id)}
              style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              {/* Card top */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
                      {trip.name}
                    </h3>
                    {trip.tripType === 'single' && (
                      <span style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--color-accent)', background: 'rgba(245,158,11,0.1)', padding: '2px 8px', borderRadius: '10px', border: '1px solid rgba(245,158,11,0.2)' }}>
                        Single Visit
                      </span>
                    )}
                  </div>
                  {trip.note && (
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px', fontStyle: 'italic' }}>
                      "{trip.note}"
                    </p>
                  )}
                </div>
                
                {/* Delete button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Are you sure you want to delete "${trip.name}"? This deletes all expenses.`)) {
                      onDeleteTrip(trip.id);
                    }
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                    transition: 'color 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.color = 'var(--color-danger)'}
                  onMouseOut={(e) => e.currentTarget.style.color = 'var(--text-muted)'}
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {/* Card Details */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.04)', paddingTop: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Calendar size={14} color="var(--text-muted)" />
                    {(() => {
                      if (!trip.startDate) {
                        return new Date(trip.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: '2-digit' });
                      }
                      const start = new Date(trip.startDate + 'T00:00:00');
                      const startStr = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: trip.tripType === 'single' ? 'numeric' : undefined });
                      if (trip.tripType === 'single' || !trip.endDate) return `Visit: ${startStr}`;
                      const end = new Date(trip.endDate + 'T00:00:00');
                      const endStr = end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                      return `${startStr} - ${endStr}`;
                    })()}
                  </span>
                  
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Users size={14} color="var(--text-muted)" />
                    {trip.participants.length} Splitters
                  </span>
                </div>

                {/* Participant Avatars */}
                <div style={{ display: 'flex', marginLeft: 'auto', direction: 'rtl' }}>
                  {trip.participants.slice(0, 4).map((p, i) => (
                    <div 
                      key={p.id}
                      className="avatar avatar-sm"
                      style={{ 
                        backgroundColor: p.avatarColor, 
                        border: '2px solid var(--bg-secondary)',
                        marginRight: i > 0 ? '-10px' : '0',
                        zIndex: 5 - i
                      }}
                    >
                      {p.avatarInitials}
                    </div>
                  ))}
                  {trip.participants.length > 4 && (
                    <div 
                      className="avatar avatar-sm"
                      style={{ 
                        backgroundColor: 'var(--bg-tertiary)', 
                        border: '2px solid var(--bg-secondary)',
                        marginRight: '-10px',
                        zIndex: 1,
                        fontSize: '0.65rem'
                      }}
                    >
                      +{trip.participants.length - 4}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* Floating Action Button or bottom bar to add trip */}
          {canCreateTrip ? (
            <button 
              className="btn btn-secondary" 
              onClick={() => setShowModal(true)}
              style={{ marginTop: '0.5rem', display: 'flex', gap: '8px' }}
            >
              <Plus size={18} /> Add Trip
            </button>
          ) : (
            <div 
              style={{
                background: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.2)',
                borderRadius: '12px',
                padding: '12px',
                textAlign: 'center',
                marginTop: '10px'
              }}
            >
              <p style={{ fontSize: '0.78rem', color: '#fbbf24', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <AlertCircle size={16} /> Free tier is limited to 2 active trips.
              </p>
              <button 
                onClick={onUpgradeClick}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  marginTop: '4px'
                }}
              >
                Upgrade to Pro Lifetime
              </button>
            </div>
          )}
        </div>
      )}

      </div>

      {/* CREATE TRIP BOTTOM SHEET */}
      {showModal && (
        <div className="bottom-sheet-overlay" onClick={() => setShowModal(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="bottom-sheet-header">
              <h2 className="bottom-sheet-title">Create Trip</h2>
              <button 
                onClick={() => setShowModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {error && (
                <div style={{ color: 'var(--color-danger)', fontSize: '0.8rem', marginBottom: '1rem', display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <AlertCircle size={14} /> {error}
                </div>
              )}

              {/* Trip Type Segmented Control */}
              <div className="input-group">
                <label className="input-label">Trip Type</label>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={`segmented-control-item ${tripType === 'multi' ? 'active' : ''}`}
                    onClick={() => setTripType('multi')}
                  >
                    Multi-Day Trip
                  </button>
                  <button
                    type="button"
                    className={`segmented-control-item ${tripType === 'single' ? 'active' : ''}`}
                    onClick={() => setTripType('single')}
                  >
                    Single Visit
                  </button>
                </div>
              </div>

              {/* Trip Name */}
              <div className="input-group">
                <label className="input-label">Trip Name *</label>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder={tripType === 'single' ? "e.g. Kolachi Dinner, Movie Night" : "e.g. Kalam Road Trip, Hunza Tour"} 
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  required
                />
              </div>

              {/* Currency */}
              <div className="input-group">
                <label className="input-label">Currency</label>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="PKR, USD, EUR..." 
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  maxLength={5}
                  required
                />
              </div>

              {/* Advanced Collapsible Options (Tax & Card Fee) */}
              <div style={{ marginBottom: '1.25rem' }}>
                <button
                  type="button"
                  onClick={() => setShowAdvancedTrip(!showAdvancedTrip)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '4px 0',
                    width: '100%',
                    justifyContent: 'flex-start'
                  }}
                >
                  <ChevronDown size={14} style={{ transform: showAdvancedTrip ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
                  Advanced Options (Default Tax & Card Fee)
                </button>
                
                {showAdvancedTrip && (
                  <div className="card" style={{ padding: '0.75rem 1rem', marginTop: '6px', display: 'flex', gap: '12px' }}>
                    <div className="input-group" style={{ flex: 1, marginBottom: 0 }}>
                      <label className="input-label">Tax Rate (%)</label>
                      <input 
                        type="number" 
                        className="input-field" 
                        placeholder="16%" 
                        value={taxRate}
                        onChange={(e) => setTaxRate(Number(e.target.value))}
                        min={0}
                        max={100}
                      />
                    </div>
                    <div className="input-group" style={{ flex: 1, marginBottom: 0 }}>
                      <label className="input-label">Card Fee (%)</label>
                      <input 
                        type="number" 
                        className="input-field" 
                        placeholder="5%" 
                        value={cardFeeRate}
                        onChange={(e) => setCardFeeRate(Number(e.target.value))}
                        min={0}
                        max={100}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Trip Note */}
              <div className="input-group">
                <label className="input-label">Trip Note / Description (Optional)</label>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="e.g. Northern areas explorer car pool" 
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={60}
                />
              </div>

              {/* Trip Dates */}
              {tripType === 'multi' ? (
                <div style={{ display: 'flex', gap: '12px', marginBottom: '1.25rem' }}>
                  <div className="input-group" style={{ flex: 1, marginBottom: 0 }}>
                    <label className="input-label">Start Date</label>
                    <input 
                      type="date" 
                      className="input-field" 
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div className="input-group" style={{ flex: 1, marginBottom: 0 }}>
                    <label className="input-label">End Date</label>
                    <input 
                      type="date" 
                      className="input-field" 
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      min={startDate}
                    />
                  </div>
                </div>
              ) : (
                <div className="input-group">
                  <label className="input-label">Visit Date</label>
                  <input 
                    type="date" 
                    className="input-field" 
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
              )}

              {/* Participants */}
              <div className="input-group">
                <label className="input-label">Splitters / Participants (Min 2) *</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input 
                    type="text" 
                    className="input-field" 
                    placeholder="Add name (e.g. Ayaan, Hamza)" 
                    value={participantName}
                    onChange={(e) => setParticipantName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddParticipant();
                      }
                    }}
                    maxLength={20}
                  />
                  <button 
                    type="button" 
                    className="btn btn-secondary btn-icon"
                    onClick={handleAddParticipant}
                  >
                    <Plus size={20} />
                  </button>
                </div>

                {/* Participant Chips */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px', maxHeight: '110px', overflowY: 'auto', padding: '2px' }}>
                  {participants.map(p => (
                    <div 
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '4px 10px',
                        borderRadius: '20px',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        fontSize: '0.85rem'
                      }}
                    >
                      <div className="avatar avatar-sm" style={{ width: '20px', height: '20px', fontSize: '0.6rem', backgroundColor: p.avatarColor }}>
                        {p.avatarInitials}
                      </div>
                      <span>{p.name}</span>
                      <button 
                        type="button" 
                        onClick={() => handleRemoveParticipant(p.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          padding: '2px'
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Submit Button */}
              <button 
                type="submit" 
                className="btn btn-primary"
                style={{ marginTop: '1rem' }}
              >
                Create Trip
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

// Simple compass icon helper
const CompassIcon: React.FC<React.SVGProps<SVGSVGElement>> = (props) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width="48" 
    height="48" 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="var(--text-muted)" 
    strokeWidth="1.5" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
  </svg>
);

export default TripList;
