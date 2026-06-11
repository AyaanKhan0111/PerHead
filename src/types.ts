export interface Participant {
  id: string;
  name: string;
  avatarColor: string; // HSL color or hex string
  avatarInitials: string;
}

export type SplitType = 'equal' | 'custom_amount' | 'custom_share' | 'exclude';

export interface ExpenseSplit {
  participantId: string;
  amount: number;      // Exact amount owed
  share?: number;      // Used for 'custom_share' splits (e.g. 1 share, 2 shares)
  excluded?: boolean;  // Used for 'exclude' splits
}

export interface Expense {
  id: string;
  tripId: string;
  description: string;
  amount: number;             // Base amount entered by the user
  currency: string;           // Currency of this specific expense
  exchangeRate: number;       // Rate to convert to trip's default currency (1 if same)
  category: string;           // Food, Fuel, Hotel, etc.
  payerId: string;            // Participant who paid
  date: string;               // ISO date string
  notes?: string;
  taxEnabled: boolean;        // Whether trip tax is applied to this expense
  cardFeeEnabled: boolean;    // Whether trip card fee is applied to this expense
  splitType: SplitType;
  splits: ExpenseSplit[];     // List of splits per participant
  isFuelExpense?: boolean;    // True if added via the quick fuel split feature
  receiptImage?: string;      // Base64 data URL for uploaded receipt
  payers?: { participantId: string; amount: number }[]; // Multi-payer contributions
}

export interface Trip {
  id: string;
  name: string;
  defaultCurrency: string;
  note?: string;
  taxRate: number;            // Default percentage (e.g., 16 for 16%)
  cardFeeRate: number;        // Default percentage (e.g., 5 for 5%)
  participants: Participant[];
  customCategories: string[];
  createdAt: number;
  startDate?: string;         // YYYY-MM-DD
  endDate?: string;           // YYYY-MM-DD
  invitePending?: boolean;    // If true, this is a pending trip invitation
  ownerEmail?: string;        // Optional email of the trip owner
}

export interface AppState {
  trips: Trip[];
  expenses: Expense[];
  activeTripId: string | null;
  userProStatus: boolean;     // False = Free, True = Pro Lifetime
}
