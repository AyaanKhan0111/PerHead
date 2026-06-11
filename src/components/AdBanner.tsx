import React from 'react';
import { Sparkles, X } from 'lucide-react';

interface AdBannerProps {
  onUpgrade: () => void;
  userProStatus: boolean;
}

export const AdBanner: React.FC<AdBannerProps> = ({ onUpgrade, userProStatus }) => {
  const [closed, setClosed] = React.useState(false);

  if (userProStatus || closed) return null;

  const ads = [
    { text: "Tired of ads? Get PerHead Pro Lifetime for 60% off!", cta: "Upgrade Now" },
    { text: "Unlock Receipt Scanning & Unlimited Trips with Pro.", cta: "Unlock Pro" },
    { text: "Planning a big trip? Share PDF summaries with Pro.", cta: "Go Pro" }
  ];

  // Pick one ad based on trip name or date
  const ad = ads[Math.floor(Date.now() / 10000) % ads.length];

  return (
    <div 
      className="ad-banner no-print"
      style={{
        position: 'absolute',
        bottom: 'calc(4.8rem + var(--safe-bottom))',
        left: '12px',
        right: '12px',
        background: 'linear-gradient(90deg, #1e1b4b 0%, #311042 100%)',
        border: '1px solid rgba(168, 85, 247, 0.25)',
        borderRadius: '12px',
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 80,
        boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
      }}
    >
      <div 
        onClick={onUpgrade}
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          gap: '8px', 
          cursor: 'pointer',
          flex: 1
        }}
      >
        <Sparkles size={16} color="#fbbf24" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#f3e8ff' }}>
          {ad.text}{' '}
          <strong style={{ color: '#fbbf24', textDecoration: 'underline', marginLeft: '4px' }}>
            {ad.cta}
          </strong>
        </span>
      </div>
      <button 
        onClick={(e) => {
          e.stopPropagation();
          setClosed(true);
        }}
        style={{
          background: 'none',
          border: 'none',
          color: '#c084fc',
          cursor: 'pointer',
          padding: '4px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
};
export default AdBanner;
