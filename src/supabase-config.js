export const SUPABASE_CONFIG = {
  url: process.env.TERMINALCINEMA_SUPABASE_URL || "https://zwhtqovkafggjlhcwaiz.supabase.co",
  publicKey: process.env.TERMINALCINEMA_SUPABASE_PUBLIC_KEY || "sb_publishable_1aVNT_wKZlB4v8Xk96Dclg_Q67mewF2",
  filmsTable: process.env.TERMINALCINEMA_SUPABASE_TABLE || "terminalcinema_films"
};
