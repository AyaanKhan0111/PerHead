import React from 'react';
import type { Trip, Expense } from '../types';
import { distributeSplits, round } from '../utils/calculations';
import { ArrowLeft, Save, AlertCircle } from 'lucide-react';

interface FuelFormProps {
  trip: Trip;
  onSave: (expense: Omit<Expense, 'id'>) => void;
  onCancel: () => void;
}

export const FuelForm: React.FC<FuelFormProps> = ({
  trip,
  onSave,
  onCancel,
}) => {
  const [amountStr, setAmountStr] = React.useState('');
  const [payerId, setPayerId] = React.useState(trip.participants[0]?.id || '');
  const [selectedIds, setSelectedIds] = React.useState<string[]>(
    trip.participants.map(p => p.id) // Default all included
  );
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const amount = Number(amountStr) || 0;
    if (amount <= 0) {
      setError('Please enter a valid fuel cost.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Please select at least one passenger to share the cost.');
      return;
    }

    // Those not selected are excluded
    const excludedIds = trip.participants
      .filter(p => !selectedIds.includes(p.id))
      .map(p => p.id);

    // Distribute equally among selected
    const splits = distributeSplits({
      amount,
      splitType: 'exclude',
      participants: trip.participants,
      payerId,
      excludedIds,
    });

    onSave({
      tripId: trip.id,
      description: 'Fuel Cost',
      amount,
      currency: trip.defaultCurrency,
      exchangeRate: 1,
      category: 'fuel',
      payerId,
      date: new Date().toISOString().split('T')[0],
      notes: notes.trim() ? notes.trim() : 'Fuel split evenly among riders',
      taxEnabled: false, // Fuel typically doesn't have extra card/GST applied in our app unless they choose standard form
      cardFeeEnabled: false,
      splitType: 'exclude',
      splits,
      isFuelExpense: true,
    });
  };

  const amount = Number(amountStr) || 0;
  const count = selectedIds.length;
  const splitAmount = count > 0 ? round(amount / count) : 0;

  return (
    <div className="scroll-content animated-fade-in">
      
      {/* Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.25rem', marginTop: '0.5rem' }}>
        <button 
          onClick={onCancel}
          style={{
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: '50%',
            width: '36px',
            height: '36px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-primary)',
            cursor: 'pointer'
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Quick Fuel Split</h2>
      </div>

      <form onSubmit={handleSubmit}>
        {error && (
          <div style={{ color: 'var(--color-danger)', fontSize: '0.8rem', marginBottom: '1rem', display: 'flex', gap: '6px', alignItems: 'center', background: 'rgba(244,63,94,0.05)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(244,63,94,0.15)' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Amount Input */}
        <div className="card" style={{ padding: '1.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Actual Fuel Cost</span>
          <div className="amount-currency-row">
            <span className="currency-badge">{trip.defaultCurrency}</span>
            <input
              type="number"
              inputMode="decimal"
              className="amount-input-large"
              placeholder="0"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              style={{ width: '160px' }}
              min={0}
              required
            />
          </div>
          {count > 0 && amount > 0 && (
            <span style={{ fontSize: '0.8rem', color: 'var(--color-primary)', marginTop: '8px', fontWeight: 600 }}>
              {splitAmount.toFixed(2)} {trip.defaultCurrency} / head ({count} riders)
            </span>
          )}
        </div>

        {/* Riders Selection */}
        <div className="card" style={{ padding: '1rem', marginBottom: '1.25rem' }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Who Rode In The Car?
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {trip.participants.map(p => {
              const isIncluded = selectedIds.includes(p.id);
              return (
                <label 
                  key={p.id} 
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between', 
                    cursor: 'pointer',
                    padding: '4px 0'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div className="avatar avatar-sm" style={{ backgroundColor: p.avatarColor }}>
                      {p.avatarInitials}
                    </div>
                    <span style={{ fontSize: '0.88rem', fontWeight: 500 }}>{p.name}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isIncluded}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds([...selectedIds, p.id]);
                      } else {
                        setSelectedIds(selectedIds.filter(id => id !== p.id));
                      }
                    }}
                    style={{ width: '18px', height: '18px' }}
                  />
                </label>
              );
            })}
          </div>
        </div>

        {/* Payer Selector */}
        <div className="input-group">
          <label className="input-label">Paid Fuel Bill</label>
          <select
            className="input-field"
            value={payerId}
            onChange={(e) => setPayerId(e.target.value)}
          >
            {trip.participants.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        {/* Optional Notes */}
        <div className="input-group">
          <label className="input-label">Trip Notes (Optional)</label>
          <input
            type="text"
            className="input-field"
            placeholder="e.g. only 4 people used Ayaan's Civic"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={50}
          />
        </div>

        {/* Save button */}
        <button
          type="submit"
          className="btn btn-primary"
          style={{ marginTop: '1rem', display: 'flex', gap: '8px', background: 'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)', color: '#0b0f19' }}
        >
          <Save size={18} /> Save Fuel Expense
        </button>
      </form>
    </div>
  );
};
export default FuelForm;
