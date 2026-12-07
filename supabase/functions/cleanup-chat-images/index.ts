// Deletes chat photos 24 hours after they were uploaded, so the free
// Supabase storage plan never fills up. Run every hour by the
// "cleanup-chat-images" pg_cron job (see
// supabase/migrations/20261208110000_chat_tag_all_and_images.sql).
//
// Deploy: supabase functions deploy cleanup-chat-images --no-verify-jwt
// (no JWT needed — it only ever removes photos that are already past their
// 24 hours, so calling it early or twice changes nothing.)
import { createClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "chat-images";

Deno.serve(async () => {
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let removed = 0;
  // A few batches per run so a busy hour is fully cleared.
  for (let batch = 0; batch < 10; batch++) {
    const { data, error } = await supabase.rpc("expired_chat_image_paths", { p_limit: 500 });
    if (error) return new Response(JSON.stringify({ error: error.message, removed }), { status: 500 });
    const paths = (data ?? []) as string[];
    if (paths.length === 0) break;

    const { error: removeError } = await supabase.storage.from(BUCKET).remove(paths);
    if (removeError) return new Response(JSON.stringify({ error: removeError.message, removed }), { status: 500 });

    await supabase.rpc("mark_chat_images_deleted", { p_paths: paths });
    removed += paths.length;
    if (paths.length < 500) break;
  }

  return new Response(JSON.stringify({ removed }), { headers: { "Content-Type": "application/json" } });
});
