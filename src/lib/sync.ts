import { supabase } from './supabase';
import type { Trip, Expense } from '../types';

export async function pullTripsFromSupabase(): Promise<{ trips: Trip[]; expenses: Expense[] } | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  // 1. Pull Trips
  const { data: tripsData, error: tripsErr } = await supabase
    .from('trips')
    .select('*')
    .order('created_at', { ascending: false });

  if (tripsErr) {
    console.error('Error pulling trips:', tripsErr);
    return null;
  }

  if (!tripsData || tripsData.length === 0) {
    return { trips: [], expenses: [] };
  }

  // 1b. Pull collaborator status for this user
  const { data: collabs } = await supabase
    .from('trip_collaborators')
    .select('trip_id, accepted')
    .eq('user_id', user.id);
  
  const collabMap = new Map<string, boolean>((collabs || []).map(c => [c.trip_id, c.accepted]));

  // 1c. Pull profiles of owners to get their emails
  const ownerIds = [...new Set(tripsData.map(t => t.user_id))];
  const { data: profilesData } = await supabase
    .from('profiles')
    .select('id, email')
    .in('id', ownerIds);
  
  const ownerMap = new Map<string, string>((profilesData || []).map(p => [p.id, p.email]));

  const tripIds = tripsData.map(t => t.id);

  // 2. Pull Participants for all user trips
  const { data: partData, error: partErr } = await supabase
    .from('participants')
    .select('*')
    .in('trip_id', tripIds);

  if (partErr) {
    console.error('Error pulling participants:', partErr);
    return null;
  }

  // 3. Pull Expenses
  const { data: expData, error: expErr } = await supabase
    .from('expenses')
    .select('*')
    .in('trip_id', tripIds);

  if (expErr) {
    console.error('Error pulling expenses:', expErr);
    return null;
  }

  const expenseIds = expData ? expData.map(e => e.id) : [];

  // 4. Pull Splits & Payers
  let splitsData: any[] = [];
  let payersData: any[] = [];

  if (expenseIds.length > 0) {
    const { data: sData } = await supabase
      .from('expense_splits')
      .select('*')
      .in('expense_id', expenseIds);
    splitsData = sData || [];

    const { data: pData } = await supabase
      .from('expense_payers')
      .select('*')
      .in('expense_id', expenseIds);
    payersData = pData || [];
  }

  // 5. Map data back to offline structure
  const trips: Trip[] = tripsData.map(t => {
    const tripParticipants = partData
      .filter(p => p.trip_id === t.id)
      .map(p => ({
        id: p.id,
        name: p.name,
        avatarColor: p.avatar_color,
        avatarInitials: p.avatar_initials
      }));

    const isCollab = collabMap.has(t.id);
    const accepted = collabMap.get(t.id);

    return {
      id: t.id,
      name: t.name,
      defaultCurrency: t.default_currency,
      note: t.note || undefined,
      startDate: t.start_date || undefined,
      endDate: t.end_date || undefined,
      taxRate: Number(t.tax_rate || 0),
      cardFeeRate: Number(t.card_fee_rate || 0),
      customCategories: t.custom_categories || [],
      participants: tripParticipants,
      createdAt: new Date(t.created_at).getTime(),
      invitePending: isCollab ? !accepted : false,
      ownerEmail: ownerMap.get(t.user_id) || undefined
    };
  });

  const expenses: Expense[] = expData.map(e => {
    const expSplits = splitsData
      .filter(s => s.expense_id === e.id)
      .map(s => ({
        participantId: s.participant_id,
        amount: Number(s.amount),
        excluded: s.excluded
      }));

    const expPayers = payersData
      .filter(p => p.expense_id === e.id)
      .map(p => ({
        participantId: p.participant_id,
        amount: Number(p.amount)
      }));

    return {
      id: e.id,
      tripId: e.trip_id,
      description: e.description,
      amount: Number(e.amount),
      currency: e.currency,
      exchangeRate: Number(e.exchange_rate),
      category: e.category,
      payerId: e.payer_id,
      date: e.date,
      taxEnabled: e.tax_enabled,
      cardFeeEnabled: e.card_fee_enabled,
      splitType: e.split_type as any,
      isFuelExpense: e.is_fuel_expense,
      receiptImage: e.receipt_image || undefined,
      splits: expSplits,
      payers: expPayers.length > 0 ? expPayers : undefined
    };
  });

  return { trips, expenses };
}

export async function pushTripToSupabase(trip: Trip, tripExpenses: Expense[]): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  try {
    // 1. Upsert Trip
    const { error: tripErr } = await supabase
      .from('trips')
      .upsert({
        id: trip.id,
        user_id: user.id,
        name: trip.name,
        default_currency: trip.defaultCurrency,
        note: trip.note || null,
        start_date: trip.startDate || null,
        end_date: trip.endDate || null,
        tax_rate: trip.taxRate,
        card_fee_rate: trip.cardFeeRate,
        custom_categories: trip.customCategories,
        created_at: new Date(trip.createdAt).toISOString()
      });

    if (tripErr) throw tripErr;

    // 2. Upsert Participants
    if (trip.participants.length > 0) {
      const partsToInsert = trip.participants.map(p => ({
        id: p.id,
        trip_id: trip.id,
        name: p.name,
        avatar_color: p.avatarColor,
        avatar_initials: p.avatarInitials
      }));

      const { error: partErr } = await supabase
        .from('participants')
        .upsert(partsToInsert);

      if (partErr) throw partErr;
    }

    // 3. Sync Expenses
    // To make sync robust, delete remote expenses that are not in the local array for this trip
    const localExpenseIds = tripExpenses.map(e => e.id);
    
    // Fetch current remote expense IDs for this trip
    const { data: remoteExps } = await supabase
      .from('expenses')
      .select('id')
      .eq('trip_id', trip.id);

    const remoteExpIds = remoteExps ? remoteExps.map(re => re.id) : [];
    const expensesToDelete = remoteExpIds.filter(id => !localExpenseIds.includes(id));

    if (expensesToDelete.length > 0) {
      await supabase.from('expenses').delete().in('id', expensesToDelete);
    }

    // Upsert current local expenses
    for (const exp of tripExpenses) {
      const { error: expErr } = await supabase
        .from('expenses')
        .upsert({
          id: exp.id,
          trip_id: exp.tripId,
          description: exp.description,
          amount: exp.amount,
          currency: exp.currency,
          exchange_rate: exp.exchangeRate,
          category: exp.category,
          payer_id: exp.payerId,
          date: exp.date,
          tax_enabled: exp.taxEnabled,
          card_fee_enabled: exp.cardFeeEnabled,
          split_type: exp.splitType,
          is_fuel_expense: exp.isFuelExpense || false,
          receipt_image: exp.receiptImage || null
        });

      if (expErr) throw expErr;

      // Clean up & Upsert expense splits
      await supabase.from('expense_splits').delete().eq('expense_id', exp.id);
      if (exp.splits.length > 0) {
        const splitsToInsert = exp.splits.map(s => ({
          expense_id: exp.id,
          participant_id: s.participantId,
          amount: s.amount,
          excluded: s.excluded || false
        }));
        await supabase.from('expense_splits').insert(splitsToInsert);
      }

      // Clean up & Upsert expense multi-payers
      await supabase.from('expense_payers').delete().eq('expense_id', exp.id);
      if (exp.payers && exp.payers.length > 0) {
        const payersToInsert = exp.payers.map(p => ({
          expense_id: exp.id,
          participant_id: p.participantId,
          amount: p.amount
        }));
        await supabase.from('expense_payers').insert(payersToInsert);
      }
    }

    return true;
  } catch (error) {
    console.error('Error pushing trip to Supabase:', error);
    return false;
  }
}

export async function deleteTripFromSupabase(tripId: string): Promise<boolean> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;

  const { error } = await supabase
    .from('trips')
    .delete()
    .eq('id', tripId);

  return !error;
}
