import type { Expense, Participant, ExpenseSplit, Trip } from '../types';

// Precise financial rounding helper
export const round = (num: number): number => {
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

/**
 * Calculates the final total amount for an expense in its input currency,
 * adding tax and card fees if enabled.
 */
export const calculateExpenseTotal = (
  baseAmount: number,
  taxEnabled: boolean,
  cardFeeEnabled: boolean,
  taxRate: number,
  cardFeeRate: number
): number => {
  let total = baseAmount;
  if (taxEnabled) {
    total += baseAmount * (taxRate / 100);
  }
  if (cardFeeEnabled) {
    total += baseAmount * (cardFeeRate / 100);
  }
  return round(total);
};

/**
 * Distributes a total amount in the trip's default currency among participants based on the split settings.
 * Handles rounding error adjustments so the sum of splits is exactly equal to the total amount.
 */
export const distributeSplits = (params: {
  amount: number; // Total amount in default currency to split
  splitType: Expense['splitType'];
  participants: Participant[];
  payerId: string;
  customSplits?: { participantId: string; value: number }[]; // Value can be exact amount or shares count
  excludedIds?: string[]; // Participant IDs to exclude in 'exclude' split
}): ExpenseSplit[] => {
  const { amount, splitType, participants, customSplits = [], excludedIds = [] } = params;
  
  if (participants.length === 0 || amount <= 0) {
    return participants.map(p => ({ participantId: p.id, amount: 0 }));
  }

  let splits: ExpenseSplit[] = [];

  if (splitType === 'equal') {
    const count = participants.length;
    const share = round(amount / count);
    let sum = 0;
    
    splits = participants.map((p, idx) => {
      // For the last person, adjust to prevent rounding mismatch
      const personShare = idx === count - 1 ? round(amount - sum) : share;
      sum += personShare;
      return { participantId: p.id, amount: personShare };
    });
  } 
  
  else if (splitType === 'exclude') {
    const activeParticipants = participants.filter(p => !excludedIds.includes(p.id));
    const count = activeParticipants.length;
    
    if (count === 0) {
      // Fallback to equal if everyone is excluded
      return distributeSplits({ ...params, splitType: 'equal' });
    }
    
    const share = round(amount / count);
    let sum = 0;
    let activeIdx = 0;

    splits = participants.map(p => {
      const isExcluded = excludedIds.includes(p.id);
      if (isExcluded) {
        return { participantId: p.id, amount: 0, excluded: true };
      }
      
      const personShare = activeIdx === count - 1 ? round(amount - sum) : share;
      sum += personShare;
      activeIdx++;
      return { participantId: p.id, amount: personShare, excluded: false };
    });
  } 
  
  else if (splitType === 'custom_share') {
    // Custom shares (e.g. A has 2 shares, B has 1 share, C has 0 shares)
    const sharesMap = new Map(customSplits.map(s => [s.participantId, s.value]));
    
    const totalShares = participants.reduce((sum, p) => {
      const shareVal = sharesMap.get(p.id) || 0;
      return sum + Math.max(0, shareVal);
    }, 0);

    if (totalShares === 0) {
      // Fallback to equal if no shares are entered
      return distributeSplits({ ...params, splitType: 'equal' });
    }

    let sum = 0;
    let processedShares = 0;
    
    splits = participants.map(p => {
      const shareVal = Math.max(0, sharesMap.get(p.id) || 0);
      if (shareVal === 0) {
        return { participantId: p.id, amount: 0, share: 0 };
      }
      
      processedShares += shareVal;
      const isLastActive = processedShares === totalShares;
      const personAmount = isLastActive ? round(amount - sum) : round((amount * shareVal) / totalShares);
      sum += personAmount;
      
      return { participantId: p.id, amount: personAmount, share: shareVal };
    });
  } 
  
  else if (splitType === 'custom_amount') {
    // Custom amount: split details are input exactly.
    // We trust inputs but check for rounding mismatch and scale or assign remainder if sum != total.
    const amountMap = new Map(customSplits.map(s => [s.participantId, s.value]));
    let sum = 0;
    
    splits = participants.map(p => {
      const amt = round(amountMap.get(p.id) || 0);
      sum += amt;
      return { participantId: p.id, amount: amt };
    });

    const diff = round(amount - sum);
    if (diff !== 0 && splits.length > 0) {
      // If there's a difference, adjust the first non-zero amount participant or just the first participant
      const targetSplit = splits.find(s => s.amount > 0) || splits[0];
      targetSplit.amount = round(targetSplit.amount + diff);
    }
  }

  return splits;
};

export interface ParticipantSummary {
  participantId: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  totalSpent: number; // What they paid
  totalShare: number; // What they owe
  netBalance: number; // totalSpent - totalShare (positive = owed, negative = owes)
}

export interface TripSummary {
  totalExpense: number;       // Sum of all expenses in trip currency
  perHeadTotal: number;       // totalExpense / active participants count
  categoryBreakdown: { [category: string]: number };
  participantSummaries: ParticipantSummary[];
  hasNonEqualSplits: boolean;
}

/**
 * Computes the overall stats, spending per person, share per person, and net balances.
 */
export const calculateTripSummary = (
  trip: Trip,
  expenses: Expense[]
): TripSummary => {
  const tripExpenses = expenses.filter(e => e.tripId === trip.id);
  const hasNonEqualSplits = tripExpenses.some(e => e.splitType !== 'equal');
  
  // Calculate total expense in trip's default currency
  let totalExpense = 0;
  const categoryBreakdown: { [category: string]: number } = {};
  
  // Initialize participant maps
  const spentMap: { [id: string]: number } = {};
  const shareMap: { [id: string]: number } = {};
  
  trip.participants.forEach(p => {
    spentMap[p.id] = 0;
    shareMap[p.id] = 0;
  });

  tripExpenses.forEach(exp => {
    // Convert to default currency
    const totalInDefault = round(
      calculateExpenseTotal(
        exp.amount,
        exp.taxEnabled,
        exp.cardFeeEnabled,
        trip.taxRate,
        trip.cardFeeRate
      ) * exp.exchangeRate
    );

    totalExpense += totalInDefault;

    // Track category totals
    const cat = exp.category.toLowerCase();
    categoryBreakdown[cat] = round((categoryBreakdown[cat] || 0) + totalInDefault);

    if (exp.payerId === 'multiple' && exp.payers && exp.payers.length > 0) {
      const payers = exp.payers;
      let sumPaid = 0;
      payers.forEach((p, idx) => {
        if (spentMap[p.participantId] !== undefined && exp.amount > 0) {
          const payerShareInDefault = idx === payers.length - 1
            ? round(totalInDefault - sumPaid)
            : round((totalInDefault * p.amount) / exp.amount);
          sumPaid += payerShareInDefault;
          spentMap[p.participantId] = round(spentMap[p.participantId] + payerShareInDefault);
        }
      });
    } else {
      if (spentMap[exp.payerId] !== undefined) {
        spentMap[exp.payerId] = round(spentMap[exp.payerId] + totalInDefault);
      }
    }

    // Track shares
    exp.splits.forEach(s => {
      if (shareMap[s.participantId] !== undefined) {
        shareMap[s.participantId] = round(shareMap[s.participantId] + s.amount);
      }
    });
  });

  const participantSummaries = trip.participants.map(p => {
    const spent = spentMap[p.id] || 0;
    const share = shareMap[p.id] || 0;
    const netBalance = round(spent - share);
    return {
      participantId: p.id,
      name: p.name,
      avatarColor: p.avatarColor,
      avatarInitials: p.avatarInitials,
      totalSpent: spent,
      totalShare: share,
      netBalance,
    };
  });

  const participantCount = trip.participants.length;
  const perHeadTotal = participantCount > 0 ? round(totalExpense / participantCount) : 0;

  return {
    totalExpense: round(totalExpense),
    perHeadTotal,
    categoryBreakdown,
    participantSummaries,
    hasNonEqualSplits,
  };
};

export interface Settlement {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
}

/**
 * Generates the minimum set of payments needed to settle all balances.
 */
export const generateSettlements = (
  summaries: ParticipantSummary[]
): Settlement[] => {
  // Extract non-zero balances
  const balances = summaries.map(s => ({
    id: s.participantId,
    name: s.name,
    balance: s.netBalance,
  }));

  const debtors = balances
    .filter(b => b.balance < -0.01)
    .sort((a, b) => a.balance - b.balance); // largest debt first (most negative)
  
  const creditors = balances
    .filter(b => b.balance > 0.01)
    .sort((a, b) => b.balance - a.balance); // largest credit first (most positive)

  const settlements: Settlement[] = [];

  let dIdx = 0;
  let cIdx = 0;

  // Clone balances to avoid mutating inputs
  const debtorStates = debtors.map(d => ({ ...d, balance: Math.abs(d.balance) }));
  const creditorStates = creditors.map(c => ({ ...c }));

  while (dIdx < debtorStates.length && cIdx < creditorStates.length) {
    const debtor = debtorStates[dIdx];
    const creditor = creditorStates[cIdx];

    if (debtor.balance < 0.01) {
      dIdx++;
      continue;
    }
    if (creditor.balance < 0.01) {
      cIdx++;
      continue;
    }

    const payAmount = round(Math.min(debtor.balance, creditor.balance));
    
    if (payAmount > 0.01) {
      settlements.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount: payAmount,
      });

      debtor.balance = round(debtor.balance - payAmount);
      creditor.balance = round(creditor.balance - payAmount);
    }

    if (debtor.balance < 0.01) {
      dIdx++;
    }
    if (creditor.balance < 0.01) {
      cIdx++;
    }
  }

  return settlements;
};
