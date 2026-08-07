import React from 'react';
import type { Trip, Expense, SplitType, ExpenseSplit, ShareItem } from '../types';
import { calculateExpenseTotal, distributeSplits, round } from '../utils/calculations';
import { ArrowLeft, Save, AlertCircle, Plus, Utensils, Fuel, Landmark, Milestone, ShoppingBag, Tag, Camera, Trash2, ChevronDown } from 'lucide-react';

interface ExpenseFormProps {
  trip: Trip;
  onSave: (expense: Omit<Expense, 'id'>) => void;
  onCancel: () => void;
  userProStatus: boolean;
  onUpgradeClick: () => void;
}

const DEFAULT_CATEGORIES = ['food', 'fuel', 'hotel', 'toll', 'shopping', 'others'];

export const ExpenseForm: React.FC<ExpenseFormProps> = ({
  trip,
  onSave,
  onCancel,
  userProStatus,
  onUpgradeClick
}) => {
  // Core state
  const [description, setDescription] = React.useState('');
  const [amountStr, setAmountStr] = React.useState('');
  const [currency, setCurrency] = React.useState(trip.defaultCurrency);
  const [exchangeRateStr, setExchangeRateStr] = React.useState('1');
  const [category, setCategory] = React.useState('food');
  const [payerId, setPayerId] = React.useState(trip.participants[0]?.id || '');
  const [date, setDate] = React.useState(new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = React.useState('');

  // Multi payers states
  const [isMultiPayer, setIsMultiPayer] = React.useState(false);
  const [payerAmounts, setPayerAmounts] = React.useState<{ [id: string]: number }>(
    Object.fromEntries(trip.participants.map(p => [p.id, 0]))
  );

  // Receipt image attachment
  const [receiptImage, setReceiptImage] = React.useState<string | null>(null);

  // Menu image attachment (optional)
  const [menuImage, setMenuImage] = React.useState<string | null>(null);

  // Tax and card fees
  const [taxEnabled, setTaxEnabled] = React.useState(false);
  const [cardFeeEnabled, setCardFeeEnabled] = React.useState(false);
  const [showAdvanced, setShowAdvanced] = React.useState(false);

  // Split details
  const [splitType, setSplitType] = React.useState<SplitType>('equal');
  
  // Custom categories list
  const [categories, setCategories] = React.useState<string[]>([
    ...DEFAULT_CATEGORIES,
    ...trip.customCategories
  ]);
  const [showCustomCatInput, setShowCustomCatInput] = React.useState(false);
  const [customCatName, setCustomCatName] = React.useState('');

  // Split configurations
  // Excluded list
  const [excludedIds, setExcludedIds] = React.useState<string[]>([]);
  // Custom shares - now item-based
  const [shareItems, setShareItems] = React.useState<ShareItem[]>([]);
  // Custom amounts list: participantId -> amount
  const [amounts, setAmounts] = React.useState<{ [id: string]: number }>(
    Object.fromEntries(trip.participants.map(p => [p.id, 0]))
  );
  const [sharedAmountStr, setSharedAmountStr] = React.useState('');

  const [error, setError] = React.useState('');

  // Computed values
  const baseAmount = Number(amountStr) || 0;
  const exchangeRate = Number(exchangeRateStr) || 1;
  const finalLocalAmount = calculateExpenseTotal(
    baseAmount,
    taxEnabled,
    cardFeeEnabled,
    trip.taxRate,
    trip.cardFeeRate
  );
  const finalDefaultAmount = round(finalLocalAmount * exchangeRate);

  // Auto-initialize equal/exclude splits
  const handleSplitTypeChange = (type: SplitType) => {
    setSplitType(type);
    setError('');

    // Pre-populate amounts for custom amounts
    if (type === 'custom_amount') {
      const equalShare = round(finalDefaultAmount / trip.participants.length);
      let sum = 0;
      const initialAmounts = { ...amounts };
      
      trip.participants.forEach((p, idx) => {
        const val = idx === trip.participants.length - 1 ? round(finalDefaultAmount - sum) : equalShare;
        sum += val;
        initialAmounts[p.id] = val;
      });
      setAmounts(initialAmounts);
    }
  };

  const handleAddCustomCategory = () => {
    const trimmed = customCatName.trim().toLowerCase();
    if (!trimmed) return;

    if (!userProStatus && categories.length >= 8) {
      setError('Free tier limits custom categories. Upgrade to add unlimited!');
      return;
    }

    if (categories.includes(trimmed)) {
      setCategory(trimmed);
      setCustomCatName('');
      setShowCustomCatInput(false);
      return;
    }

    setCategories([...categories, trimmed]);
    setCategory(trimmed);
    setCustomCatName('');
    setShowCustomCatInput(false);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!description.trim()) {
      setError('Please enter a description.');
      return;
    }
    if (baseAmount <= 0) {
      setError('Please enter an amount greater than 0.');
      return;
    }

    if (isMultiPayer) {
      const sumPaid = Object.values(payerAmounts).reduce((a, b) => a + b, 0);
      if (Math.abs(sumPaid - baseAmount) > 0.01) {
        setError(`Sum of payer amounts (${sumPaid.toLocaleString()} ${currency}) must equal total bill amount (${baseAmount.toLocaleString()} ${currency}).`);
        return;
      }
    }

    // Verify splits
    let finalSplits: ExpenseSplit[] = [];
    if (splitType === 'equal') {
      finalSplits = distributeSplits({
        amount: finalDefaultAmount,
        splitType: 'equal',
        participants: trip.participants,
        payerId,
      });
    } 
    
    else if (splitType === 'exclude') {
      if (excludedIds.length === trip.participants.length) {
        setError('You cannot exclude all participants.');
        return;
      }
      finalSplits = distributeSplits({
        amount: finalDefaultAmount,
        splitType: 'exclude',
        participants: trip.participants,
        payerId,
        excludedIds,
      });
    } 
    
    else if (splitType === 'custom_share') {
      // Item-based pricing: compute per-person amounts from share items
      if (shareItems.length === 0) {
        setError('Please add at least one item to split by items.');
        return;
      }
      const perPersonAmounts: { [id: string]: number } = {};
      trip.participants.forEach(p => { perPersonAmounts[p.id] = 0; });
      
      shareItems.forEach(item => {
        if (item.participantIds.length > 0 && item.price > 0) {
          if (item.splitMode === 'shared') {
            const perPerson = item.price / item.participantIds.length;
            item.participantIds.forEach(pid => {
              perPersonAmounts[pid] = round((perPersonAmounts[pid] || 0) + perPerson);
            });
          } else {
            item.participantIds.forEach(pid => {
              const qty = item.quantities?.[pid] || 1;
              const perPerson = item.price * qty;
              perPersonAmounts[pid] = round((perPersonAmounts[pid] || 0) + perPerson);
            });
          }
        }
      });
      
      const totalItemsAmount = Object.values(perPersonAmounts).reduce((s, v) => s + v, 0);
      if (totalItemsAmount <= 0) {
        setError('Items total must be greater than 0. Add prices to your items.');
        return;
      }
      
      // Scale to match the actual expense total if items don't sum to bill
      const scaleFactor = finalDefaultAmount / totalItemsAmount;
      const customSplitsArray = Object.entries(perPersonAmounts).map(([id, val]) => ({
        participantId: id,
        value: round(val * scaleFactor),
      }));
      
      finalSplits = distributeSplits({
        amount: finalDefaultAmount,
        splitType: 'custom_amount',
        participants: trip.participants,
        payerId,
        customSplits: customSplitsArray,
      });
    } 
    
    else if (splitType === 'custom_amount') {
      const sharedAmt = Number(sharedAmountStr) || 0;
      const splitSharedAmt = sharedAmt / trip.participants.length;

      const customSplitsArray = Object.entries(amounts).map(([id, val]) => ({
        participantId: id,
        value: round(val + splitSharedAmt),
      }));
      const sumAmounts = customSplitsArray.reduce((sum, item) => sum + item.value, 0);
      
      if (Math.abs(sumAmounts - finalDefaultAmount) > 0.05) {
        setError(`Sum of split amounts (${sumAmounts.toFixed(2)}) must equal final expense total (${finalDefaultAmount.toFixed(2)})`);
        return;
      }

      finalSplits = distributeSplits({
        amount: finalDefaultAmount,
        splitType: 'custom_amount',
        participants: trip.participants,
        payerId,
        customSplits: customSplitsArray,
      });
    }

    const finalPayers = isMultiPayer
      ? Object.entries(payerAmounts)
          .filter(([_, amt]) => amt > 0)
          .map(([id, amt]) => ({ participantId: id, amount: amt }))
      : undefined;

    const actualPayerId = isMultiPayer ? 'multiple' : payerId;

    onSave({
      tripId: trip.id,
      description: description.trim(),
      amount: baseAmount,
      currency,
      exchangeRate,
      category,
      payerId: actualPayerId,
      payers: finalPayers,
      date,
      notes: notes.trim() || undefined,
      taxEnabled,
      cardFeeEnabled,
      splitType,
      splits: finalSplits,
      receiptImage: receiptImage || undefined,
      menuImage: menuImage || undefined,
      shareItems: splitType === 'custom_share' && shareItems.length > 0 ? shareItems : undefined,
    });
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          setReceiptImage(dataUrl);
        } else {
          setError('Failed to process image canvas.');
        }
      };
      img.onerror = () => {
        setError('Failed to load image file.');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleMenuFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 800;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          setMenuImage(dataUrl);
        } else {
          setError('Failed to process menu image.');
        }
      };
      img.onerror = () => {
        setError('Failed to load menu image file.');
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Render variables
  const isMultiCurrency = currency !== trip.defaultCurrency;

  // Custom Amount tracking helper
  const sharedAmount = Number(sharedAmountStr) || 0;
  const currentSplitSum = Object.values(amounts).reduce((s, v) => s + v, 0) + sharedAmount;
  const splitDiff = round(finalDefaultAmount - currentSplitSum);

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
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Add Expense</h2>
      </div>

      <form onSubmit={handleSubmit}>
        {error && (
          <div style={{ color: 'var(--color-danger)', fontSize: '0.8rem', marginBottom: '1rem', display: 'flex', gap: '6px', alignItems: 'center', background: 'rgba(244,63,94,0.05)', padding: '10px', borderRadius: '8px', border: '1px solid rgba(244,63,94,0.15)' }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>
              {error}
              {error.includes('custom categories') && (
                <strong 
                  onClick={onUpgradeClick}
                  style={{ textDecoration: 'underline', cursor: 'pointer', marginLeft: '4px', color: '#fbbf24' }}
                >
                  Upgrade to Pro
                </strong>
              )}
            </span>
          </div>
        )}

        {/* Large Amount Input Card */}
        <div className="card" style={{ padding: '1.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Enter Amount</span>
          
          <div className="amount-currency-row">
            {/* Currency Box */}
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              style={{
                width: '60px',
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                color: 'var(--text-primary)',
                fontWeight: 700,
                fontSize: '1rem',
                textAlign: 'center',
                padding: '6px 4px',
                outline: 'none'
              }}
              maxLength={5}
            />
            {/* Amount input */}
            <input
              type="number"
              inputMode="decimal"
              className="amount-input-large"
              placeholder="0"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              style={{ width: '150px' }}
              min={0}
              required
            />
          </div>

          {/* Exchange rate helper if currency differs */}
          {isMultiCurrency && (
            <div 
              style={{ 
                marginTop: '12px', 
                width: '100%', 
                display: 'flex', 
                flexDirection: 'column', 
                gap: '4px',
                borderTop: '1px solid var(--border-color)',
                paddingTop: '10px'
              }}
            >
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Exchange Rate: 1 {currency} = ? {trip.defaultCurrency}
              </label>
              <input
                type="number"
                step="any"
                className="input-field"
                value={exchangeRateStr}
                onChange={(e) => setExchangeRateStr(e.target.value)}
                placeholder="1.0"
                min={0}
                required
              />
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                Base in default currency: {(baseAmount * exchangeRate).toFixed(2)} {trip.defaultCurrency}
              </span>
            </div>
          )}
        </div>

        {/* Advanced: Tax and Fee Modifiers (Collapsible) */}
        <div style={{ marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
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
            <ChevronDown size={14} style={{ transform: showAdvanced ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
            Advanced Options (Tax & Card Fee)
          </button>
          
          {showAdvanced && (
            <div className="card" style={{ padding: '0.5rem 1rem', marginTop: '6px' }}>
              {/* Tax row */}
              <div className="toggle-row">
                <div className="toggle-info">
                  <span className="toggle-title">Add Tax (+{trip.taxRate}%)</span>
                  <span className="toggle-subtitle">Apply tax/GST to this expense</span>
                </div>
                <label className="switch">
                  <input 
                    type="checkbox" 
                    checked={taxEnabled} 
                    onChange={(e) => setTaxEnabled(e.target.checked)} 
                  />
                  <span className="slider"></span>
                </label>
              </div>

              {/* Card Fee row */}
              <div className="toggle-row" style={{ borderBottom: 'none' }}>
                <div className="toggle-info">
                  <span className="toggle-title">Add Card Fee (+{trip.cardFeeRate}%)</span>
                  <span className="toggle-subtitle">Bank processing charge for card payers</span>
                </div>
                <label className="switch">
                  <input 
                    type="checkbox" 
                    checked={cardFeeEnabled} 
                    onChange={(e) => setCardFeeEnabled(e.target.checked)} 
                  />
                  <span className="slider"></span>
                </label>
              </div>

              {/* Computed final total banner */}
              {(taxEnabled || cardFeeEnabled) && (
                <div 
                  style={{ 
                    margin: '10px -1rem -0.5rem', 
                    backgroundColor: 'var(--bg-tertiary)', 
                    padding: '10px 1rem', 
                    display: 'flex', 
                    justifyContent: 'space-between',
                    fontSize: '0.8rem',
                    borderBottomLeftRadius: 'var(--radius-md)',
                    borderBottomRightRadius: 'var(--radius-md)',
                    borderTop: '1px solid var(--border-color)'
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>Final Payable Total:</span>
                  <strong style={{ color: 'var(--color-primary)' }}>
                    {finalLocalAmount.toFixed(2)} {currency}{' '}
                    {isMultiCurrency && `(~${finalDefaultAmount.toFixed(2)} ${trip.defaultCurrency})`}
                  </strong>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Description Field */}
        <div className="input-group">
          <label className="input-label">Expense Description *</label>
          <input
            type="text"
            className="input-field"
            placeholder="e.g. Dinner, Bridge Tolls, Hotel Room"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={60}
            required
          />
        </div>

        {/* Category Grid */}
        <div className="input-group">
          <label className="input-label">Category</label>
          <div className="category-grid">
            {categories.slice(0, showCustomCatInput ? 8 : 12).map(cat => (
              <div
                key={cat}
                className={`category-item ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat === 'food' && <Utensils size={16} />}
                {cat === 'fuel' && <Fuel size={16} />}
                {cat === 'hotel' && <Landmark size={16} />}
                {cat === 'toll' && <Milestone size={16} />}
                {cat === 'shopping' && <ShoppingBag size={16} />}
                {cat !== 'food' && cat !== 'fuel' && cat !== 'hotel' && cat !== 'toll' && cat !== 'shopping' && <Tag size={16} />}
                <span>{cat}</span>
              </div>
            ))}
            
            {/* Custom category button */}
            {!showCustomCatInput && (
              <div 
                className="category-item"
                onClick={() => setShowCustomCatInput(true)}
                style={{ borderStyle: 'dashed' }}
              >
                <Plus size={16} color="var(--text-muted)" />
                <span style={{ color: 'var(--text-muted)' }}>+ Custom</span>
              </div>
            )}
          </div>

          {/* Custom Category Input */}
          {showCustomCatInput && (
            <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
              <input
                type="text"
                className="input-field"
                placeholder="e.g. snacks, parking"
                value={customCatName}
                onChange={(e) => setCustomCatName(e.target.value)}
                maxLength={15}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleAddCustomCategory}
                style={{ width: 'auto', padding: '0 1rem' }}
              >
                Add
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowCustomCatInput(false)}
                style={{ width: 'auto', padding: '0 0.5rem', border: 'none' }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {/* Payer Selector */}
        <div className="input-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <label className="input-label" style={{ marginBottom: 0 }}>Paid By</label>
            
            <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '2px' }}>
              <button
                type="button"
                onClick={() => {
                  setIsMultiPayer(false);
                  setError('');
                }}
                style={{
                  background: !isMultiPayer ? 'var(--bg-tertiary)' : 'none',
                  border: 'none',
                  color: !isMultiPayer ? 'var(--text-primary)' : 'var(--text-secondary)',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMultiPayer(true);
                  setError('');
                  const initPayerAmounts = Object.fromEntries(trip.participants.map(p => [p.id, 0]));
                  initPayerAmounts[payerId] = baseAmount;
                  setPayerAmounts(initPayerAmounts);
                }}
                style={{
                  background: isMultiPayer ? 'var(--bg-tertiary)' : 'none',
                  border: 'none',
                  color: isMultiPayer ? 'var(--text-primary)' : 'var(--text-secondary)',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Multiple
              </button>
            </div>
          </div>

          {!isMultiPayer ? (
            <select
              className="input-field"
              value={payerId}
              onChange={(e) => setPayerId(e.target.value)}
              style={{ appearance: 'none', backgroundPosition: 'right 12px center', backgroundRepeat: 'no-repeat' }}
            >
              {trip.participants.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          ) : (
            <div 
              style={{ 
                background: 'var(--bg-secondary)', 
                border: '1px solid var(--border-color)', 
                borderRadius: 'var(--radius-sm)', 
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              {trip.participants.map(p => {
                const amountPaid = payerAmounts[p.id] || 0;
                return (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="avatar avatar-sm" style={{ backgroundColor: p.avatarColor, fontSize: '0.65rem' }}>
                        {p.avatarInitials}
                      </div>
                      <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{p.name}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="number"
                        className="input-field"
                        value={amountPaid || ''}
                        onChange={(e) => {
                          const val = Number(e.target.value) || 0;
                          setPayerAmounts({ ...payerAmounts, [p.id]: val });
                        }}
                        placeholder="0"
                        min={0}
                        style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right', width: '90px' }}
                      />
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{currency}</span>
                    </div>
                  </div>
                );
              })}

              <div 
                style={{ 
                  marginTop: '4px', 
                  paddingTop: '8px', 
                  borderTop: '1px solid var(--border-color)', 
                  display: 'flex', 
                  justifyContent: 'space-between',
                  fontSize: '0.75rem' 
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  Paid: {Object.values(payerAmounts).reduce((a, b) => a + b, 0).toLocaleString()} / {baseAmount.toLocaleString()} {currency}
                </span>
                {(() => {
                  const totalPaidSum = Object.values(payerAmounts).reduce((a, b) => a + b, 0);
                  const diff = round(baseAmount - totalPaidSum);
                  if (Math.abs(diff) < 0.01) {
                    return <span style={{ color: 'var(--color-success)', fontWeight: 600 }}>✅ Matches bill</span>;
                  } else if (diff > 0) {
                    return <span style={{ color: 'var(--color-accent)', fontWeight: 600 }}>⚠️ {diff.toLocaleString()} left</span>;
                  } else {
                    return <span style={{ color: 'var(--color-danger)', fontWeight: 600 }}>⚠️ {Math.abs(diff).toLocaleString()} over</span>;
                  }
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Split Settings */}
        <div className="input-group">
          <label className="input-label">Split Method</label>
          <div className="segmented-control">
            <button
              type="button"
              className={`segmented-control-item ${splitType === 'equal' ? 'active' : ''}`}
              onClick={() => handleSplitTypeChange('equal')}
            >
              Equal
            </button>
            <button
              type="button"
              className={`segmented-control-item ${splitType === 'exclude' ? 'active' : ''}`}
              onClick={() => handleSplitTypeChange('exclude')}
            >
              Exclude
            </button>
            <button
              type="button"
              className={`segmented-control-item ${splitType === 'custom_share' ? 'active' : ''}`}
              onClick={() => handleSplitTypeChange('custom_share')}
            >
              Items
            </button>
            <button
              type="button"
              className={`segmented-control-item ${splitType === 'custom_amount' ? 'active' : ''}`}
              onClick={() => handleSplitTypeChange('custom_amount')}
            >
              Amounts
            </button>
          </div>

          {/* Split Detail Panels */}
          {/* EQUAL SPLIT PANEL */}
          {splitType === 'equal' && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '4px 2px' }}>
              Splitting equally among all {trip.participants.length} participants.{' '}
              <strong>{(finalDefaultAmount / trip.participants.length || 0).toFixed(2)} {trip.defaultCurrency}</strong> each.
            </div>
          )}

          {/* EXCLUDE SPLIT PANEL */}
          {splitType === 'exclude' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-secondary)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Include passengers who share this bill:</span>
              {trip.participants.map(p => {
                const isExcluded = excludedIds.includes(p.id);
                return (
                  <label key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div className="avatar avatar-sm" style={{ backgroundColor: p.avatarColor }}>{p.avatarInitials}</div>
                      <span style={{ fontSize: '0.85rem' }}>{p.name}</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={!isExcluded}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setExcludedIds(excludedIds.filter(id => id !== p.id));
                        } else {
                          setExcludedIds([...excludedIds, p.id]);
                        }
                      }}
                      style={{ width: '18px', height: '18px' }}
                    />
                  </label>
                );
              })}
            </div>
          )}

          {/* CUSTOM SHARES PANEL - Item-Based */}
          {splitType === 'custom_share' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: 'var(--bg-secondary)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Add items each person ordered. Each selected person pays the full price of the item.</span>
              
              {/* Existing Items List */}
              {shareItems.map((item, idx) => (
                <div 
                  key={item.id} 
                  style={{ 
                    background: 'var(--bg-tertiary)', 
                    borderRadius: '10px', 
                    padding: '10px 12px', 
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', flexShrink: 0 }}>#{idx + 1}</span>
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => {
                          const updated = [...shareItems];
                          updated[idx] = { ...updated[idx], description: e.target.value };
                          setShareItems(updated);
                        }}
                        placeholder="Item name (e.g. Burger)"
                        style={{
                          flex: 1,
                          background: 'transparent',
                          border: 'none',
                          borderBottom: '1px solid var(--border-color)',
                          color: 'var(--text-primary)',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          padding: '2px 4px',
                          outline: 'none',
                          minWidth: 0
                        }}
                        maxLength={30}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <input
                        type="number"
                        value={item.price || ''}
                        onChange={(e) => {
                          const updated = [...shareItems];
                          updated[idx] = { ...updated[idx], price: Number(e.target.value) || 0 };
                          setShareItems(updated);
                        }}
                        placeholder="0"
                        style={{
                          width: '75px',
                          background: 'transparent',
                          border: 'none',
                          borderBottom: '1px solid var(--border-color)',
                          color: 'var(--color-primary)',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          textAlign: 'right',
                          padding: '2px 4px',
                          outline: 'none'
                        }}
                        min={0}
                      />
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{trip.defaultCurrency}</span>
                      <button
                        type="button"
                        onClick={() => setShareItems(shareItems.filter((_, i) => i !== idx))}
                        style={{ background: 'none', border: 'none', color: 'var(--color-danger)', cursor: 'pointer', padding: '2px', display: 'flex' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  
                  {/* Split Mode Toggle */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-4px', marginBottom: '4px' }}>
                    <div style={{ display: 'flex', background: 'var(--bg-secondary)', borderRadius: '6px', padding: '2px', border: '1px solid var(--border-color)' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = [...shareItems];
                          updated[idx] = { ...updated[idx], splitMode: 'each' };
                          setShareItems(updated);
                        }}
                        style={{
                          background: item.splitMode !== 'shared' ? 'var(--bg-tertiary)' : 'transparent',
                          color: item.splitMode !== 'shared' ? 'var(--text-primary)' : 'var(--text-secondary)',
                          border: 'none',
                          padding: '2px 8px',
                          fontSize: '0.7rem',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        Each Pays
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = [...shareItems];
                          updated[idx] = { ...updated[idx], splitMode: 'shared' };
                          setShareItems(updated);
                        }}
                        style={{
                          background: item.splitMode === 'shared' ? 'var(--bg-tertiary)' : 'transparent',
                          color: item.splitMode === 'shared' ? 'var(--text-primary)' : 'var(--text-secondary)',
                          border: 'none',
                          padding: '2px 8px',
                          fontSize: '0.7rem',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        Split Total
                      </button>
                    </div>
                  </div>

                  {/* Participant Checkboxes */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {trip.participants.map(p => {
                      const isSelected = item.participantIds.includes(p.id);
                      const qty = item.quantities?.[p.id] || 1;
                      return (
                        <div
                          key={p.id}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '14px',
                            border: `1px solid ${isSelected ? p.avatarColor : 'var(--border-color)'}`,
                            background: isSelected ? `${p.avatarColor}20` : 'transparent',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div
                            style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                            onClick={() => {
                              const updated = [...shareItems];
                              if (isSelected) {
                                updated[idx] = { ...updated[idx], participantIds: updated[idx].participantIds.filter(id => id !== p.id) };
                              } else {
                                updated[idx] = { ...updated[idx], participantIds: [...updated[idx].participantIds, p.id] };
                              }
                              setShareItems(updated);
                            }}
                          >
                            <div className="avatar" style={{ 
                              width: '14px', height: '14px', fontSize: '0.45rem', 
                              backgroundColor: isSelected ? p.avatarColor : 'var(--bg-tertiary)',
                              color: isSelected ? '#0b0f19' : 'var(--text-muted)'
                            }}>
                              {p.avatarInitials}
                            </div>
                            <span style={{ color: isSelected ? 'var(--text-primary)' : 'var(--text-muted)', fontSize: '0.72rem', fontWeight: isSelected ? 600 : 400 }}>
                              {p.name}
                            </span>
                          </div>
                          
                          {isSelected && item.splitMode !== 'shared' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '2px', marginLeft: '4px', borderLeft: `1px solid ${p.avatarColor}50`, paddingLeft: '6px' }}>
                              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Qty:</span>
                              <input
                                type="number"
                                min="1"
                                value={qty}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10) || 1;
                                  const updated = [...shareItems];
                                  if (!updated[idx].quantities) updated[idx].quantities = {};
                                  updated[idx].quantities[p.id] = val;
                                  setShareItems(updated);
                                }}
                                style={{
                                  width: '30px',
                                  background: 'transparent',
                                  border: 'none',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  outline: 'none',
                                  padding: 0,
                                  textAlign: 'center'
                                }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              
              {/* Add Item Button */}
              <button
                type="button"
                onClick={() => {
                  const newItem: ShareItem = {
                    id: Math.random().toString(36).substring(2, 9),
                    description: '',
                    price: 0,
                    participantIds: trip.participants.map(p => p.id), // Default: all selected
                  };
                  setShareItems([...shareItems, newItem]);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '8px',
                  borderRadius: '10px',
                  border: '1px dashed var(--border-color)',
                  background: 'transparent',
                  color: 'var(--color-primary)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <Plus size={14} /> Add Item
              </button>
              
              {/* Running Total & Per-Person Summary */}
              {shareItems.length > 0 && (() => {
                const itemsTotal = shareItems.reduce((sum, item) => {
                  let itemSum = 0;
                  if (item.splitMode === 'shared') {
                    itemSum = item.price;
                  } else {
                    item.participantIds.forEach(pid => {
                      itemSum += item.price * (item.quantities?.[pid] || 1);
                    });
                  }
                  return sum + itemSum;
                }, 0);
                
                const perPerson: { [id: string]: number } = {};
                trip.participants.forEach(p => { perPerson[p.id] = 0; });
                
                shareItems.forEach(item => {
                  if (item.participantIds.length > 0 && item.price > 0) {
                    if (item.splitMode === 'shared') {
                      const share = item.price / item.participantIds.length;
                      item.participantIds.forEach(pid => {
                        perPerson[pid] = round((perPerson[pid] || 0) + share);
                      });
                    } else {
                      item.participantIds.forEach(pid => {
                        const qty = item.quantities?.[pid] || 1;
                        perPerson[pid] = round((perPerson[pid] || 0) + (item.price * qty));
                      });
                    }
                  }
                });
                
                return (
                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>Items Total:</span>
                      <span style={{ fontWeight: 700, color: Math.abs(itemsTotal - baseAmount) < 0.01 ? 'var(--color-success)' : 'var(--text-primary)' }}>
                        {itemsTotal.toLocaleString()} / {baseAmount.toLocaleString()} {trip.defaultCurrency}
                        {Math.abs(itemsTotal - baseAmount) < 0.01 ? ' ✅' : ''}
                      </span>
                    </div>
                    {trip.participants.map(p => (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <div className="avatar" style={{ width: '16px', height: '16px', fontSize: '0.5rem', backgroundColor: p.avatarColor }}>{p.avatarInitials}</div>
                          <span>{p.name}</span>
                        </div>
                        <span style={{ fontWeight: 600, color: perPerson[p.id] > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {perPerson[p.id].toLocaleString()} {trip.defaultCurrency}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* CUSTOM AMOUNTS PANEL */}
          {splitType === 'custom_amount' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-secondary)', padding: '12px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
              
              {/* Shared Amount input */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', paddingBottom: '10px', borderBottom: '1px dashed var(--border-color)', marginBottom: '4px' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>All (Shared Equally)</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Divided among everyone</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', maxWidth: '120px' }}>
                  <input
                    type="number"
                    step="any"
                    className="input-field"
                    value={sharedAmountStr}
                    onChange={(e) => setSharedAmountStr(e.target.value)}
                    placeholder="0"
                    style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right' }}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{trip.defaultCurrency}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Enter individual amounts:</span>
                <span style={{ fontWeight: 700, color: splitDiff === 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                  {splitDiff === 0 
                    ? "Fully Allocated!" 
                    : splitDiff > 0 
                      ? `${splitDiff.toFixed(2)} ${trip.defaultCurrency} left` 
                      : `${Math.abs(splitDiff).toFixed(2)} ${trip.defaultCurrency} over`}
                </span>
              </div>
              {trip.participants.map(p => {
                const val = amounts[p.id] || 0;
                return (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <div className="avatar avatar-sm" style={{ backgroundColor: p.avatarColor }}>{p.avatarInitials}</div>
                      <span style={{ fontSize: '0.85rem' }}>{p.name}</span>
                    </div>
                    {/* Amount Input */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', maxWidth: '120px' }}>
                      <input
                        type="number"
                        step="any"
                        className="input-field"
                        value={val || ''}
                        onChange={(e) => setAmounts({ ...amounts, [p.id]: Number(e.target.value) || 0 })}
                        placeholder="0"
                        style={{ padding: '4px 8px', fontSize: '0.85rem', textAlign: 'right' }}
                      />
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{trip.defaultCurrency}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Date Field & Note Field */}
        <div style={{ display: 'flex', gap: '12px' }}>
          <div className="input-group" style={{ flex: 1 }}>
            <label className="input-label">Date</label>
            <input
              type="date"
              className="input-field"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div className="input-group" style={{ flex: 1.2 }}>
            <label className="input-label">Trip Notes (Optional)</label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. Shell petrol station"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={40}
            />
          </div>
        </div>

        {/* Receipt Image Upload */}
        <div className="input-group" style={{ marginTop: '0.5rem' }}>
          <label className="input-label">Receipt / Bill Attachment</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {!receiptImage ? (
              <div 
                style={{
                  border: '2px dashed var(--border-color)',
                  borderRadius: '12px',
                  padding: '20px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  position: 'relative',
                  backgroundColor: 'rgba(255,255,255,0.01)',
                  transition: 'border-color 0.2s'
                }}
              >
                <input 
                  type="file" 
                  accept="image/*" 
                  capture="environment"
                  onChange={handleReceiptFileChange}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0,
                    cursor: 'pointer'
                  }}
                />
                <Camera size={24} color="var(--text-muted)" style={{ margin: '0 auto 6px', display: 'block' }} />
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  Take Photo or Upload Receipt
                </span>
                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Supports PNG, JPG (Resized automatically)
                </p>
              </div>
            ) : (
              <div 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '12px', 
                  padding: '10px 12px', 
                  background: 'var(--bg-secondary)', 
                  border: '1px solid var(--border-color)', 
                  borderRadius: '12px' 
                }}
              >
                <img 
                  src={receiptImage} 
                  alt="Receipt Preview" 
                  style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Receipt Attached</span>
                  <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Ready to save with bill</p>
                </div>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setReceiptImage(null)}
                  style={{ width: 'auto', padding: '6px 10px', fontSize: '0.75rem', color: 'var(--color-danger)', border: 'none' }}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Menu / Price List Image Upload (Optional) */}
        <div className="input-group" style={{ marginTop: '0.5rem' }}>
          <label className="input-label">Menu / Price List (Optional)</label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {!menuImage ? (
              <div 
                style={{
                  border: '2px dashed var(--border-color)',
                  borderRadius: '12px',
                  padding: '14px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  position: 'relative',
                  backgroundColor: 'rgba(255,255,255,0.01)',
                  transition: 'border-color 0.2s'
                }}
              >
                <input 
                  type="file" 
                  accept="image/*" 
                  capture="environment"
                  onChange={handleMenuFileChange}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: '100%',
                    opacity: 0,
                    cursor: 'pointer'
                  }}
                />
                <Camera size={20} color="var(--text-muted)" style={{ margin: '0 auto 4px', display: 'block' }} />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                  Upload Menu Photo (for price reference)
                </span>
              </div>
            ) : (
              <div 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '12px', 
                  padding: '10px 12px', 
                  background: 'var(--bg-secondary)', 
                  border: '1px solid var(--border-color)', 
                  borderRadius: '12px' 
                }}
              >
                <img 
                  src={menuImage} 
                  alt="Menu Preview" 
                  style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Menu Photo Attached</span>
                  <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>For price reference</p>
                </div>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setMenuImage(null)}
                  style={{ width: 'auto', padding: '6px 10px', fontSize: '0.75rem', color: 'var(--color-danger)', border: 'none' }}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          className="btn btn-primary"
          style={{ marginTop: '1rem', display: 'flex', gap: '8px' }}
        >
          <Save size={18} /> Save Expense
        </button>
      </form>
    </div>
  );
};
export default ExpenseForm;
