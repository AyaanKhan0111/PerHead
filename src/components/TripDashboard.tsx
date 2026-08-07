import React from 'react';
import type { Trip, Expense } from '../types';
import { calculateTripSummary, calculateExpenseTotal } from '../utils/calculations';
import { 
  ArrowLeft, Plus, Fuel, Landmark, Trash2, Utensils, 
  BedDouble, Milestone, ShoppingBag, Tag, FileText, UserPlus, Paperclip, X, Mail, ShieldAlert, UserMinus, Star, ChevronRight
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { sendNotification } from '../lib/notifications';

interface TripDashboardProps {
  trip: Trip;
  expenses: Expense[];
  onBack: () => void;
  onAddExpense: () => void;
  onQuickFuel: () => void;
  onViewSettlements: () => void;
  onDeleteExpense: (id: string) => void;
  onEditTrip?: () => void;
}

const CATEGORY_ICONS: { [cat: string]: React.ReactNode } = {
  food: <Utensils size={16} />,
  fuel: <Fuel size={16} />,
  hotel: <BedDouble size={16} />,
  toll: <Milestone size={16} />,
  shopping: <ShoppingBag size={16} />,
  others: <Tag size={16} />,
};

const CATEGORY_COLORS: { [cat: string]: string } = {
  food: '#10b981',      // Emerald
  fuel: '#f59e0b',      // Amber
  hotel: '#6366f1',      // Indigo
  toll: '#0ea5e9',      // Sky Blue
  shopping: '#ec4899',   // Pink
  others: '#94a3b8',     // Gray
};

export const TripDashboard: React.FC<TripDashboardProps> = ({
  trip,
  expenses,
  onBack,
  onAddExpense,
  onQuickFuel,
  onViewSettlements,
  onDeleteExpense,
}) => {
  const summary = calculateTripSummary(trip, expenses);
  const tripExpenses = expenses
    .filter(e => e.tripId === trip.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const [copiedInvite, setCopiedInvite] = React.useState(false);
  const [friends, setFriends] = React.useState<any[]>([]);
  const [isAddingFriend, setIsAddingFriend] = React.useState<string | null>(null);

  const fetchFriends = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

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

      if (error) throw error;
      if (data) {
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

  const handleAddFriend = async (friendId: string) => {
    setIsAddingFriend(friendId);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from('friends')
        .insert({
          user_id: user.id,
          friend_id: friendId
        });

      if (error) throw error;
      await fetchFriends();
    } catch (err: any) {
      console.error('Error adding friend:', err);
      alert('Failed to add friend: ' + (err.message || err));
    } finally {
      setIsAddingFriend(null);
    }
  };

  const handleRemoveFriend = async (friendId: string) => {
    setIsAddingFriend(friendId);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from('friends')
        .delete()
        .eq('user_id', user.id)
        .eq('friend_id', friendId);

      if (error) throw error;
      await fetchFriends();
    } catch (err: any) {
      console.error('Error removing friend:', err);
      alert('Failed to remove friend: ' + (err.message || err));
    } finally {
      setIsAddingFriend(null);
    }
  };
  const [selectedReceipt, setSelectedReceipt] = React.useState<string | null>(null);
  const [selectedExpenseDetails, setSelectedExpenseDetails] = React.useState<Expense | null>(null);
  const [showInviteModal, setShowInviteModal] = React.useState(false);
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [isInviting, setIsInviting] = React.useState(false);
  const [collaborators, setCollaborators] = React.useState<any[]>([]);
  const [isUserLoggedIn, setIsUserLoggedIn] = React.useState(false);

  const fetchCollaborators = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      setIsUserLoggedIn(!!user);
      if (!user) return;

      const { data, error } = await supabase
        .from('trip_collaborators')
        .select(`
          user_id,
          profiles (
            email,
            full_name,
            avatar_url
          )
        `)
        .eq('trip_id', trip.id);

      if (error) throw error;
      if (data) {
        setCollaborators(data.map((c: any) => ({
          userId: c.user_id,
          email: c.profiles?.email,
          fullName: c.profiles?.full_name,
          avatarUrl: c.profiles?.avatar_url
        })));
      }
    } catch (err) {
      console.error('Error fetching collaborators:', err);
    }
  };

  React.useEffect(() => {
    fetchCollaborators();
    fetchFriends();
  }, [trip.id]);

  const handleCopyLink = () => {
    try {
      const data = {
        name: trip.name,
        defaultCurrency: trip.defaultCurrency,
        note: trip.note,
        taxRate: trip.taxRate,
        cardFeeRate: trip.cardFeeRate,
        participants: trip.participants,
        customCategories: trip.customCategories,
        expenses: expenses.filter(e => e.tripId === trip.id).map(e => ({
          ...e,
          receiptImage: undefined
        }))
      };
      const serialized = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
      let origin = window.location.origin;
      if (origin.includes('localhost') || origin.startsWith('capacitor://')) {
        origin = 'https://perhead.app';
      }
      const inviteUrl = `${origin}${window.location.pathname}#import=${serialized}`;
      
      navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2500);
    } catch (e) {
      alert("Could not copy invitation link automatically.");
    }
  };

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    setIsInviting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        alert("Please log in first to invite collaborators.");
        setIsInviting(false);
        return;
      }

      // 1. Search for profile by email
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('id, email, full_name')
        .eq('email', inviteEmail.trim().toLowerCase())
        .single();

      if (profileErr || !profile) {
        alert("This email is not registered with PerHead yet. Ask your friend to download and log in to the app first!");
        setIsInviting(false);
        return;
      }

      // Check if trying to invite oneself
      if (profile.id === user.id) {
        alert("You cannot invite yourself to your own trip!");
        setIsInviting(false);
        return;
      }

      // Check if already a collaborator
      if (collaborators.some(c => c.email === profile.email)) {
        alert("This person is already a collaborator on this trip.");
        setIsInviting(false);
        return;
      }

      // 2. Insert collaborator
      const { error: insertErr } = await supabase
        .from('trip_collaborators')
        .insert({
          trip_id: trip.id,
          user_id: profile.id
        });

      if (insertErr) throw insertErr;

      // Send notification to the invited user
      sendNotification(
        profile.id,
        trip.id,
        'invite',
        `You've been invited to "${trip.name}"`,
        `${user.user_metadata?.full_name || user.email} invited you to collaborate on this trip.`,
        user.id
      );

      alert(`Successfully invited ${profile.full_name || inviteEmail} to the trip!`);
      setInviteEmail('');
      fetchCollaborators();
    } catch (err: any) {
      console.error('Error adding collaborator:', err);
      alert('Failed to add collaborator: ' + (err.message || err));
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveCollaborator = async (userId: string) => {
    if (!confirm("Are you sure you want to remove this collaborator from the trip?")) return;

    try {
      const { error } = await supabase
        .from('trip_collaborators')
        .delete()
        .eq('trip_id', trip.id)
        .eq('user_id', userId);

      if (error) throw error;

      // Notify the removed user
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (currentUser) {
        sendNotification(
          userId,
          trip.id,
          'collaborator_left',
          `You were removed from "${trip.name}"`,
          `${currentUser.user_metadata?.full_name || currentUser.email} removed you from this trip.`,
          currentUser.id
        );
      }

      fetchCollaborators();
    } catch (err: any) {
      console.error('Error removing collaborator:', err);
      alert('Failed to remove collaborator: ' + (err.message || err));
    }
  };

  // Helper to format currency
  const formatAmt = (val: number) => {
    return `${val.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} ${trip.defaultCurrency}`;
  };

  return (
    <>
      <div className="scroll-content animated-fade-in" style={{ paddingBottom: '5rem' }}>
        
        {/* Header Row */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', marginTop: '0.5rem', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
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
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <ArrowLeft size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{trip.name}</h2>
                {trip.tripType === 'single' && (
                  <span style={{ fontSize: '0.65rem', fontWeight: 700, color: 'var(--color-accent)', background: 'rgba(245,158,11,0.1)', padding: '2px 8px', borderRadius: '10px', border: '1px solid rgba(245,158,11,0.2)' }}>
                    Single Visit
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                {trip.startDate && (
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '3px', fontWeight: 600 }}>
                    {(() => {
                      const start = new Date(trip.startDate + 'T00:00:00');
                      const startStr = start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                      if (trip.tripType === 'single' || !trip.endDate) return `Visit: ${startStr}`;
                      const end = new Date(trip.endDate + 'T00:00:00');
                      const endStr = end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                      return `${startStr} - ${endStr}`;
                    })()}
                  </span>
                )}
                {trip.startDate && trip.note && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>•</span>}
                {trip.note && (
                  <p style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{trip.note}</p>
                )}
              </div>
            </div>
          </div>

          <button 
            onClick={() => setShowInviteModal(true)}
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '6px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              flexShrink: 0
            }}
          >
            <UserPlus size={14} />
            Invite
          </button>
        </div>

        {/* Main Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: summary.hasNonEqualSplits ? '1fr' : '1fr 1fr', gap: '10px', marginBottom: '1rem' }}>
          {/* Total Cost */}
          <div className="card card-gradient" style={{ padding: '1rem', marginBottom: 0 }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Total Expenses</span>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-heading)', color: 'var(--text-primary)' }}>
              {formatAmt(summary.totalExpense)}
            </h2>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
              Incl. {trip.taxRate}% tax & {trip.cardFeeRate}% card fee
            </span>
          </div>

          {/* Per Head Share */}
          {!summary.hasNonEqualSplits && (
            <div className="card card-gradient" style={{ padding: '1rem', marginBottom: 0 }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Per-Head Split</span>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '4px', fontFamily: 'var(--font-heading)', color: 'var(--color-primary)' }}>
                {formatAmt(summary.perHeadTotal)}
              </h2>
              <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                Divided by {trip.participants.length} splitters
              </span>
            </div>
          )}
        </div>

        {/* Quick Action Navigation Buttons */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '1.5rem' }}>
          <button 
            onClick={onAddExpense}
            className="btn btn-secondary"
            style={{ flexDirection: 'column', padding: '12px 6px', fontSize: '0.78rem', borderRadius: '12px', gap: '4px' }}
          >
            <div style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)', color: 'var(--color-primary)', padding: '6px', borderRadius: '50%' }}>
              <Plus size={16} />
            </div>
            Add Expense
          </button>

          <button 
            onClick={onQuickFuel}
            className="btn btn-secondary"
            style={{ flexDirection: 'column', padding: '12px 6px', fontSize: '0.78rem', borderRadius: '12px', gap: '4px' }}
          >
            <div style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: 'var(--color-accent)', padding: '6px', borderRadius: '50%' }}>
              <Fuel size={16} />
            </div>
            Add Fuel
          </button>

          <button 
            onClick={onViewSettlements}
            className="btn btn-secondary"
            style={{ flexDirection: 'column', padding: '12px 6px', fontSize: '0.78rem', borderRadius: '12px', gap: '4px' }}
          >
            <div style={{ backgroundColor: 'rgba(99, 102, 241, 0.1)', color: 'var(--color-secondary)', padding: '6px', borderRadius: '50%' }}>
              <Landmark size={16} />
            </div>
            Settle Up
          </button>
        </div>

        {/* Balances Quick-View */}
        <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Splitter Balances
          </h3>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {summary.participantSummaries.map(p => {
              const isOwed = p.netBalance > 0.01;
              const owes = p.netBalance < -0.01;
              
              return (
                <div key={p.participantId} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div className="avatar avatar-sm" style={{ backgroundColor: p.avatarColor, fontSize: '0.65rem' }}>
                      {p.avatarInitials}
                    </div>
                    <div>
                      <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{p.name}</span>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        Spent {formatAmt(p.totalSpent)}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    {isOwed && (
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-success)' }}>
                        Owed +{formatAmt(p.netBalance)}
                      </span>
                    )}
                    {owes && (
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-danger)' }}>
                        Owes {formatAmt(Math.abs(p.netBalance))}
                      </span>
                    )}
                    {!isOwed && !owes && (
                      <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                        Settled
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Category breakdown gauge bars */}
        <div className="card" style={{ padding: '1rem', marginBottom: '1.5rem' }}>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Category Spending
          </h3>

          {Object.keys(summary.categoryBreakdown).length === 0 ? (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '0.5rem 0' }}>
              No expenses categorized yet.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {Object.entries(summary.categoryBreakdown)
                .sort((a, b) => b[1] - a[1]) // Sort highest spending first
                .map(([cat, amount]) => {
                  const percentage = summary.totalExpense > 0 ? (amount / summary.totalExpense) * 100 : 0;
                  const color = CATEGORY_COLORS[cat] || CATEGORY_COLORS['others'];
                  const icon = CATEGORY_ICONS[cat] || CATEGORY_ICONS['others'];
                  
                  return (
                    <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', textTransform: 'capitalize', fontWeight: 600 }}>
                          <span style={{ color }}>{icon}</span>
                          <span>{cat}</span>
                        </div>
                        <span style={{ fontWeight: 700 }}>
                          {formatAmt(amount)} ({Math.round(percentage)}%)
                        </span>
                      </div>
                      {/* Progress Bar Container */}
                      <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${percentage}%`, height: '100%', backgroundColor: color, borderRadius: '3px' }} />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Recent Expenses List */}
        <div>
          <h3 style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Recent Expenses
          </h3>

          {tripExpenses.length === 0 ? (
            <div 
              style={{ 
                padding: '2.5rem 1rem', 
                textAlign: 'center', 
                background: 'var(--bg-secondary)', 
                border: '1px dashed var(--border-color)', 
                borderRadius: '12px' 
              }}
            >
              <FileText size={28} color="var(--text-muted)" style={{ margin: '0 auto 8px', display: 'block' }} />
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                No expenses recorded yet. Tap "+ Add Expense" to start.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {tripExpenses.map(exp => {
                const payer = trip.participants.find(p => p.id === exp.payerId);
                const cat = exp.category.toLowerCase();
                const color = CATEGORY_COLORS[cat] || CATEGORY_COLORS['others'];
                const icon = CATEGORY_ICONS[cat] || CATEGORY_ICONS['others'];
                
                // Calculate final cost in default currency (which shows on list)
                const finalDefaultCost = calculateExpenseTotal(
                  exp.amount,
                  exp.taxEnabled,
                  exp.cardFeeEnabled,
                  trip.taxRate,
                  trip.cardFeeRate
                ) * exp.exchangeRate;

                const dateObj = new Date(exp.date);
                const formattedDate = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

                return (
                  <div 
                    key={exp.id}
                    onClick={() => setSelectedExpenseDetails(exp)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      padding: '12px',
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '12px',
                      gap: '10px',
                      cursor: 'pointer',
                      transition: 'transform 0.15s ease, border-color 0.15s ease'
                    }}
                  >
                    {/* Category icon */}
                    <div 
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        backgroundColor: 'rgba(255,255,255,0.02)',
                        border: `1px solid ${color}40`,
                        color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {icon}
                    </div>

                    {/* Expense Description & Metadata */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ fontSize: '0.88rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {exp.description}
                      </h4>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                        <span>
                          {exp.payerId === 'multiple' 
                            ? `Paid by ${exp.payers?.map(p => trip.participants.find(part => part.id === p.participantId)?.name).filter(Boolean).join(', ')}`
                            : `Paid by ${payer ? payer.name : 'Unknown'}`}
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>•</span>
                        <span>{formattedDate}</span>
                        {exp.receiptImage && (
                          <>
                            <span style={{ color: 'var(--text-muted)' }}>•</span>
                            <span 
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedReceipt(exp.receiptImage || null);
                              }}
                              style={{ 
                                color: 'var(--color-primary)', 
                                display: 'inline-flex', 
                                alignItems: 'center', 
                                gap: '2px', 
                                cursor: 'pointer',
                                fontWeight: 600
                              }}
                            >
                              <Paperclip size={10} /> Receipt
                            </span>
                          </>
                        )}
                        {exp.shareItems && exp.shareItems.length > 0 && (
                          <>
                            <span style={{ color: 'var(--text-muted)' }}>•</span>
                            <span style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                              {exp.shareItems.length} items
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Amount & Arrow */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '0.88rem', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
                          {formatAmt(finalDefaultCost)}
                        </span>
                        {exp.exchangeRate !== 1 && (
                          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                            {exp.amount.toLocaleString()} {exp.currency}
                          </div>
                        )}
                      </div>
                      <ChevronRight size={16} color="var(--text-muted)" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Receipt Image Overlay Modal */}
      {selectedReceipt && (
        <div 
          className="bottom-sheet-overlay" 
          onClick={() => setSelectedReceipt(null)}
          style={{ zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}
        >
          <div 
            onClick={(e) => e.stopPropagation()} 
            style={{ 
              background: 'var(--bg-secondary)', 
              border: '1px solid var(--border-color)', 
              borderRadius: '16px', 
              padding: '16px', 
              maxWidth: '100%', 
              maxHeight: '90%', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '12px',
              boxShadow: 'var(--shadow-lg)',
              alignItems: 'center'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
              <span style={{ fontSize: '0.88rem', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>Receipt Attachment</span>
              <button 
                className="btn btn-secondary" 
                onClick={() => setSelectedReceipt(null)} 
                style={{ width: 'auto', padding: '4px 10px', fontSize: '0.75rem', border: 'none' }}
              >
                Close
              </button>
            </div>
            <img 
              src={selectedReceipt} 
              alt="Receipt Attachment" 
              style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: '8px', border: '1px solid var(--border-color)' }} 
            />
          </div>
        </div>
      )}

      {/* Invite Modal Bottom Sheet */}
      {showInviteModal && (
        <div className="bottom-sheet-overlay" style={{ zIndex: 1000 }} onClick={() => setShowInviteModal(false)}>
          <div className="bottom-sheet" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px', margin: '0 auto' }}>
            <div className="bottom-sheet-header">
              <h2 className="bottom-sheet-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UserPlus size={20} color="var(--color-primary)" /> Invite to Trip
              </h2>
              <button 
                onClick={() => setShowInviteModal(false)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Quick Select Friends List */}
            {isUserLoggedIn && friends.length > 0 && (
              <div style={{ marginBottom: '1.25rem', textAlign: 'left' }}>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600 }}>
                  Quick Select Friends
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', maxHeight: '100px', overflowY: 'auto', padding: '2px' }}>
                  {friends.map((friend) => {
                    const isAlreadyCollaborator = collaborators.some(c => c.email === friend.email);
                    return (
                      <button
                        key={friend.id}
                        type="button"
                        onClick={async () => {
                          if (isAlreadyCollaborator) {
                            alert(`${friend.fullName || friend.email} is already a collaborator.`);
                            return;
                          }
                          setIsInviting(true);
                          try {
                            const { error: insertErr } = await supabase
                              .from('trip_collaborators')
                              .insert({
                                trip_id: trip.id,
                                user_id: friend.id
                              });
                            if (insertErr) throw insertErr;
                            alert(`Successfully invited ${friend.fullName || friend.email} to the trip!`);
                            fetchCollaborators();
                          } catch (err: any) {
                            alert('Failed to add collaborator: ' + (err.message || err));
                          } finally {
                            setIsInviting(false);
                          }
                        }}
                        disabled={isInviting || isAlreadyCollaborator}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '6px 12px',
                          borderRadius: '20px',
                          background: isAlreadyCollaborator ? 'rgba(255,255,255,0.02)' : 'var(--bg-tertiary)',
                          border: isAlreadyCollaborator ? '1px dashed var(--border-color)' : '1px solid var(--border-color)',
                          color: isAlreadyCollaborator ? 'var(--text-muted)' : 'var(--text-primary)',
                          fontSize: '0.78rem',
                          cursor: isAlreadyCollaborator ? 'default' : 'pointer',
                          fontWeight: 500
                        }}
                      >
                        <div 
                          className="avatar" 
                          style={{ 
                            width: '16px', 
                            height: '16px', 
                            fontSize: '0.5rem', 
                            backgroundColor: 'var(--color-primary)',
                            color: '#0b0f19'
                          }}
                        >
                          {friend.fullName?.slice(0, 2).toUpperCase() || 'FR'}
                        </div>
                        <span>{friend.fullName || friend.email}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Email Invitation Option */}
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600 }}>
                1. Invite via Registered Email
              </h3>
              
              {!isUserLoggedIn ? (
                <div 
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '8px', 
                    background: 'rgba(239, 68, 68, 0.08)', 
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    padding: '8px 12px',
                    borderRadius: '12px',
                    fontSize: '0.78rem',
                    color: '#ef4444'
                  }}
                >
                  <ShieldAlert size={16} />
                  <span>Sync/Log In with Google first to add collaborators.</span>
                </div>
              ) : (
                <form onSubmit={handleAddCollaborator} style={{ display: 'flex', gap: '8px' }}>
                  <input 
                    type="email"
                    placeholder="friend@email.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                    style={{
                      flex: 1,
                      padding: '8px 12px',
                      background: 'var(--bg-tertiary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '12px',
                      color: 'var(--text-primary)',
                      fontSize: '0.85rem'
                    }}
                  />
                  <button 
                    type="submit" 
                    className="btn btn-primary"
                    disabled={isInviting}
                    style={{ width: 'auto', padding: '0 16px', fontSize: '0.82rem', height: '38px' }}
                  >
                    {isInviting ? 'Inviting...' : 'Invite'}
                  </button>
                </form>
              )}
            </div>

            {/* Existing Collaborators List */}
            {isUserLoggedIn && (
              <div style={{ marginBottom: '1.5rem' }}>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600 }}>
                  Collaborators ({collaborators.length})
                </h3>
                {collaborators.length === 0 ? (
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    No other users have been added to this trip yet.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '150px', overflowY: 'auto' }}>
                    {collaborators.map((collab, index) => (
                      <div 
                        key={index}
                        style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'space-between',
                          background: 'var(--bg-tertiary)',
                          padding: '8px 12px',
                          borderRadius: '12px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                          {collab.avatarUrl ? (
                            <img 
                              src={collab.avatarUrl} 
                              alt="avatar" 
                              style={{ width: '24px', height: '24px', borderRadius: '50%' }}
                            />
                          ) : (
                            <div 
                              className="avatar avatar-sm" 
                              style={{ 
                                width: '24px', 
                                height: '24px', 
                                fontSize: '0.65rem', 
                                backgroundColor: 'var(--border-color)', 
                                color: 'var(--text-secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                              }}
                            >
                              {collab.fullName?.slice(0, 2).toUpperCase() || 'US'}
                            </div>
                          )}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.8rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {collab.fullName || 'Group Splitter'}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {collab.email}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {(() => {
                            const isFriend = friends.some(f => f.id === collab.userId);
                            return (
                              <button
                                type="button"
                                onClick={() => isFriend ? handleRemoveFriend(collab.userId) : handleAddFriend(collab.userId)}
                                disabled={isAddingFriend === collab.userId}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: isFriend ? 'var(--color-primary)' : 'var(--text-muted)',
                                  cursor: 'pointer',
                                  padding: '4px',
                                  display: 'flex',
                                  alignItems: 'center'
                                }}
                                title={isFriend ? "Remove from Friends" : "Save as Friend"}
                              >
                                <Star size={14} fill={isFriend ? 'var(--color-primary)' : 'none'} />
                              </button>
                            );
                          })()}

                          <button 
                            type="button" 
                            onClick={() => handleRemoveCollaborator(collab.userId)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#ef4444',
                              cursor: 'pointer',
                              padding: '4px',
                              display: 'flex',
                              alignItems: 'center'
                            }}
                            title="Remove collaborator"
                          >
                            <UserMinus size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <hr style={{ border: '0', borderTop: '1px solid var(--border-color)', margin: '1rem 0' }} />

            {/* Link Sharing Option */}
            <div>
              <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600 }}>
                2. Invite via Invitation Link
              </h3>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.75rem', lineHeight: '1.3' }}>
                Copy a link to share the trip details directly. Ideal for instant sharing via WhatsApp/messages.
              </p>
              <button 
                onClick={handleCopyLink}
                className="btn btn-secondary"
                style={{ 
                  display: 'flex', 
                  gap: '8px', 
                  justifyContent: 'center', 
                  borderColor: copiedInvite ? 'var(--color-primary)' : 'var(--border-color)',
                  color: copiedInvite ? 'var(--color-primary)' : 'var(--text-primary)',
                  background: copiedInvite ? 'var(--color-primary-glow)' : 'none',
                  width: '100%'
                }}
              >
                <Mail size={16} />
                {copiedInvite ? 'Link Copied!' : 'Copy Invite Link'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Expense Detail Bottom Sheet Modal */}
      {selectedExpenseDetails && (
        <div 
          className="bottom-sheet-overlay" 
          style={{ zIndex: 1000 }} 
          onClick={() => setSelectedExpenseDetails(null)}
        >
          <div 
            className="bottom-sheet" 
            onClick={(e) => e.stopPropagation()} 
            style={{ maxWidth: '440px', margin: '0 auto', maxHeight: '85vh', overflowY: 'auto' }}
          >
            {/* Header */}
            <div className="bottom-sheet-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div 
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    border: `1px solid ${CATEGORY_COLORS[selectedExpenseDetails.category.toLowerCase()] || CATEGORY_COLORS['others']}40`,
                    color: CATEGORY_COLORS[selectedExpenseDetails.category.toLowerCase()] || CATEGORY_COLORS['others'],
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  {CATEGORY_ICONS[selectedExpenseDetails.category.toLowerCase()] || CATEGORY_ICONS['others']}
                </div>
                <div>
                  <h2 className="bottom-sheet-title">{selectedExpenseDetails.description}</h2>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                    {new Date(selectedExpenseDetails.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                  </div>
                </div>
              </div>
              <button 
                onClick={() => setSelectedExpenseDetails(null)}
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Main Total Amount Card */}
            <div className="card card-gradient" style={{ textAlign: 'center', padding: '1.25rem', marginBottom: '1rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Cost
              </span>
              <h1 style={{ fontSize: '2rem', fontWeight: 800, marginTop: '2px', color: 'var(--text-primary)', fontFamily: 'var(--font-heading)' }}>
                {formatAmt(
                  calculateExpenseTotal(
                    selectedExpenseDetails.amount,
                    selectedExpenseDetails.taxEnabled,
                    selectedExpenseDetails.cardFeeEnabled,
                    trip.taxRate,
                    trip.cardFeeRate
                  ) * selectedExpenseDetails.exchangeRate
                )}
              </h1>
              {selectedExpenseDetails.exchangeRate !== 1 && (
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Original: {selectedExpenseDetails.amount.toLocaleString()} {selectedExpenseDetails.currency}
                </p>
              )}
              {(selectedExpenseDetails.taxEnabled || selectedExpenseDetails.cardFeeEnabled) && (
                <p style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Includes {selectedExpenseDetails.taxEnabled ? `${trip.taxRate}% Tax` : ''} {selectedExpenseDetails.taxEnabled && selectedExpenseDetails.cardFeeEnabled ? '& ' : ''} {selectedExpenseDetails.cardFeeEnabled ? `${trip.cardFeeRate}% Card Fee` : ''}
                </p>
              )}
            </div>

            {/* Payer Information */}
            <div style={{ marginBottom: '1.25rem', padding: '10px 12px', background: 'var(--bg-tertiary)', borderRadius: '10px', fontSize: '0.8rem' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Paid By: </span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                {selectedExpenseDetails.payerId === 'multiple'
                  ? selectedExpenseDetails.payers?.map(p => {
                      const name = trip.participants.find(part => part.id === p.participantId)?.name;
                      return `${name} (${p.amount.toLocaleString()} ${selectedExpenseDetails.currency})`;
                    }).join(', ')
                  : trip.participants.find(p => p.id === selectedExpenseDetails.payerId)?.name || 'Unknown'}
              </span>
            </div>

            {/* Itemized Breakdown (if present) */}
            {selectedExpenseDetails.shareItems && selectedExpenseDetails.shareItems.length > 0 && (
              <div style={{ marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Itemized Breakdown ({selectedExpenseDetails.shareItems.length} items)
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {selectedExpenseDetails.shareItems.map((item, idx) => {
                    const label = item.splitMode === 'shared' ? 'total' : 'each';
                    let dividedText = '';
                    if (item.splitMode === 'shared' && item.participantIds.length > 0) {
                      const perPerson = Math.round((item.price / item.participantIds.length) * 100) / 100;
                      dividedText = `${perPerson.toLocaleString()} ${trip.defaultCurrency} / person`;
                    }
                    const whoOrdered = item.participantIds
                      .map(id => {
                        const name = trip.participants.find(p => p.id === id)?.name;
                        if (item.splitMode === 'shared') return name;
                        const qty = item.quantities?.[id] || 1;
                        return name ? (qty > 1 ? `${name} (x${qty})` : name) : null;
                      })
                      .filter(Boolean)
                      .join(', ');

                    return (
                      <div 
                        key={item.id || idx} 
                        style={{ 
                          padding: '10px 12px', 
                          background: 'var(--bg-primary)', 
                          border: '1px solid var(--border-color)', 
                          borderRadius: '10px', 
                          display: 'flex', 
                          justifyContent: 'space-between', 
                          alignItems: 'center' 
                        }}
                      >
                        <div style={{ flex: 1, minWidth: 0, paddingRight: '8px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                            {item.description || 'Item'}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--color-primary)', marginTop: '2px' }}>
                            {whoOrdered}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
                            {item.price.toLocaleString()} {trip.defaultCurrency} <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 400 }}>({label})</span>
                          </div>
                          {dividedText && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', marginTop: '2px', fontWeight: 600 }}>
                              {dividedText}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Splitter Breakdown (Who owes what) */}
            <div style={{ marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Split Breakdown
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {selectedExpenseDetails.splits.map(s => {
                  const participant = trip.participants.find(p => p.id === s.participantId);
                  if (!participant) return null;
                  return (
                    <div key={s.participantId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', padding: '6px 0', borderBottom: '1px solid var(--border-color)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="avatar avatar-sm" style={{ backgroundColor: participant.avatarColor, width: '24px', height: '24px', fontSize: '0.65rem' }}>
                          {participant.avatarInitials}
                        </div>
                        <span style={{ fontWeight: 500 }}>{participant.name}</span>
                      </div>
                      <span style={{ fontWeight: 700 }}>
                        {formatAmt(s.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Receipts / Menu Attachments */}
            {(selectedExpenseDetails.receiptImage || selectedExpenseDetails.menuImage) && (
              <div style={{ marginBottom: '1.25rem' }}>
                <h3 style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Attachments
                </h3>
                <div style={{ display: 'flex', gap: '10px' }}>
                  {selectedExpenseDetails.receiptImage && (
                    <img 
                      src={selectedExpenseDetails.receiptImage} 
                      alt="Receipt Attachment" 
                      onClick={() => setSelectedReceipt(selectedExpenseDetails.receiptImage || null)}
                      style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '10px', border: '1px solid var(--border-color)', cursor: 'pointer' }}
                    />
                  )}
                  {selectedExpenseDetails.menuImage && (
                    <img 
                      src={selectedExpenseDetails.menuImage} 
                      alt="Menu Attachment" 
                      onClick={() => setSelectedReceipt(selectedExpenseDetails.menuImage || null)}
                      style={{ width: '80px', height: '80px', objectFit: 'cover', borderRadius: '10px', border: '1px solid var(--border-color)', cursor: 'pointer' }}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Notes if any */}
            {selectedExpenseDetails.notes && (
              <div style={{ marginBottom: '1.25rem', padding: '10px', background: 'var(--bg-tertiary)', borderRadius: '8px', fontSize: '0.78rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>Note: </span>
                <span style={{ color: 'var(--text-primary)' }}>{selectedExpenseDetails.notes}</span>
              </div>
            )}

            {/* Actions: Delete Expense */}
            <div style={{ marginTop: '1rem', display: 'flex', gap: '10px' }}>
              <button 
                className="btn btn-secondary" 
                onClick={() => setSelectedExpenseDetails(null)} 
                style={{ flex: 1 }}
              >
                Close
              </button>
              <button 
                className="btn btn-danger" 
                onClick={() => {
                  if (confirm(`Delete expense "${selectedExpenseDetails.description}"?`)) {
                    onDeleteExpense(selectedExpenseDetails.id);
                    setSelectedExpenseDetails(null);
                  }
                }} 
                style={{ flex: 1 }}
              >
                <Trash2 size={16} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
export default TripDashboard;
