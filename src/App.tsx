import { useState, useEffect } from 'react';
import { App as CapApp } from '@capacitor/app';
import type { Trip, Expense } from './types';
import Onboarding from './components/Onboarding';
import TripList from './components/TripList';
import TripDashboard from './components/TripDashboard';
import ExpenseForm from './components/ExpenseForm';
import FuelForm from './components/FuelForm';
import SettlementView from './components/SettlementView';
import ProUpgrade from './components/ProUpgrade';
import AdBanner from './components/AdBanner';
import { Compass, LayoutDashboard, PlusCircle, Landmark, Sparkles, Cloud, X, LogOut, ShieldCheck, Key, Trash2, Bell, UserPlus, FileEdit, Trash, Users } from 'lucide-react';
import { fetchNotifications, getUnreadCount, markAllAsRead, markAsRead, notifyAllCollaborators, type AppNotification } from './lib/notifications';
import { useAuth } from './contexts/AuthContext';
import { pullTripsFromSupabase, pushTripToSupabase, deleteTripFromSupabase } from './lib/sync';
import { initAdMob, showBannerAd, hideBannerAd } from './lib/admob';
import { setupBilling } from './lib/iap';
import { supabase } from './lib/supabase';

type View = 'onboarding' | 'trips' | 'dashboard' | 'add-expense' | 'fuel-split' | 'settlements' | 'pro-upgrade';

function App() {
  // Global States (synchronized with localStorage)
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(() => {
    return localStorage.getItem('perhead_onboarding_completed') === 'true';
  });

  const [userProStatus, setUserProStatus] = useState<boolean>(() => {
    return localStorage.getItem('perhead_user_pro') === 'true';
  });

  const [trips, setTrips] = useState<Trip[]>(() => {
    const saved = localStorage.getItem('perhead_trips');
    return saved ? JSON.parse(saved) : [];
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const saved = localStorage.getItem('perhead_expenses');
    return saved ? JSON.parse(saved) : [];
  });

  const [activeTripId, setActiveTripId] = useState<string | null>(() => {
    const savedActiveId = localStorage.getItem('perhead_active_trip_id');
    const savedTripsJson = localStorage.getItem('perhead_trips');
    const savedTrips: Trip[] = savedTripsJson ? JSON.parse(savedTripsJson) : [];
    const activeTripsList = savedTrips.filter(t => !t.invitePending);

    if (activeTripsList.length === 0) return null;

    const exists = activeTripsList.some(t => t.id === savedActiveId);
    if (exists) return savedActiveId;

    // Default to latest active trip
    const sorted = [...activeTripsList].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return sorted[0]?.id || null;
  });

  const [currentView, setCurrentView] = useState<View>(() => {
    if (!onboardingCompleted) return 'onboarding';

    const savedTripsJson = localStorage.getItem('perhead_trips');
    const savedTrips: Trip[] = savedTripsJson ? JSON.parse(savedTripsJson) : [];
    const activeTripsList = savedTrips.filter(t => !t.invitePending);

    return activeTripsList.length > 0 ? 'dashboard' : 'trips';
  });

  const showBottomNav = onboardingCompleted && activeTripId && currentView !== 'onboarding' && currentView !== 'pro-upgrade';

  const [importingTrip, setImportingTrip] = useState<any>(null);

  // Authentication and Sync Modals
  const { user, signInWithGoogle, signInWithEmail, signUpWithEmail, resetPassword, signOut } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [showProfileModal, setShowProfileModal] = useState<boolean>(false);

  // Email/Password Auth local states
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [authError, setAuthError] = useState<string>('');
  const [resetPasswordToken, setResetPasswordToken] = useState<boolean>(false);
  const [resetNewPassword, setResetNewPassword] = useState<string>('');
  const [resetPasswordError, setResetPasswordError] = useState<string>('');
  const [friends, setFriends] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [showNotifications, setShowNotifications] = useState<boolean>(false);

  const fetchFriends = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setFriends([]);
        return;
      }
      const { data, error } = await supabase
        .from('friends')
        .select(`
          friend_id,
          profiles:friend_id (
            id,
            email,
            full_name,
            avatar_url
          )
        `)
        .eq('user_id', user.id);
      
      if (!error && data) {
        setFriends(data.map((f: any) => ({
          id: f.profiles?.id,
          email: f.profiles?.email,
          fullName: f.profiles?.full_name,
          avatarUrl: f.profiles?.avatar_url
        })).filter(Boolean));
      }
    } catch (err) {
      console.error('Error fetching friends:', err);
    }
  };

  // Load notifications on launch and periodically
  const loadNotifications = async () => {
    const notifs = await fetchNotifications();
    setNotifications(notifs);
    const count = await getUnreadCount();
    setUnreadCount(count);
  };

  useEffect(() => {
    if (user) {
      loadNotifications();
      const interval = setInterval(loadNotifications, 30000); // poll every 30s
      return () => clearInterval(interval);
    }
  }, [user]);

  useEffect(() => {
    if (showNotifications) {
      loadNotifications();
    }
  }, [showNotifications]);

  useEffect(() => {
    if (showProfileModal) {
      fetchFriends();
    }
  }, [showProfileModal]);

  // Parse share links with trip data in the hash
  useEffect(() => {
    const checkHash = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#import=')) {
        const base64Str = hash.substring(8);
        try {
          const json = decodeURIComponent(escape(atob(base64Str)));
          const data = JSON.parse(json);
          if (data && data.name && data.participants) {
            setImportingTrip(data);
          }
        } catch (e) {
          console.error("Invalid import link", e);
        }
        window.location.hash = ''; // clear hash
      } else if (hash.includes('type=recovery') || hash.includes('access_token=')) {
        setResetPasswordToken(true);
      }
    };
    
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  // Sync states to localStorage
  useEffect(() => {
    localStorage.setItem('perhead_onboarding_completed', String(onboardingCompleted));
  }, [onboardingCompleted]);

  useEffect(() => {
    localStorage.setItem('perhead_user_pro', String(userProStatus));
  }, [userProStatus]);

  useEffect(() => {
    localStorage.setItem('perhead_trips', JSON.stringify(trips));
  }, [trips]);

  useEffect(() => {
    localStorage.setItem('perhead_expenses', JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    if (activeTripId) {
      localStorage.setItem('perhead_active_trip_id', activeTripId);
    } else {
      localStorage.removeItem('perhead_active_trip_id');
    }
  }, [activeTripId]);

  // Load remote data on authentication login
  useEffect(() => {
    if (user) {
      // Upsert user profile to database
      supabase.from('profiles').upsert({
        id: user.id,
        email: user.email,
        full_name: user.user_metadata?.full_name || null,
        avatar_url: user.user_metadata?.avatar_url || null
      }).then(({ error }) => {
        if (error) console.error('Error upserting profile:', error);
      });

      pullTripsFromSupabase().then(res => {
        if (res) {
          setTrips(res.trips);
          setExpenses(res.expenses);
          const activeTripsList = res.trips.filter(t => !t.invitePending);
          if (activeTripsList.length > 0) {
            const currentActiveId = localStorage.getItem('perhead_active_trip_id');
            const exists = activeTripsList.some(t => t.id === currentActiveId);
            if (exists && currentActiveId) {
              setActiveTripId(currentActiveId);
            } else {
              const sorted = [...activeTripsList].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
              setActiveTripId(sorted[0].id);
            }
            setCurrentView('dashboard');
          } else {
            setActiveTripId(null);
            setCurrentView('trips');
          }
        }
      });
    }
  }, [user]);

  // Sync changed data to Supabase
  useEffect(() => {
    if (user && activeTripId) {
      const activeTrip = trips.find(t => t.id === activeTripId);
      if (activeTrip) {
        const tripExpenses = expenses.filter(e => e.tripId === activeTripId);
        pushTripToSupabase(activeTrip, tripExpenses);
      }
    }
  }, [trips, expenses, activeTripId, user]);

  // Manage AdMob Banners
  useEffect(() => {
    initAdMob();
  }, []);

  useEffect(() => {
    if (showBottomNav && !userProStatus) {
      showBannerAd(userProStatus);
    } else {
      hideBannerAd();
    }
  }, [showBottomNav, userProStatus]);

  // Set up Billing Store
  useEffect(() => {
    setupBilling({
      productId: 'perhead_pro_lifetime',
      onSuccess: () => {
        setUserProStatus(true);
        localStorage.setItem('perhead_user_pro', 'true');
      },
      onFailure: (err) => {
        console.warn('IAP failed or skipped:', err);
      }
    });
  }, []);

  // Intercept native Android back/swipe gestures
  useEffect(() => {
    const handleBackButton = async () => {
      if (currentView === 'onboarding') {
        CapApp.minimizeApp();
        return;
      }

      if (currentView !== 'dashboard') {
        if (activeTripId) {
          setCurrentView('dashboard');
        } else {
          CapApp.minimizeApp();
        }
      } else {
        // Already on dashboard, minimize the app
        CapApp.minimizeApp();
      }
    };

    const listener = CapApp.addListener('backButton', () => {
      handleBackButton();
    });

    return () => {
      listener.then(l => l.remove());
    };
  }, [currentView, activeTripId]);

  // Find active trip details
  const activeTrip = trips.find(t => t.id === activeTripId);

  // Handlers
  const handleOnboardingComplete = () => {
    setOnboardingCompleted(true);
    setCurrentView('trips');
  };

  const handleCreateTrip = (newTripData: Omit<Trip, 'id' | 'createdAt'>) => {
    const newTrip: Trip = {
      ...newTripData,
      id: `trip-${Math.random().toString(36).substring(2, 9)}`,
      createdAt: Date.now()
    };
    setTrips([...trips, newTrip]);
    setActiveTripId(newTrip.id);
    setCurrentView('dashboard');
  };

  const handleDeleteTrip = (id: string) => {
    setTrips(trips.filter(t => t.id !== id));
    setExpenses(expenses.filter(e => e.tripId !== id));
    if (activeTripId === id) {
      setActiveTripId(null);
      setCurrentView('trips');
    }
    if (user) {
      deleteTripFromSupabase(id);
    }
  };

  const handleSelectTrip = (id: string) => {
    setActiveTripId(id);
    setCurrentView('dashboard');
  };

  const handleSaveExpense = (newExpenseData: Omit<Expense, 'id'>) => {
    const newExpense: Expense = {
      ...newExpenseData,
      id: `exp-${Math.random().toString(36).substring(2, 9)}`
    };
    setExpenses([...expenses, newExpense]);
    setCurrentView('dashboard');

    // Notify collaborators about new expense
    if (user && activeTripId) {
      const activeTrip = trips.find(t => t.id === activeTripId);
      notifyAllCollaborators(
        activeTripId,
        user.id,
        'expense_added',
        `New expense in "${activeTrip?.name || 'Trip'}"`,
        `${user.user_metadata?.full_name || user.email} added "${newExpenseData.description}" (${newExpenseData.amount} ${newExpenseData.currency})`,
      );
    }
  };

  const handleDeleteExpense = (id: string) => {
    const deletedExpense = expenses.find(e => e.id === id);
    setExpenses(expenses.filter(e => e.id !== id));

    // Notify collaborators about deleted expense
    if (user && activeTripId && deletedExpense) {
      const activeTrip = trips.find(t => t.id === activeTripId);
      notifyAllCollaborators(
        activeTripId,
        user.id,
        'expense_deleted',
        `Expense deleted in "${activeTrip?.name || 'Trip'}"`,
        `${user.user_metadata?.full_name || user.email} deleted "${deletedExpense.description}"`,
      );
    }
  };

  const handleUpgradeSuccess = () => {
    setUserProStatus(true);
  };

  const handleConfirmImport = () => {
    if (!importingTrip) return;
    const importedTripId = `trip-${Math.random().toString(36).substring(2, 9)}`;
    const newTrip: Trip = {
      id: importedTripId,
      name: importingTrip.name,
      defaultCurrency: importingTrip.defaultCurrency || 'PKR',
      note: importingTrip.note,
      taxRate: importingTrip.taxRate || 0,
      cardFeeRate: importingTrip.cardFeeRate || 0,
      participants: importingTrip.participants,
      customCategories: importingTrip.customCategories || [],
      createdAt: Date.now(),
      startDate: importingTrip.startDate,
      endDate: importingTrip.endDate,
    };
    
    const importedExpenses: Expense[] = (importingTrip.expenses || []).map((exp: any) => ({
      ...exp,
      id: `exp-${Math.random().toString(36).substring(2, 9)}`,
      tripId: importedTripId
    }));
    
    setTrips(prev => [...prev, newTrip]);
    setExpenses(prev => [...prev, ...importedExpenses]);
    setActiveTripId(importedTripId);
    setOnboardingCompleted(true);
    setCurrentView('dashboard');
    setImportingTrip(null);
  };

  const handleLoadDemoData = () => {
    const demoTrip: Trip = {
      id: 'trip-demo',
      name: 'Kalam Road Trip 🏔️',
      defaultCurrency: 'PKR',
      note: 'Swat Valley exploration group',
      taxRate: 16,
      cardFeeRate: 5,
      participants: [
        { id: 'p1', name: 'Ayaan', avatarColor: '#10b981', avatarInitials: 'AY' },
        { id: 'p2', name: 'Zain', avatarColor: '#6366f1', avatarInitials: 'ZA' },
        { id: 'p3', name: 'Hamza', avatarColor: '#f59e0b', avatarInitials: 'HA' },
        { id: 'p4', name: 'Fatima', avatarColor: '#ec4899', avatarInitials: 'FA' }
      ],
      customCategories: ['snacks', 'highway'],
      createdAt: Date.now() - 86400000 * 2 // 2 days ago
    };

    const demoExpenses: Expense[] = [
      {
        id: 'e1',
        tripId: 'trip-demo',
        description: 'Dinner at Kolachi',
        amount: 6000,
        currency: 'PKR',
        exchangeRate: 1,
        category: 'food',
        payerId: 'p1',
        date: new Date(Date.now() - 86400000 * 1.5).toISOString().split('T')[0],
        taxEnabled: false,
        cardFeeEnabled: false,
        splitType: 'equal',
        splits: [
          { participantId: 'p1', amount: 1500 },
          { participantId: 'p2', amount: 1500 },
          { participantId: 'p3', amount: 1500 },
          { participantId: 'p4', amount: 1500 }
        ]
      },
      {
        id: 'e2',
        tripId: 'trip-demo',
        description: 'Shell Petrol Refuel',
        amount: 9000,
        currency: 'PKR',
        exchangeRate: 1,
        category: 'fuel',
        payerId: 'p2',
        date: new Date(Date.now() - 86400000).toISOString().split('T')[0],
        taxEnabled: false,
        cardFeeEnabled: false,
        splitType: 'exclude',
        splits: [
          { participantId: 'p1', amount: 0, excluded: true },
          { participantId: 'p2', amount: 3000, excluded: false },
          { participantId: 'p3', amount: 3000, excluded: false },
          { participantId: 'p4', amount: 3000, excluded: false }
        ],
        isFuelExpense: true
      },
      {
        id: 'e3',
        tripId: 'trip-demo',
        description: 'Kalam Heights Hotel Room',
        amount: 15000,
        currency: 'PKR',
        exchangeRate: 1,
        category: 'hotel',
        payerId: 'p3',
        date: new Date(Date.now() - 86400000 * 0.5).toISOString().split('T')[0],
        taxEnabled: true, // 16% GST applied => 15000 + 2400 = 17400
        cardFeeEnabled: false,
        splitType: 'equal',
        splits: [
          { participantId: 'p1', amount: 4350 },
          { participantId: 'p2', amount: 4350 },
          { participantId: 'p3', amount: 4350 },
          { participantId: 'p4', amount: 4350 }
        ]
      },
      {
        id: 'e4',
        tripId: 'trip-demo',
        description: 'Highway Toll charges',
        amount: 1200,
        currency: 'PKR',
        exchangeRate: 1,
        category: 'toll',
        payerId: 'p4',
        date: new Date().toISOString().split('T')[0],
        taxEnabled: false,
        cardFeeEnabled: true, // 5% Bank Card processing applied => 1200 + 60 = 1260
        splitType: 'equal',
        splits: [
          { participantId: 'p1', amount: 315 },
          { participantId: 'p2', amount: 315 },
          { participantId: 'p3', amount: 315 },
          { participantId: 'p4', amount: 315 }
        ]
      }
    ];

    setTrips([...trips.filter(t => t.id !== 'trip-demo'), demoTrip]);
    setExpenses([...expenses.filter(e => e.tripId !== 'trip-demo'), ...demoExpenses]);
    setActiveTripId('trip-demo');
    setCurrentView('dashboard');
  };

  const handleAcceptInvite = async (tripId: string) => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from('trip_collaborators')
        .update({ accepted: true })
        .eq('trip_id', tripId)
        .eq('user_id', user.id);
        
      if (error) throw error;
      
      // Update local state to accepted
      setTrips(prev => 
        prev.map(t => t.id === tripId ? { ...t, invitePending: false } : t)
      );
    } catch (e: any) {
      alert('Failed to accept invitation: ' + e.message);
    }
  };

  const handleDeclineInvite = async (tripId: string) => {
    if (!user) return;
    try {
      const { error } = await supabase
        .from('trip_collaborators')
        .delete()
        .eq('trip_id', tripId)
        .eq('user_id', user.id);
        
      if (error) throw error;
      
      // Remove trip and its expenses from local state
      setTrips(prev => prev.filter(t => t.id !== tripId));
      setExpenses(prev => prev.filter(e => e.tripId !== tripId));
    } catch (e: any) {
      alert('Failed to decline invitation: ' + e.message);
    }
  };

  // Render view dispatcher
  const renderView = () => {
    switch (currentView) {
      case 'onboarding':
        return <Onboarding onComplete={handleOnboardingComplete} />;
        
      case 'trips':
        return (
          <TripList
            trips={trips}
            onCreateTrip={handleCreateTrip}
            onDeleteTrip={handleDeleteTrip}
            onSelectTrip={handleSelectTrip}
            onUpgradeClick={() => setCurrentView('pro-upgrade')}
            onLoadDemoData={handleLoadDemoData}
            userProStatus={userProStatus}
            onAcceptInvite={handleAcceptInvite}
            onDeclineInvite={handleDeclineInvite}
          />
        );
        
      case 'dashboard':
        if (!activeTrip) return <div style={{ padding: '2rem', textAlign: 'center' }}>Error: No active trip</div>;
        return (
          <TripDashboard
            trip={activeTrip}
            expenses={expenses}
            onBack={() => setCurrentView('trips')}
            onAddExpense={() => setCurrentView('add-expense')}
            onQuickFuel={() => setCurrentView('fuel-split')}
            onViewSettlements={() => setCurrentView('settlements')}
            onDeleteExpense={handleDeleteExpense}
          />
        );
        
      case 'add-expense':
        if (!activeTrip) return <div style={{ padding: '2rem', textAlign: 'center' }}>Error: No active trip</div>;
        return (
          <ExpenseForm
            trip={activeTrip}
            onSave={handleSaveExpense}
            onCancel={() => setCurrentView('dashboard')}
            userProStatus={userProStatus}
            onUpgradeClick={() => setCurrentView('pro-upgrade')}
          />
        );
        
      case 'fuel-split':
        if (!activeTrip) return <div style={{ padding: '2rem', textAlign: 'center' }}>Error: No active trip</div>;
        return (
          <FuelForm
            trip={activeTrip}
            onSave={handleSaveExpense}
            onCancel={() => setCurrentView('dashboard')}
          />
        );
        
      case 'settlements':
        if (!activeTrip) return <div style={{ padding: '2rem', textAlign: 'center' }}>Error: No active trip</div>;
        return (
          <SettlementView
            trip={activeTrip}
            expenses={expenses}
            onBack={() => setCurrentView('dashboard')}
          />
        );
        
      case 'pro-upgrade':
        return (
          <ProUpgrade
            onBack={() => setCurrentView(activeTripId ? 'dashboard' : 'trips')}
            onUpgradeSuccess={handleUpgradeSuccess}
            userProStatus={userProStatus}
          />
        );
        
      default:
        return <div>View not found</div>;
    }
  };

  return (
    <div className="app-container">
      {/* Native-feeling header for brand identity (hidden on onboarding) */}
      {onboardingCompleted && currentView !== 'onboarding' && (
        <header className="app-header no-print">
          <div 
            onClick={() => setCurrentView('trips')}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
          >
            <span style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
              Per<span style={{ color: 'var(--color-primary)' }}>Head</span>
            </span>
            {userProStatus && (
              <span className="pro-promo-badge" style={{ padding: '1px 4px', borderRadius: '3px', fontSize: '0.55rem' }}>
                PRO
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {!userProStatus && currentView !== 'pro-upgrade' && (
              <button 
                onClick={() => setCurrentView('pro-upgrade')}
                style={{
                  background: 'rgba(251, 191, 36, 0.1)',
                  border: '1px solid rgba(251, 191, 36, 0.3)',
                  borderRadius: '12px',
                  padding: '4px 10px',
                  color: '#fbbf24',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Sparkles size={12} /> Go Pro
              </button>
            )}
            {activeTrip && (
              <div 
                className="avatar avatar-sm" 
                style={{ backgroundColor: 'var(--bg-tertiary)', fontSize: '0.7rem', border: '1px solid var(--border-color)', fontWeight: 600 }}
                title={`Active: ${activeTrip.name}`}
              >
                {activeTrip.name.slice(0, 2).toUpperCase()}
              </div>
            )}

            {/* Notification Bell */}
            {user && (
              <div 
                onClick={() => setShowNotifications(true)}
                style={{ cursor: 'pointer', position: 'relative', display: 'flex', alignItems: 'center', padding: '4px' }}
              >
                <Bell size={20} color="var(--text-secondary)" />
                {unreadCount > 0 && (
                  <div style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-2px',
                    backgroundColor: '#ef4444',
                    color: '#fff',
                    borderRadius: '50%',
                    width: '16px',
                    height: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.6rem',
                    fontWeight: 800,
                    border: '2px solid var(--bg-primary)'
                  }}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </div>
                )}
              </div>
            )}

            {/* User Profile Sync Button */}
            {user ? (
              <div 
                onClick={() => setShowProfileModal(true)}
                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              >
                {user.user_metadata?.avatar_url ? (
                  <img 
                    src={user.user_metadata.avatar_url} 
                    alt="avatar" 
                    style={{ width: '28px', height: '28px', borderRadius: '50%', border: '1px solid var(--color-primary)' }}
                  />
                ) : (
                  <div 
                    className="avatar avatar-sm" 
                    style={{ backgroundColor: 'var(--color-primary)', color: '#0b0f19', fontSize: '0.72rem', fontWeight: 700 }}
                  >
                    {user.email?.slice(0, 2).toUpperCase() || 'US'}
                  </div>
                )}
              </div>
            ) : (
              <button 
                onClick={() => setShowAuthModal(true)}
                style={{
                  background: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px',
                  padding: '4px 10px',
                  color: 'var(--text-primary)',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Cloud size={12} color="var(--text-secondary)" /> Sign In
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Content Area */}
      {renderView()}

      {/* Mock Ads for Free version */}
      {showBottomNav && (
        <AdBanner 
          onUpgrade={() => setCurrentView('pro-upgrade')} 
          userProStatus={userProStatus} 
        />
      )}

      {/* Snappy Bottom Navigation for Mobile App Feel */}
      {showBottomNav && (
        <nav className="bottom-nav no-print">
          <button 
            className={`bottom-nav-item ${currentView === 'trips' ? 'active' : ''}`}
            onClick={() => setCurrentView('trips')}
          >
            <Compass />
            <span>Trips</span>
          </button>
          
          <button 
            className={`bottom-nav-item ${currentView === 'dashboard' ? 'active' : ''}`}
            onClick={() => setCurrentView('dashboard')}
          >
            <LayoutDashboard />
            <span>Dashboard</span>
          </button>
          
          <button 
            className={`bottom-nav-item ${currentView === 'add-expense' ? 'active' : ''}`}
            onClick={() => setCurrentView('add-expense')}
          >
            <PlusCircle />
            <span>Add Bill</span>
          </button>
          
          <button 
            className={`bottom-nav-item ${currentView === 'settlements' ? 'active' : ''}`}
            onClick={() => setCurrentView('settlements')}
          >
            <Landmark />
            <span>Settle</span>
          </button>
        </nav>
      )}
      {/* Import Trip Modal Dialog */}
      {importingTrip && (
        <div className="bottom-sheet-overlay" style={{ zIndex: 1000 }}>
          <div className="bottom-sheet" style={{ maxHeight: 'none', borderRadius: '24px 24px 0 0' }}>
            <div style={{ textAlign: 'center', padding: '1rem 0' }}>
              <div style={{
                display: 'inline-flex',
                padding: '16px',
                borderRadius: '50%',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                color: 'var(--color-primary)',
                marginBottom: '16px'
              }}>
                <Compass size={32} />
              </div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '8px' }}>Import Shared Trip?</h2>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1.5rem', padding: '0 1rem' }}>
                You have been invited to join <strong>{importingTrip.name}</strong>. This will add the trip and its participants to your app.
              </p>
              
              <div className="card" style={{ textAlign: 'left', background: 'rgba(255,255,255,0.02)', padding: '12px 16px', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Currency:</span>
                  <span style={{ fontWeight: 600 }}>{importingTrip.defaultCurrency || 'PKR'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Members:</span>
                  <span style={{ fontWeight: 600 }}>{importingTrip.participants?.length || 0} splitters</span>
                </div>
                {importingTrip.expenses?.length > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Expenses:</span>
                    <span style={{ fontWeight: 600 }}>{importingTrip.expenses.length} bills</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button 
                  className="btn btn-secondary" 
                  onClick={() => setImportingTrip(null)}
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button 
                  className="btn btn-primary" 
                  onClick={handleConfirmImport}
                  style={{ flex: 1 }}
                >
                  Import Trip
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* AUTHENTICATION BOTTOM SHEET */}
      {showAuthModal && (
        <div className="bottom-sheet-overlay" style={{ zIndex: 1000 }} onClick={() => setShowAuthModal(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px', margin: '0 auto' }}>
            <div className="bottom-sheet-header">
              <h2 className="bottom-sheet-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Cloud size={20} color="var(--color-primary)" /> Welcome to PerHead
              </h2>
              <button 
                onClick={() => setShowAuthModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: '1.4' }}>
              Sign in with Google to keep your history, sync trips across devices, and invite friends to collaborate.
            </p>

            <button 
              type="button" 
              className="btn btn-primary"
              onClick={async () => {
                const { error } = await signInWithGoogle();
                if (error) {
                  alert('Sign in failed: ' + (error.message || error));
                } else {
                  setShowAuthModal(false);
                }
              }}
              style={{ 
                display: 'flex', 
                gap: '10px', 
                backgroundColor: 'white', 
                color: '#0b0f19',
                fontWeight: 700,
                width: '100%',
                justifyContent: 'center',
                padding: '0.85rem',
                border: 'none',
                borderRadius: '12px'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
              </svg>
              Sign In with Google
            </button>

            <div style={{ display: 'flex', alignItems: 'center', margin: '1.25rem 0', gap: '10px' }}>
              <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--border-color)' }} />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>or use email</span>
              <hr style={{ flex: 1, border: 'none', borderTop: '1px solid var(--border-color)' }} />
            </div>

            <form onSubmit={async (e) => {
              e.preventDefault();
              setAuthError('');
              if (authMode === 'reset') {
                if (!authEmail.trim()) {
                  setAuthError('Please enter your email.');
                  return;
                }
                try {
                  const { error } = await resetPassword(authEmail.trim());
                  if (error) {
                    setAuthError(error.message || 'Failed to send reset link');
                  } else {
                    alert('Password reset link sent to your email!');
                    setAuthMode('signin');
                    setAuthEmail('');
                  }
                } catch (err: any) {
                  setAuthError(err.message || 'Failed to send reset link');
                }
                return;
              }
              if (!authEmail.trim() || !authPassword.trim()) {
                setAuthError('Please fill in all fields.');
                return;
              }
              try {
                const { error } = authMode === 'signin' 
                  ? await signInWithEmail(authEmail.trim(), authPassword)
                  : await signUpWithEmail(authEmail.trim(), authPassword);
                  
                if (error) {
                  setAuthError(error.message || 'Authentication failed');
                } else {
                  if (authMode === 'signup') {
                    alert('Sign up successful! Check your email for verification link if enabled, or try logging in.');
                  }
                  setShowAuthModal(false);
                  setAuthEmail('');
                  setAuthPassword('');
                }
              } catch (err: any) {
                setAuthError(err.message || 'Authentication error');
              }
            }}>
              {authError && (
                <div style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  borderRadius: '10px',
                  color: '#ef4444',
                  padding: '8px 12px',
                  fontSize: '0.78rem',
                  marginBottom: '1rem'
                }}>
                  {authError}
                </div>
              )}
              
              <div className="form-group" style={{ marginBottom: '0.85rem', textAlign: 'left' }}>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'block', fontWeight: 600 }}>Email Address</label>
                <input 
                  type="email" 
                  className="form-control"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="your.email@example.com"
                  required
                  style={{ width: '100%' }}
                />
              </div>

              {authMode !== 'reset' && (
                <div className="form-group" style={{ marginBottom: '1.25rem', textAlign: 'left' }}>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'block', fontWeight: 600 }}>Password</label>
                  <input 
                    type="password" 
                    className="form-control"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    style={{ width: '100%' }}
                  />
                </div>
              )}

              <button 
                type="submit" 
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.8rem', fontWeight: 700 }}
              >
                {authMode === 'signin' ? 'Sign In' : authMode === 'signup' ? 'Sign Up' : 'Send Reset Link'}
              </button>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center', marginTop: '1rem' }}>
                {authMode === 'signin' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setAuthError('');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-primary)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Don't have an account? Sign Up
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('reset');
                        setAuthError('');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        fontSize: '0.75rem',
                        fontWeight: 500,
                        cursor: 'pointer',
                        marginTop: '4px'
                      }}
                    >
                      Forgot Password?
                    </button>
                  </>
                )}
                {authMode === 'signup' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setAuthError('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--color-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Already have an account? Sign In
                  </button>
                )}
                {authMode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setAuthError('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--color-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Back to Sign In
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PASSWORD RESET SCREEN (LAUNCHED BY RECOVERY LINKS) */}
      {resetPasswordToken && (
        <div className="bottom-sheet-overlay" style={{ zIndex: 1100 }}>
          <div className="bottom-sheet" style={{ maxWidth: '400px', margin: '0 auto' }}>
            <div className="bottom-sheet-header">
              <h2 className="bottom-sheet-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Key size={20} color="var(--color-primary)" /> Reset Password
              </h2>
              <button 
                onClick={() => {
                  setResetPasswordToken(false);
                  window.location.hash = '';
                }}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: '1.4' }}>
              Please enter your new password to secure your account.
            </p>

            {resetPasswordError && (
              <div style={{
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.2)',
                borderRadius: '10px',
                color: '#ef4444',
                padding: '8px 12px',
                fontSize: '0.78rem',
                marginBottom: '1rem'
              }}>
                {resetPasswordError}
              </div>
            )}

            <form onSubmit={async (e) => {
              e.preventDefault();
              setResetPasswordError('');
              if (resetNewPassword.length < 6) {
                setResetPasswordError('Password must be at least 6 characters.');
                return;
              }
              try {
                const { error } = await supabase.auth.updateUser({ password: resetNewPassword });
                if (error) {
                  setResetPasswordError(error.message);
                } else {
                  alert('Password reset successfully! You are now logged in.');
                  setResetPasswordToken(false);
                  setResetNewPassword('');
                  window.location.hash = '';
                  setCurrentView('trips');
                }
              } catch (err: any) {
                setResetPasswordError(err.message || 'An error occurred while resetting password.');
              }
            }}>
              <div className="form-group" style={{ marginBottom: '1.25rem', textAlign: 'left' }}>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginBottom: '4px', display: 'block', fontWeight: 600 }}>New Password</label>
                <input 
                  type="password" 
                  className="form-control"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  style={{ width: '100%' }}
                />
              </div>

              <button 
                type="submit" 
                className="btn btn-primary"
                style={{ width: '100%', padding: '0.8rem', fontWeight: 700 }}
              >
                Save New Password
              </button>
            </form>
          </div>
        </div>
      )}

      {/* USER PROFILE BOTTOM SHEET */}
      {showProfileModal && user && (
        <div className="bottom-sheet-overlay" style={{ zIndex: 1000 }} onClick={() => setShowProfileModal(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px', margin: '0 auto' }}>
            <div className="bottom-sheet-header">
              <h2 className="bottom-sheet-title">Account</h2>
              <button 
                onClick={() => setShowProfileModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '1rem 0' }}>
              {user.user_metadata?.avatar_url ? (
                <img 
                  src={user.user_metadata.avatar_url} 
                  alt="avatar" 
                  style={{ width: '64px', height: '64px', borderRadius: '50%', border: '2px solid var(--color-primary)' }}
                />
              ) : (
                <div 
                  className="avatar avatar-lg" 
                  style={{ backgroundColor: 'var(--color-primary)', color: '#0b0f19', fontSize: '1.5rem', fontWeight: 800 }}
                >
                  {user.email?.slice(0, 2).toUpperCase() || 'US'}
                </div>
              )}

              <div style={{ textAlign: 'center' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>{user.user_metadata?.full_name || 'Group Splitter'}</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{user.email}</p>
              </div>

              {/* Account Stats Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', width: '100%', marginTop: '0.5rem' }}>
                <div 
                  onClick={() => {
                    setCurrentView('trips');
                    setShowProfileModal(false);
                  }}
                  style={{ 
                    background: 'var(--bg-tertiary)', 
                    padding: '12px', 
                    borderRadius: '12px', 
                    textAlign: 'center',
                    border: '1px solid var(--border-color)',
                    cursor: 'pointer',
                    transition: 'transform 0.2s, border-color 0.2s'
                  }}
                >
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                    {trips.length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 600 }}>
                    Active Trips
                  </div>
                </div>

                <div 
                  style={{ 
                    background: 'var(--bg-tertiary)', 
                    padding: '12px', 
                    borderRadius: '12px', 
                    textAlign: 'center',
                    border: '1px solid var(--border-color)'
                  }}
                >
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--color-primary)' }}>
                    {friends.length}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 600 }}>
                    Saved Friends
                  </div>
                </div>
              </div>

              {/* Account Metadata Detail List */}
              <div style={{ width: '100%', marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Account Tier:</span>
                  <strong style={{ color: userProStatus ? '#fbbf24' : 'var(--text-primary)' }}>
                    {userProStatus ? '⭐ Pro Lifetime' : 'Free Tier'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Member Since:</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {user.created_at ? new Date(user.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : 'N/A'}
                  </span>
                </div>
              </div>

              {/* Saved Friends List View */}
              <div style={{ width: '100%', marginTop: '1rem', textAlign: 'left' }}>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600 }}>
                  Saved Friends ({friends.length})
                </h3>
                {friends.length === 0 ? (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    No friends saved yet. Save collaborators from trip dashboard invites.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '140px', overflowY: 'auto' }}>
                    {friends.map((friend) => (
                      <div 
                        key={friend.id}
                        style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'space-between',
                          background: 'var(--bg-tertiary)',
                          padding: '6px 10px',
                          borderRadius: '12px',
                          border: '1px solid var(--border-color)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                          {friend.avatarUrl ? (
                            <img 
                              src={friend.avatarUrl} 
                              alt="avatar" 
                              style={{ width: '22px', height: '22px', borderRadius: '50%' }}
                            />
                          ) : (
                            <div 
                              className="avatar" 
                              style={{ 
                                width: '22px', 
                                height: '22px', 
                                fontSize: '0.6rem', 
                                backgroundColor: 'var(--border-color)', 
                                color: 'var(--text-secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              {friend.fullName?.slice(0, 2).toUpperCase() || 'FR'}
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {friend.fullName || 'Group Friend'}
                            </div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {friend.email}
                            </div>
                          </div>
                        </div>

                        <button 
                          type="button"
                          onClick={async () => {
                            if (confirm(`Remove ${friend.fullName || friend.email} from friends?`)) {
                              const { error } = await supabase
                                .from('friends')
                                .delete()
                                .eq('user_id', user.id)
                                .eq('friend_id', friend.id);
                              if (!error) {
                                fetchFriends();
                              }
                            }
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: '4px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                          title="Remove Friend"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div 
                style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '8px', 
                  background: 'rgba(16, 185, 129, 0.08)', 
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                  padding: '8px 12px',
                  borderRadius: '12px',
                  fontSize: '0.78rem',
                  color: 'var(--color-primary)',
                  marginTop: '0.5rem',
                  width: '100%',
                  justifyContent: 'center'
                }}
              >
                <ShieldCheck size={16} /> Cloud syncing is active
              </div>

              <button 
                type="button" 
                className="btn btn-secondary"
                onClick={async () => {
                  await signOut();
                  
                  // Clear local state and cache to prevent data leakage across users
                  setTrips([]);
                  setExpenses([]);
                  setActiveTripId(null);
                  setUserProStatus(false);
                  localStorage.removeItem('perhead_trips');
                  localStorage.removeItem('perhead_expenses');
                  localStorage.removeItem('perhead_active_trip_id');
                  localStorage.removeItem('perhead_user_pro');
                  localStorage.removeItem('perhead_onboarding_completed');
                  
                  setOnboardingCompleted(false);
                  setCurrentView('onboarding');
                  setShowProfileModal(false);
                }}
                style={{ 
                  display: 'flex', 
                  gap: '8px', 
                  width: '100%',
                  justifyContent: 'center',
                  marginTop: '1rem',
                  borderColor: 'rgba(239, 68, 68, 0.2)',
                  color: '#ef4444'
                }}
              >
                <LogOut size={16} /> Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS BOTTOM SHEET */}
      {showNotifications && (
        <div className="bottom-sheet-overlay" style={{ zIndex: 1100 }} onClick={() => setShowNotifications(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '420px', margin: '0 auto', maxHeight: '70vh' }}>
            <div className="bottom-sheet-header">
              <h2 className="bottom-sheet-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bell size={20} color="var(--color-primary)" /> Notifications
                {unreadCount > 0 && (
                  <span style={{
                    backgroundColor: '#ef4444',
                    color: '#fff',
                    borderRadius: '12px',
                    padding: '2px 8px',
                    fontSize: '0.65rem',
                    fontWeight: 700
                  }}>
                    {unreadCount} new
                  </span>
                )}
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await markAllAsRead();
                      loadNotifications();
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--color-primary)',
                      cursor: 'pointer',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Mark all read
                  </button>
                )}
                <button 
                  onClick={() => setShowNotifications(false)}
                  style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div style={{ overflowY: 'auto', maxHeight: '55vh', padding: '4px 0' }}>
              {notifications.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
                  <Bell size={32} color="var(--text-muted)" style={{ marginBottom: '12px' }} />
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No notifications yet.</p>
                  <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    You'll see updates when collaborators make changes to shared trips.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {notifications.map((notif) => {
                    const getIcon = () => {
                      switch (notif.type) {
                        case 'invite': return <UserPlus size={16} color="#6366f1" />;
                        case 'expense_added': return <PlusCircle size={16} color="#10b981" />;
                        case 'expense_edited': return <FileEdit size={16} color="#f59e0b" />;
                        case 'expense_deleted': return <Trash size={16} color="#ef4444" />;
                        case 'collaborator_joined': return <Users size={16} color="#0ea5e9" />;
                        case 'collaborator_left': return <Users size={16} color="#ef4444" />;
                        default: return <Bell size={16} color="var(--text-muted)" />;
                      }
                    };

                    const timeAgo = (() => {
                      const now = new Date();
                      const created = new Date(notif.created_at);
                      const diffMs = now.getTime() - created.getTime();
                      const mins = Math.floor(diffMs / 60000);
                      if (mins < 1) return 'just now';
                      if (mins < 60) return `${mins}m ago`;
                      const hrs = Math.floor(mins / 60);
                      if (hrs < 24) return `${hrs}h ago`;
                      const days = Math.floor(hrs / 24);
                      return `${days}d ago`;
                    })();

                    return (
                      <div 
                        key={notif.id}
                        onClick={async () => {
                          if (!notif.is_read) {
                            await markAsRead(notif.id);
                            loadNotifications();
                          }
                          if (notif.trip_id) {
                            const tripExists = trips.some(t => t.id === notif.trip_id);
                            if (tripExists) {
                              setActiveTripId(notif.trip_id);
                              setCurrentView('dashboard');
                              setShowNotifications(false);
                            }
                          }
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: notif.is_read ? 'transparent' : 'rgba(99, 102, 241, 0.04)',
                          border: notif.is_read ? '1px solid transparent' : '1px solid rgba(99, 102, 241, 0.1)',
                          cursor: 'pointer',
                          transition: 'background 0.2s'
                        }}
                      >
                        <div style={{ 
                          flexShrink: 0, 
                          width: '32px', 
                          height: '32px', 
                          borderRadius: '10px', 
                          background: 'var(--bg-tertiary)', 
                          border: '1px solid var(--border-color)',
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center' 
                        }}>
                          {getIcon()}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ 
                            fontSize: '0.8rem', 
                            fontWeight: notif.is_read ? 500 : 700, 
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {notif.title}
                          </div>
                          {notif.body && (
                            <div style={{ 
                              fontSize: '0.7rem', 
                              color: 'var(--text-muted)', 
                              marginTop: '2px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}>
                              {notif.body}
                            </div>
                          )}
                          <div style={{ fontSize: '0.62rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                            {timeAgo}
                          </div>
                        </div>
                        {!notif.is_read && (
                          <div style={{
                            flexShrink: 0,
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            backgroundColor: 'var(--color-primary)',
                            marginTop: '6px'
                          }} />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
