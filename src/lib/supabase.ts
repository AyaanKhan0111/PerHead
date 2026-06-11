import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://wzwqdoysfjahfkqtefzj.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind6d3Fkb3lzZmphaGZrcXRlZnpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk4MDk4NDIsImV4cCI6MjA5NTM4NTg0Mn0.BI7aZ-kvSVuIIM5vKWnP9mqM2PYot34K-HwTTP8VEz8';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
