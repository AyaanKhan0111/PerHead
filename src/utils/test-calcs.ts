import { calculateExpenseTotal, distributeSplits, calculateTripSummary, generateSettlements } from './calculations';
import type { Participant, Expense, Trip } from '../types';

// Mock participants
const p1: Participant = { id: '1', name: 'Ayaan', avatarColor: '#10b981', avatarInitials: 'A' };
const p2: Participant = { id: '2', name: 'Zain', avatarColor: '#3b82f6', avatarInitials: 'Z' };
const p3: Participant = { id: '3', name: 'Hamza', avatarColor: '#f59e0b', avatarInitials: 'H' };

const participants = [p1, p2, p3];

console.log('--- TESTING TAX & CARD FEE CALCULATIONS ---');
// Base: 1000, Tax: 16%, Card fee: 5% => total = 1000 + 160 + 50 = 1210
const totalWithTaxAndFee = calculateExpenseTotal(1000, true, true, 16, 5);
console.log(`Expected: 1210, Got: ${totalWithTaxAndFee}`);

console.log('\n--- TESTING EQUAL SPLITS ROUNDING ---');
// Split 1000 among 3 people equally
// Expected: 333.33, 333.33, 333.34
const equalSplits = distributeSplits({
  amount: 1000,
  splitType: 'equal',
  participants,
  payerId: '1',
});
console.log('Splits:', equalSplits);
const sum = equalSplits.reduce((s, x) => s + x.amount, 0);
console.log(`Sum of splits: ${sum} (Expected: 1000)`);

console.log('\n--- TESTING EXCLUSION SPLITS ---');
// Split 1000 among p1 and p2 (p3 excluded)
// Expected: 500, 500, 0
const excludeSplits = distributeSplits({
  amount: 1000,
  splitType: 'exclude',
  participants,
  payerId: '1',
  excludedIds: ['3'],
});
console.log('Exclude Splits:', excludeSplits);

console.log('\n--- TESTING CUSTOM SHARE SPLITS ---');
// A has 2 shares, Z has 1 share, H has 0 shares. Total 3 shares. Amount 900.
// Expected: A: 600, Z: 300, H: 0
const customShareSplits = distributeSplits({
  amount: 900,
  splitType: 'custom_share',
  participants,
  payerId: '1',
  customSplits: [
    { participantId: '1', value: 2 },
    { participantId: '2', value: 1 },
    { participantId: '3', value: 0 },
  ],
});
console.log('Custom Share Splits:', customShareSplits);

console.log('\n--- TESTING TRIP SUMMARY & SETTLEMENTS ---');
const trip: Trip = {
  id: 'trip1',
  name: 'Kalam Trip 2026',
  defaultCurrency: 'PKR',
  taxRate: 16,
  cardFeeRate: 5,
  participants,
  customCategories: [],
  createdAt: Date.now(),
};

// Expense 1: Food paid by Ayaan (1) = 3000 PKR, Split equally
const exp1: Expense = {
  id: 'exp1',
  tripId: 'trip1',
  description: 'Dinner at Kolachi',
  amount: 3000,
  currency: 'PKR',
  exchangeRate: 1,
  category: 'Food',
  payerId: '1',
  date: new Date().toISOString(),
  taxEnabled: false,
  cardFeeEnabled: false,
  splitType: 'equal',
  splits: distributeSplits({ amount: 3000, splitType: 'equal', participants, payerId: '1' }),
};

// Expense 2: Fuel paid by Zain (2) = 6000 PKR, split among Zain (2) and Hamza (3)
const exp2: Expense = {
  id: 'exp2',
  tripId: 'trip1',
  description: 'Fuel at Shell',
  amount: 6000,
  currency: 'PKR',
  exchangeRate: 1,
  category: 'Fuel',
  payerId: '2',
  date: new Date().toISOString(),
  taxEnabled: false,
  cardFeeEnabled: false,
  splitType: 'exclude',
  splits: distributeSplits({ amount: 6000, splitType: 'exclude', participants, payerId: '2', excludedIds: ['1'] }),
  isFuelExpense: true,
};

const summary = calculateTripSummary(trip, [exp1, exp2]);
console.log('Total Spent in Trip:', summary.totalExpense);
console.log('Per Head Total:', summary.perHeadTotal);
console.log('Participant Summaries:', summary.participantSummaries);

const settlements = generateSettlements(summary.participantSummaries);
console.log('Suggested Settlements:', settlements);
