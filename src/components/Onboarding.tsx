import React from 'react';
import { Compass, Percent, Fuel, Send, ChevronRight } from 'lucide-react';

interface OnboardingProps {
  onComplete: () => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({ onComplete }) => {
  const [activeSlide, setActiveSlide] = React.useState(0);

  const slides = [
    {
      icon: <Compass size={48} color="#10b981" />,
      title: "Meet PerHead",
      desc: "A fast, premium trip splitting companion designed for road trips, eating out, and vacations. Settle bills faster than typing into a calculator."
    },
    {
      icon: <Percent size={48} color="#6366f1" />,
      title: "Taxes & Card Fees",
      desc: "Enable Pakistan-style 16% GST or 5% bank charges on specific expenses. Calculate actual final totals instantly, down to the rupee."
    },
    {
      icon: <Fuel size={48} color="#f59e0b" />,
      title: "Smart Fuel Splits",
      desc: "Running a road trip? Record fuel costs and select only the passengers in that specific car to split it. No complicated math required."
    },
    {
      icon: <Send size={48} color="#0ea5e9" />,
      title: "WhatsApp Friendly",
      desc: "Calculate who owes whom with minimal transfers, copy a neat summary text, and shoot it directly to your WhatsApp group with one click."
    }
  ];

  const handleNext = () => {
    if (activeSlide < slides.length - 1) {
      setActiveSlide(activeSlide + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div 
      className="scroll-content animated-fade-in" 
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        justifyContent: 'space-between',
        height: '100%',
        paddingBottom: '2rem',
        paddingTop: '3rem'
      }}
    >
      {/* Brand logo */}
      <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
          Per<span style={{ color: 'var(--color-primary)' }}>Head</span>
        </h1>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Trip Expense Companion
        </p>
      </div>

      {/* Slide Content */}
      <div 
        style={{ 
          textAlign: 'center', 
          padding: '1.5rem', 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center',
          gap: '1.5rem',
          flex: 1,
          justifyContent: 'center'
        }}
      >
        <div 
          style={{ 
            width: '96px', 
            height: '96px', 
            borderRadius: '24px', 
            backgroundColor: 'rgba(255,255,255,0.03)',
            border: '1px solid var(--border-color)',
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)'
          }}
        >
          {slides[activeSlide].icon}
        </div>
        
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '8px', fontFamily: 'var(--font-heading)' }}>
            {slides[activeSlide].title}
          </h2>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: '1.6', maxWidth: '320px', margin: '0 auto' }}>
            {slides[activeSlide].desc}
          </p>
        </div>
      </div>

      {/* Footer controls */}
      <div style={{ padding: '0 1rem' }}>
        {/* Slide Indicators */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '1.5rem' }}>
          {slides.map((_, index) => (
            <div 
              key={index}
              style={{
                width: index === activeSlide ? '24px' : '8px',
                height: '8px',
                borderRadius: '4px',
                backgroundColor: index === activeSlide ? 'var(--color-primary)' : 'var(--bg-tertiary)',
                transition: 'all 0.3s ease'
              }}
            />
          ))}
        </div>

        <button 
          className="btn btn-primary" 
          onClick={handleNext}
          style={{
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)',
            color: '#0b0f19'
          }}
        >
          {activeSlide === slides.length - 1 ? "Let's Get Started" : "Continue"}
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
};
export default Onboarding;
