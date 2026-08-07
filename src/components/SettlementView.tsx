import React from 'react';
import type { Trip, Expense } from '../types';
import { calculateTripSummary, generateSettlements } from '../utils/calculations';
import { generateAndShareReceiptPDF } from '../utils/generateReceipt';
import { ArrowLeft, Send, CheckCircle2, Copy, Printer, CheckSquare, Square, FileText } from 'lucide-react';

interface SettlementViewProps {
  trip: Trip;
  expenses: Expense[];
  onBack: () => void;
}

export const SettlementView: React.FC<SettlementViewProps> = ({
  trip,
  expenses,
  onBack,
}) => {
  const summary = calculateTripSummary(trip, expenses);
  const settlements = generateSettlements(summary.participantSummaries);
  
  // Keep track of which settlements are checked off as "done" locally
  const [completedSettlements, setCompletedSettlements] = React.useState<{ [key: string]: boolean }>({});
  const [copied, setCopied] = React.useState(false);

  const toggleSettlement = (index: number) => {
    const key = `${settlements[index].fromId}-${settlements[index].toId}-${settlements[index].amount}`;
    setCompletedSettlements({
      ...completedSettlements,
      [key]: !completedSettlements[key]
    });
  };

  // Generate clean WhatsApp summary text
  const generateShareText = () => {
    let text = `🚗 *PerHead Summary: ${trip.name}* 🚗\n`;
    if (trip.note) text += `_${trip.note}_\n`;
    text += `Total Expense: *${summary.totalExpense.toLocaleString()} ${trip.defaultCurrency}*\n`;
    text += `Per-Head Share: *${summary.perHeadTotal.toLocaleString()} ${trip.defaultCurrency}*\n\n`;

    text += `📊 *Individual Balances:*\n`;
    summary.participantSummaries.forEach(p => {
      const balStr = p.netBalance > 0.01 
        ? `owed +${p.netBalance.toLocaleString()}` 
        : p.netBalance < -0.01 
          ? `owes ${Math.abs(p.netBalance).toLocaleString()}` 
          : 'settled';
      text += `• ${p.name}: Spent ${p.totalSpent.toLocaleString()} ${trip.defaultCurrency} (${balStr})\n`;
    });

    text += `\n🤝 *Suggested Settlements:*\n`;
    if (settlements.length === 0) {
      text += `Everything is fully settled! No payments needed.\n`;
    } else {
      settlements.forEach((s) => {
        const key = `${s.fromId}-${s.toId}-${s.amount}`;
        const isDone = completedSettlements[key];
        text += `${isDone ? '✅ ~~' : '👉 '}${s.fromName} pays ${s.toName} *${s.amount.toLocaleString()} ${trip.defaultCurrency}*${isDone ? '~~' : ''}\n`;
      });
    }

    text += `\nShared via *PerHead* - Easy expense splitting.`;
    return text;
  };

  const handleCopyText = () => {
    const text = generateShareText();
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(generateShareText());
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handlePrint = () => {
    window.print();
  };

  const formatAmt = (val: number) => {
    return `${val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${trip.defaultCurrency}`;
  };

  return (
    <div className="scroll-content animated-fade-in print-content">
      
      {/* Header Bar */}
      <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.5rem', marginTop: '0.5rem' }}>
        <button 
          onClick={onBack}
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
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Settlement & Summary</h2>
      </div>

      {/* Print-only title */}
      <div className="print-only" style={{ display: 'none', marginBottom: '2rem', color: '#000' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, textAlign: 'center' }}>PerHead Expense Summary</h1>
        <h2 style={{ fontSize: '1.25rem', textAlign: 'center', marginTop: '4px' }}>{trip.name}</h2>
        {trip.note && <p style={{ textAlign: 'center', fontStyle: 'italic' }}>{trip.note}</p>}
      </div>

      {/* Stats Summary Panel */}
      <div className="card card-gradient" style={{ padding: '1.25rem', marginBottom: '1.25rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Trip Cost</span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
              {formatAmt(summary.totalExpense)}
            </h2>
          </div>
          <div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Per-head Average</span>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--color-primary)' }}>
              {formatAmt(summary.perHeadTotal)}
            </h2>
          </div>
        </div>
      </div>

      {/* Balance Sheet List */}
      <div className="card" style={{ padding: '1.25rem', marginBottom: '1.25rem' }}>
        <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Balance Sheet
        </h3>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {summary.participantSummaries.map(p => {
            const isOwed = p.netBalance > 0.01;
            const owes = p.netBalance < -0.01;
            
            return (
              <div 
                key={p.participantId} 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.03)',
                  paddingBottom: '8px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div className="avatar" style={{ backgroundColor: p.avatarColor }}>{p.avatarInitials}</div>
                  <div>
                    <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{p.name}</span>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      Spent {formatAmt(p.totalSpent)} • Share {formatAmt(p.totalShare)}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  {isOwed && (
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-success)' }}>
                      +{formatAmt(p.netBalance)}
                    </span>
                  )}
                  {owes && (
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-danger)' }}>
                      -{formatAmt(Math.abs(p.netBalance))}
                    </span>
                  )}
                  {!isOwed && !owes && (
                    <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                      0.00
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Suggested Settlements Paths */}
      <div className="card" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
        <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Suggested Settlements
        </h3>

        {settlements.length === 0 ? (
          <div style={{ padding: '1rem 0', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={32} color="var(--color-success)" />
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Everything is perfectly balanced! No payments needed.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {settlements.map((s, idx) => {
              const key = `${s.fromId}-${s.toId}-${s.amount}`;
              const isDone = completedSettlements[key];

              return (
                <div 
                  key={idx}
                  onClick={() => toggleSettlement(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px',
                    background: isDone ? 'rgba(255, 255, 255, 0.01)' : 'var(--bg-tertiary)',
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: isDone ? 'transparent' : 'var(--border-color)',
                    cursor: 'pointer',
                    opacity: isDone ? 0.6 : 1,
                    transition: 'all 0.2s ease',
                  }}
                >
                  {/* Left Column: Flow info */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <button style={{ background: 'none', border: 'none', color: isDone ? 'var(--color-primary)' : 'var(--text-muted)', display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                      {isDone ? <CheckSquare size={18} /> : <Square size={18} />}
                    </button>
                    
                    <div style={{ fontSize: '0.85rem', textDecoration: isDone ? 'line-through' : 'none' }}>
                      <strong>{s.fromName}</strong> owes <strong>{s.toName}</strong>
                    </div>
                  </div>

                  {/* Right Column: Amount */}
                  <div 
                    style={{ 
                      fontSize: '0.95rem', 
                      fontWeight: 700, 
                      color: isDone ? 'var(--text-muted)' : 'var(--text-primary)', 
                      fontFamily: 'var(--font-heading)',
                      textDecoration: isDone ? 'line-through' : 'none' 
                    }}
                  >
                    {formatAmt(s.amount)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Share / Export Buttons */}
      <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button 
          className="btn btn-primary" 
          onClick={() => generateAndShareReceiptPDF(trip, expenses)}
          style={{ display: 'flex', gap: '8px', justifyContent: 'center', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
        >
          <FileText size={18} /> Generate & Share Receipt PDF
        </button>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            className="btn btn-secondary" 
            onClick={handleWhatsAppShare}
            style={{ flex: 1, display: 'flex', gap: '8px', background: '#25D366', color: 'white', borderColor: '#25D366' }}
          >
            <Send size={18} /> Share WhatsApp
          </button>
          
          <button 
            className="btn btn-secondary" 
            onClick={handleCopyText}
            style={{ flex: 1, display: 'flex', gap: '8px' }}
          >
            <Copy size={18} /> {copied ? "Copied!" : "Copy Text"}
          </button>
        </div>

        <button 
          className="btn btn-secondary" 
          onClick={handlePrint}
          style={{ display: 'flex', gap: '8px' }}
        >
          <Printer size={18} /> Print Summary
        </button>
      </div>

      {/* CSS rules for printing */}
      <style>{`
        @media print {
          body, html, #root, .app-container {
            background: white !important;
            color: black !important;
            height: auto !important;
            width: 100% !important;
            max-width: 100% !important;
            overflow: visible !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
          .print-only {
            display: block !important;
          }
          .scroll-content {
            padding: 0 !important;
            overflow: visible !important;
          }
          .card {
            background: #fff !important;
            color: #000 !important;
            border: 1px solid #ddd !important;
            box-shadow: none !important;
          }
          .avatar {
            border: 1px solid #ccc !important;
            color: #333 !important;
          }
          span, h1, h2, h3, h4, strong {
            color: black !important;
          }
        }
      `}</style>

    </div>
  );
};
export default SettlementView;
