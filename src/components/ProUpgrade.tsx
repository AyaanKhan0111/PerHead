import React from 'react';
import { ArrowLeft, Check, Sparkles, Shield, Infinity as InfinityIcon, FileText, Smartphone } from 'lucide-react';

import { purchaseUpgrade } from '../lib/iap';

interface ProUpgradeProps {
  onBack: () => void;
  onUpgradeSuccess: () => void;
  userProStatus: boolean;
}

export const ProUpgrade: React.FC<ProUpgradeProps> = ({ onBack, onUpgradeSuccess, userProStatus }) => {
  const [loading, setLoading] = React.useState(false);
  const [success, setSuccess] = React.useState(false);

  const handlePurchase = () => {
    setLoading(true);
    purchaseUpgrade(
      'perhead_pro_lifetime',
      () => {
        setLoading(false);
        setSuccess(true);
        onUpgradeSuccess();
      },
      (err) => {
        setLoading(false);
        alert(err || 'Upgrade failed. Please try again.');
      }
    );
  };

  const features = [
    { icon: <Shield size={18} color="#10b981" />, title: "No Banner Ads", desc: "Clean interface, zero distractions." },
    { icon: <InfinityIcon size={18} color="#6366f1" />, title: "Unlimited Trips", desc: "Free tier is limited to 2 active trips." },
    { icon: <InfinityIcon size={18} color="#f59e0b" />, title: "Unlimited Members", desc: "Add as many friends as your car fits." },
    { icon: <FileText size={18} color="#0ea5e9" />, title: "Export to CSV & PDF", desc: "Detailed expense files for archiving." },
    { icon: <Smartphone size={18} color="#ec4899" />, title: "Offline Sync & Backup", desc: "Never lose trip details on the road." }
  ];

  return (
    <div className="scroll-content animated-fade-in">
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '1.5rem' }}>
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
        <h2 style={{ fontSize: '1.25rem' }}>PerHead Pro</h2>
      </div>

      {/* Hero Badge */}
      <div 
        style={{
          background: 'linear-gradient(135deg, #1e1b4b 0%, #311042 100%)',
          border: '1px solid rgba(168, 85, 247, 0.25)',
          borderRadius: '16px',
          padding: '1.5rem',
          textAlign: 'center',
          marginBottom: '1.5rem',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{
          position: 'absolute',
          top: '-10px',
          right: '-10px',
          width: '80px',
          height: '80px',
          background: 'radial-gradient(circle, rgba(168,85,247,0.15) 0%, transparent 70%)',
        }} />

        <div style={{ display: 'inline-flex', padding: '12px', borderRadius: '50%', backgroundColor: 'rgba(168, 85, 247, 0.1)', marginBottom: '12px' }}>
          <Sparkles size={32} color="#c084fc" />
        </div>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '6px', fontFamily: 'var(--font-heading)' }}>
          Unlock PerHead Pro
        </h1>
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', maxWidth: '300px', margin: '0 auto 12px' }}>
          Get lifetime access to premium trip-splitting tools. Pay once, use forever.
        </p>

        {userProStatus ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: '#10b981', background: 'rgba(16,185,129,0.1)', padding: '6px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600 }}>
            <Check size={16} /> Pro Unlocked Lifetime
          </div>
        ) : (
          <span className="pro-promo-badge" style={{ fontSize: '0.75rem', padding: '4px 10px' }}>
            Special Launch Offer
          </span>
        )}
      </div>

      {/* Features List */}
      <h3 style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', marginBottom: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        What's Included
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '2rem' }}>
        {features.map((f, i) => (
          <div 
            key={i}
            style={{
              display: 'flex',
              gap: '12px',
              padding: '12px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              alignItems: 'center'
            }}
          >
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              backgroundColor: 'rgba(255,255,255,0.03)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              {f.icon}
            </div>
            <div>
              <h4 style={{ fontSize: '0.88rem', fontWeight: 600 }}>{f.title}</h4>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{f.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Purchase Card */}
      {!userProStatus && (
        <div 
          className="card" 
          style={{ 
            textAlign: 'center', 
            background: 'rgba(255,255,255,0.02)', 
            border: '1px dashed var(--border-color)', 
            borderRadius: '16px',
            padding: '1.5rem'
          }}
        >
          {success ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', padding: '1rem 0' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: 'rgba(16,185,129,0.1)', display: 'flex', alignItems: 'center', justifyItems: 'center', justifyContent: 'center', color: '#10b981', marginBottom: '8px' }}>
                <Check size={28} />
              </div>
              <h3 style={{ color: '#10b981', fontSize: '1.2rem' }}>Welcome to Pro!</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Thank you for supporting PerHead. All features are now unlocked.
              </p>
              <button 
                className="btn btn-secondary" 
                onClick={onBack}
                style={{ marginTop: '12px', width: 'auto', padding: '0.5rem 1.5rem' }}
              >
                Back to Trip
              </button>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: '1rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textDecoration: 'line-through', marginRight: '8px' }}>
                  PKR 2,499
                </span>
                <span style={{ fontSize: '1.75rem', fontWeight: 800, color: '#fbbf24', fontFamily: 'var(--font-heading)' }}>
                  PKR 999
                </span>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginLeft: '4px' }}>
                  / Lifetime
                </span>
              </div>
              
              <button 
                className="btn btn-primary" 
                onClick={handlePurchase}
                disabled={loading}
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)',
                  border: 'none',
                  color: '#0b0f19'
                }}
              >
                {loading ? "Processing Secure Payment..." : "Upgrade Now"}
              </button>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                Mock Sandbox Payment. Instant activation for evaluation.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
};
export default ProUpgrade;
