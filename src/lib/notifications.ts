import { supabase } from './supabase';

export interface AppNotification {
  id: string;
  user_id: string;
  trip_id: string | null;
  type: string;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
  triggered_by: string | null;
}

/**
 * Send a notification to a specific user.
 */
export async function sendNotification(
  userId: string,
  tripId: string | null,
  type: string,
  title: string,
  body: string | null,
  triggeredBy: string | null
): Promise<void> {
  try {
    const { error } = await supabase
      .from('notifications')
      .insert({
        user_id: userId,
        trip_id: tripId,
        type,
        title,
        body,
        triggered_by: triggeredBy,
        is_read: false
      });
    if (error) console.error('Error sending notification:', error);
  } catch (err) {
    console.error('Error sending notification:', err);
  }
}

/**
 * Notify all collaborators on a trip (excluding the acting user).
 */
export async function notifyAllCollaborators(
  tripId: string,
  excludeUserId: string,
  type: string,
  title: string,
  body: string | null
): Promise<void> {
  try {
    // Get all collaborators for this trip
    const { data: collabs, error } = await supabase
      .from('trip_collaborators')
      .select('user_id')
      .eq('trip_id', tripId);

    if (error || !collabs) return;

    // Also get the trip owner
    const { data: tripData } = await supabase
      .from('trips')
      .select('user_id')
      .eq('id', tripId)
      .single();

    const recipientIds = new Set<string>();
    collabs.forEach(c => recipientIds.add(c.user_id));
    if (tripData?.user_id) recipientIds.add(tripData.user_id);
    recipientIds.delete(excludeUserId);

    for (const uid of recipientIds) {
      await sendNotification(uid, tripId, type, title, body, excludeUserId);
    }
  } catch (err) {
    console.error('Error notifying collaborators:', err);
  }
}

/**
 * Fetch notifications for the current user.
 */
export async function fetchNotifications(limit = 30): Promise<AppNotification[]> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching notifications:', error);
      return [];
    }
    return data || [];
  } catch (err) {
    console.error('Error fetching notifications:', err);
    return [];
  }
}

/**
 * Get count of unread notifications for the current user.
 */
export async function getUnreadCount(): Promise<number> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 0;

    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false);

    if (error) return 0;
    return count || 0;
  } catch {
    return 0;
  }
}

/**
 * Mark a single notification as read.
 */
export async function markAsRead(notificationId: string): Promise<void> {
  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
}

/**
 * Mark all notifications as read for the current user.
 */
export async function markAllAsRead(): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false);
}
